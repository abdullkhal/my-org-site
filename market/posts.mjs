import multer from "multer";
import sharp from "sharp";
import {
  uuid,
  access,
  action,
  audit,
  data,
  need,
  one,
  str,
  opt,
  publicText,
  cleanContact,
  amount,
  hash,
  categories,
  curr,
  financial,
} from "./core.mjs";
export const paths = {
  listing: "property",
  external: "property",
  profile: "pro",
  request: "wanted",
  question: "topic",
  comment: "topic",
};
export const url = (p) =>
  "/" + paths[p.kind] + "/" + (p.slug || p.parent || p.id);
export const manage = (p) => "/manage/" + p.id;
export function filters(q, b, kind, market) {
  const location = opt(b.location, 80).replace(/[%_\\]/g, "");
  const name = "%" + location + "%",
    category = opt(b.category, 40),
    deal = opt(b.deal, 20),
    period = opt(b.period, 20);
  const price = amount(b.budget),
    minimum = amount(b.min),
    size = amount(b.size),
    beds = amount(b.beds),
    use = "%" + opt(b.use, 40) + "%";
  const currency = b.currency || curr[market];
  return q`market=${market} and kind in ${q(kind === "listing" ? ["listing", "external"] : [kind])}
 and (${b.currency || ""}='' or currency=${currency})
 and (city ilike ${name} or details->>'area' ilike ${name} or details->>'region' ilike ${name} or
 city in (select city from locations l where l.market=${market} and exists(select from unnest(l.aliases) a where lower(a)=lower(${location}))))
 and (${category}='' or category=${category}) and (${deal}='' or deal=${deal})
 and (${period}='' or period=${period}) and (${price}::numeric is null or price<=${price} and currency=${currency})
 and (${minimum}::numeric is null or price>=${minimum} and currency=${currency})
 and (${size}::numeric is null or (details->>'size')::numeric>=${size} and details->>'unit'=${b.unit || "m²"})
 and (${beds}::numeric is null or (details->>'beds')::numeric>=${beds})
 and (coalesce(details->>'use','') ilike ${use} or title ilike ${use} or description ilike ${use} or coalesce(details->>'amenities','') ilike ${use})`;
}
export async function search(q, b, kind, market) {
  const filter = filters(q, b, kind, market);
  const page = Math.min(1000, Math.max(1, parseInt(b.page) || 1));
  const order =
    b.sort === "Price"
      ? q`currency,period,price asc`
      : b.sort === "Relevance"
        ? q`(lower(city)=lower(${b.location || ""})) desc,published desc`
        : q`published desc`;
  return q`select *,count(*) over() total,(select id from photos where post=p.id order by position,id limit 1) photo from posts p where live(p) and ${filter} order by ${order},id limit 12 offset ${(page - 1) * 12}`;
}
export async function owned(q, id, lock = false) {
  const [p] =
    await q`select * from posts where id=${uuid(id)} and controls(owner,org) ${lock ? q`for update` : q``}`;
  need(p, "This item is unavailable.", 404);
  return p;
}
export async function publish(q, p) {
  await q`update posts set status='published',published=now(),expires=case when source is not null then (select expires+1 from sources where id=posts.source)::timestamptz else now()+make_interval(days=>(select cap from entitlements where key='days')) end where id=${p.id}`;
}
function fields(b, kind, market) {
  const title = publicText(str(b.title, 90)),
    description = publicText(str(b.description, 1600));
  const city = publicText(str(b.city, 60)),
    details = {};
  for (const k of [
    "area",
    "region",
    "amenities",
    "use",
    "access",
    "timeframe",
    "relationship",
    "specialism",
    "preference",
  ])
    details[k] = publicText(opt(b[k], 160));
  const base = {
    title,
    description,
    market,
    city,
    details,
    category: opt(b.category, 45),
  };
  if (kind === "profile") {
    details.contact = cleanContact(opt(b.contact, 80));
    return {
      ...base,
      slug:
        str(b.slug, 60, 3)
          .toLowerCase()
          .match(/^[a-z0-9]+(-[a-z0-9]+)*$/)?.[0] ||
        need(
          false,
          "Use letters, numbers and hyphens for the web address.",
          400,
        ),
      category: publicText(str(b.category, 45)),
    };
  }
  if (kind === "question")
    return { ...base, category: publicText(str(b.category, 45)) };
  const category = one(b.category, categories),
    deal = one(b.deal, ["Sale", "Rent"]);
  details.unit = one(b.unit || "m²", ["m²", "ft²", "acres", "ha"]);
  for (const k of ["beds", "baths", "size", ...financial])
    details[k] = amount(b[k]);
  if (kind === "listing")
    need(
      one(b.relationship, [
        "Owner",
        "Landlord",
        "Authorised agent",
        "Developer",
      ]) && b.rights === "yes",
      "Confirm your authority to advertise.",
      400,
    );
  return {
    ...base,
    category,
    deal,
    price: amount(b.price, true),
    currency: one(b.currency, [curr[market], "USD"]),
    period:
      deal === "Sale" ? "Once" : one(b.period, ["Monthly", "Weekly", "Yearly"]),
  };
}
export function postRoutes(app) {
  app.post(
    "/post",
    action(async (q, b, u, r) => {
      const old = b.id ? await owned(q, b.id, true) : null;
      const kind =
        old?.kind || one(b.kind, ["listing", "profile", "request", "question"]);
      need(
        !old ||
          (!["removed", "archived"].includes(old.status) &&
            old.kind !== "comment"),
      );
      const market = old?.market || one(b.market, r.active);
      access(r, false, market);
      if (kind === "question") need(r.community.includes(market));
      const vals = fields(b, kind, market);
      if (old) {
        need(
          +b.revision === old.revision,
          "Reload before editing this changed record.",
          409,
        );
        await q`update posts set ${q(vals)},status='draft',reviewed=false,revision=revision+1,updated=now(),confirmed=null where id=${old.id}`;
        return manage(old);
      }
      const org = b.org ? uuid(b.org) : null;
      if (org)
        need(
          ["listing", "profile"].includes(kind) &&
            (await q`select team(${org}) allow`)[0].allow,
        );
      const [p] =
        await q`insert into posts ${q({ ...vals, owner: u.id, org, kind })} returning id`;
      return manage(p);
    }),
  );
  app.post(
    "/status",
    action(async (q, b, u, r) => {
      const p = await owned(q, b.id, true);
      const state = one(b.state, [
        "submit",
        "renew",
        "paused",
        "sold",
        "let",
        "archived",
        "delete",
        "draft",
      ]);
      if (state === "delete") {
        await q`delete from posts where id=${p.id}`;
        await audit(q, u, "deleted", p.id);
        return;
      }
      need(p.status !== "removed" && p.kind !== "comment");
      access(r, false, p.market);
      if (state === "submit" || state === "renew") {
        access(r, true, p.market);
        if (p.kind === "question" || p.kind === "comment")
          need(r.community.includes(p.market));
        need(
          state === "submit"
            ? p.status === "draft"
            : ["expired", "paused", "published"].includes(p.status),
          "Invalid status change.",
          409,
        );
        await q`update posts set confirmed=now(),updated=now() where id=${p.id}`;
        const [risk] =
          await q`select exists(select from reports where post=${p.id} and state='Open') flagged,
    exists(select from posts where id!=${p.id} and lower(title)=lower(${p.title}) and city=${p.city} and status in ('published','pending')) duplicate,
    (select count(*) from posts where owner=me() and status='published' and kind='listing' and reviewed) approved`;
        const repeat =
          p.kind === "listing" &&
          risk.approved >= 2 &&
          Math.random() > 0.15 &&
          !/guarantee|urgent|crypto|deposit/i.test(
            p.description + " " + p.title,
          );
        if (!risk.flagged && !risk.duplicate && (state === "renew" || repeat))
          await publish(q, p);
        else await q`update posts set status='pending' where id=${p.id}`;
      } else {
        if (["paused", "sold", "let"].includes(state))
          need(
            p.status === "published" &&
              (state === "paused" || p.kind === "listing"),
          );
        await q`update posts set status=${state},updated=now() where id=${p.id}`;
      }
      await audit(q, u, state, p.id);
      return manage(p);
    }),
  );
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5000000, files: 1, fields: 4, fieldSize: 200 },
  }).single("image");
  app.post(
    "/photo",
    (r, s, n) => {
      access(r);
      upload(r, s, n);
    },
    action(async (q, b, u, r) => {
      const p = await owned(q, b.id, true),
        f = r.file;
      need(
        p.status === "draft" &&
          ["listing", "profile"].includes(p.kind) &&
          b.rights === "yes" &&
          f,
        "Confirm image rights on a draft.",
        400,
      );
      let data;
      try {
        const im = sharp(f.buffer, {
          limitInputPixels: 20000000,
          failOn: "warning",
        });
        const m = await im.metadata();
        if (
          !["jpeg", "png", "webp"].includes(m.format) ||
          "image/" + m.format !== f.mimetype ||
          m.pages > 1 ||
          Math.min(m.width, m.height) < 96
        )
          throw Error();
        data = await im
          .rotate()
          .resize(1440, 1080, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 79 })
          .toBuffer();
        if (data.length > 350000)
          data = await sharp(data)
            .resize(1000, 800, { fit: "inside" })
            .webp({ quality: 68 })
            .toBuffer();
      } catch {
        need(
          false,
          "Use a valid JPEG, PNG or WebP, at least 96 px per side and under 20 megapixels.",
          400,
        );
      }
      need(data.length <= 350000, "Choose a smaller picture.", 413);
      await q`insert into photos(post,position,data,digest) values(${p.id},(select coalesce(max(position),0)+1 from photos where post=${p.id}),${data},${hash(data)})`;
      await q`update posts set revision=revision+1 where id=${p.id}`;
      return manage(p);
    }),
  );
  app.post(
    "/order",
    action(async (q, b) => {
      const p = await owned(q, b.id, true);
      need(p.status === "draft");
      if (b.remove)
        await q`delete from photos where post=${p.id} and id=${uuid(b.photo)}`;
      else
        await q`update photos set position=(select min(position)-1 from photos where post=${p.id}) where id=${uuid(b.photo)} and post=${p.id}`;
      await q`update posts set revision=revision+1 where id=${p.id}`;
      return manage(p);
    }),
  );
  app.get("/image/:id", async (r, s) => {
    need(r.active.length, "Image unavailable", 404);
    const [f] = await data(
      r.user,
      (q) => q`select data from photos where id=${uuid(r.params.id)}`,
    );
    need(f, "Image unavailable", 404);
    s.type("webp").send(f.data);
  });
  app.post(
    "/save",
    action(async (q, b, u) => {
      if (b.remove) await q`delete from saved where id=${uuid(b.remove)}`;
      else if (b.id) {
        const [p] =
          await q`select id from posts p where id=${uuid(b.id)} and live(p)`;
        need(p);
        await q`insert into saved(owner,post) values(me(),${p.id}) on conflict do nothing`;
      } else {
        const search = str(b.search, 700);
        need(/^\/properties\?[^\\\s]+$/.test(search));
        await q`insert into saved(owner,search) values(me(),${search}) on conflict do nothing`;
      }
      return "/saved";
    }),
  );
  app.post(
    "/check",
    action(
      async (q, b) => {
        const p = await owned(q, b.id),
          scope = one(b.scope, [
            "Professional registration",
            "Business registration",
            "Authority to advertise",
            "Listing evidence",
            "Profile review",
          ]);
        need(["profile", "listing"].includes(p.kind));
        await q`insert into checks(post,scope,issuer,reference,revision) values(${p.id},${scope},${str(b.issuer, 100)},${str(b.reference, 100)},${p.revision})`;
        return manage(p);
      },
      { verified: true },
    ),
  );
  app.post(
    "/comment",
    action(
      async (q, b, u, r) => {
        const parent = uuid(b.id);
        const [p] =
          await q`select * from posts p where id=${parent} and live(p) and kind='question' and not blocked(owner)`;
        need(p && r.community.includes(p.market));
        const description = publicText(str(b.description, 700));
        if (b.edit)
          need(
            (
              await q`update posts set description=${description},status='pending',revision=revision+1 where parent=${parent} and id=${uuid(b.edit)} and owner=me() and status!='removed'`
            ).count,
          );
        else
          await q`insert into posts(kind,owner,parent,market,city,title,description,status,confirmed) values('comment',me(),${p.id},${p.market},${p.city},'Reply',${description},'pending',now())`;
        return "/dashboard";
      },
      { verified: true },
    ),
  );
  app.post(
    "/block",
    action(async (q, b) => {
      if (b.remove) await q`delete from blocks where target=${uuid(b.remove)}`;
      else
        need(
          (
            await q`insert into blocks select me(),owner from posts p where id=${uuid(b.id)} and live(p) and owner!=me() on conflict do nothing`
          ).count,
        );
      return "/account";
    }),
  );
  app.post(
    "/report",
    action(async (q, b) => {
      const kind = one(b.kind, [
        "Scam",
        "Privacy",
        "Rights",
        "Correction",
        "Abuse",
        "Appeal",
        "Data request",
        "Other",
      ]);
      const post = b.id ? uuid(b.id) : null;
      if (post) need((await q`select from posts where id=${post}`).length);
      await q`insert into reports(owner,post,kind,detail) values(me(),${post},${kind},${str(b.detail, 800)})`;
      return "/account";
    }),
  );
}
