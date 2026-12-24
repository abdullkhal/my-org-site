import {
  access,
  action,
  audit,
  gate,
  data,
  need,
  str,
  opt,
  email,
  uuid,
  one,
  back,
  token,
  hash,
} from "./core.mjs";
import { owned } from "./posts.mjs";
export const stages = [
  "New",
  "Contacted",
  "Viewing arranged",
  "Negotiating",
  "Closed",
  "Archive",
];
export async function lead(q, id) {
  const [l] =
    await q`select *,controls(owner,org) agent from leads where id=${uuid(id)}`;
  need(l, "Conversation unavailable.", 404);
  return l;
}
export const inbox = (id) => "/inbox/" + id;
async function message(q, id, text) {
  const l = await lead(q, id);
  need(
    l.customer &&
      !(await q`select blocked(${l.customer}) or blocked(${l.owner}) b`)[0].b,
  );
  await q`insert into messages(lead,owner,body) values(${id},me(),${str(text, 1600)})`;
  await q`update leads set last_sender=me(),updated=now() where id=${id}`;
  return inbox(id);
}
function safeCell(v) {
  let t = String(v ?? "").replaceAll('"', '""');
  if (/^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(t)) t = "'" + t;
  return '"' + t + '"';
}
export function crmRoutes(app) {
  const secure = (fn) => action(fn, { verified: true });
  app.post(
    "/enquire",
    secure(async (q, b, u, r) => {
      const [p] =
        await q`select * from posts p where id=${uuid(b.id)} and live(p) and not controls(owner,org) and not blocked(owner) and kind in ('profile','listing','request')`;
      need(p, "Unavailable or your own content.", 409);
      access(r, true, p.market);
      let owner = p.owner,
        org = p.org,
        customer = u.id,
        offer = null;
      if (p.kind === "request") {
        const item = await owned(q, b.offer);
        need(
          item.kind === "listing" &&
            item.market === p.market &&
            item.currency === p.currency &&
            item.period === p.period &&
            item.deal === p.deal &&
            item.category === p.category &&
            (await q`select from posts p where id=${item.id} and live(p)`)
              .length,
          "Choose a published property in the same market, category, currency and period.",
          400,
        );
        owner = item.owner;
        org = item.org;
        offer = item.id;
        customer = p.owner;
      }
      const [l] =
        await q`insert into leads(post,customer,owner,org,offer,label,preference) values(${p.id},${customer},${owner},${org},${offer},${p.title},'PIIK inbox') on conflict do nothing returning id`;
      const existing =
        l ||
        (
          await q`select id from leads where post=${p.id} and customer=${customer} and owner=${owner} and offer is not distinct from ${offer}::uuid`
        )[0];
      need(existing);
      return message(q, existing.id, b.body);
    }),
  );
  app.post(
    "/reply",
    secure((q, b) => message(q, uuid(b.id), b.body)),
  );
  app.post(
    "/choice",
    secure(async (q, b) => {
      const l = await lead(q, b.id);
      need(!l.agent && l.offer);
      await q`update leads set last_sender=me(),choice=${one(b.choice, ["Shortlisted", "Accepted", "Declined", "Open"])},updated=now() where id=${l.id} and customer=me()`;
      return "/offers";
    }),
  );
  app.post(
    "/manual",
    secure(async (q, b) => {
      need(
        b.authority === "yes",
        "Confirm permission to store these details.",
        400,
      );
      const org = b.org ? uuid(b.org) : null;
      const [l] =
        await q`insert into leads(owner,org,label,source,preference,expires) values(me(),${org},${str(b.label, 100)},${str(b.source, 100)},${str(b.preference, 100)},now()+interval '90 days') returning id`;
      return inbox(l.id);
    }),
  );
  app.post(
    "/lead",
    secure(async (q, b) => {
      const l = await lead(q, b.id);
      need(l.agent);
      if (b.remove) {
        need(!l.org || (await q`select team(${l.org},true) ok`)[0].ok);
        await q`delete from leads where id=${l.id}`;
        return "/crm";
      }
      const assignee = b.assignee ? uuid(b.assignee) : null;
      need(
        !assignee ||
          (l.org &&
            (await q`select from contacts(${l.org}) where uid=${assignee}`)
              .length),
      );
      await q`update leads set stage=${one(b.stage, stages)},assignee=${assignee},updated=now() where id=${l.id}`;
      return inbox(l.id);
    }),
  );
  app.post(
    "/work",
    secure(async (q, b) => {
      const l = await lead(q, b.id);
      need(l.agent);
      if (b.done)
        await q`update work set done=true where lead=${l.id} and id=${uuid(b.done)}`;
      else {
        const kind = one(b.kind, ["Note", "Task", "Viewing", "Appointment"]);
        const due = kind === "Note" ? null : new Date(b.due + "Z");
        need(
          !due || Number.isFinite(+due),
          "Enter a date and time in UTC.",
          400,
        );
        await q`insert into work(lead,owner,kind,body,due) values(${l.id},me(),${kind},${str(b.body, 700)},${due})`;
      }
      return inbox(l.id);
    }),
  );
  app.post(
    "/preferences",
    action(async (q, b) => {
      const colour = opt(b.colour, 7);
      need(/^#[0-9a-f]{6}$/i.test(colour));
      await q`insert into preferences values(me(),${colour},${opt(b.brand, 70)},${opt(b.contact, 90)},${opt(b.template, 500)}) on conflict(owner) do update set colour=excluded.colour,brand=excluded.brand,contact=excluded.contact,template=excluded.template`;
      return "/account";
    }),
  );
  app.get("/crm.csv", async (r, s) => {
    const u = access(r, true);
    const rows = await data(
      u,
      (q) =>
        q`select label,stage,source,preference,updated from leads where controls(owner,org) order by updated desc limit 2000`,
    );
    s.attachment("piik-pipeline.csv")
      .type("csv")
      .send(
        [
          "Lead,Stage,Source,Preference,Updated",
          ...rows.map((row) => Object.values(row).map(safeCell).join(",")),
        ].join("\r\n"),
      );
  });
  app.post("/team", async (r, s) => {
    const u = access(r, true),
      b = r.body;
    let inviteCode;
    await gate(async (q) => {
      if (b.create) {
        need(
          (await q`select from organisations where owner=${u.id}`).length < 3,
          "Organisation limit reached.",
          409,
        );
        const [org] =
          await q`insert into organisations(owner,name) values(${u.id},${str(b.name, 90)}) returning id`;
        return audit(q, u, "create team", org.id);
      }
      if (b.accept) {
        const [i] =
          await q`delete from invites where code=${hash(str(b.code))} and email=${u.email} and expires>now() returning *`;
        need(i, "Invalid or expired invitation.");
        await q`insert into memberships values(${i.org},${u.id},${i.role})`;
        return audit(q, u, "joined", i.org);
      }
      const g = uuid(b.org);
      need(
        (
          await q`select from organisations where id=${g} and owner=${u.id} for update`
        ).length,
      );
      if (b.invite) {
        const mail = email(b.email);
        need(mail !== u.email);
        inviteCode = token();
        await q`insert into invites values(${g},${mail},${hash(inviteCode)},now()+interval '24 hours',${one(b.role, ["member", "manager"])}) on conflict(org,email) do update set code=excluded.code,expires=excluded.expires,role=excluded.role`;
      } else if (b.close) {
        need(
          b.close === "CLOSE",
          "Enter CLOSE to remove this organisation.",
          400,
        );
        await q`delete from organisations where id=${g}`;
      } else {
        const member = uuid(b.member);
        need(
          (await q`delete from memberships where org=${g} and member=${member}`)
            .count,
        );
        await q`delete from invites where org=${g} and email=(select email from accounts where id=${member})`;
        if (b.transfer) {
          need(b.transfer === "TRANSFER");
          await q`update organisations set owner=${member} where id=${g}`;
          await q`delete from invites where org=${g}`;
          await q`insert into memberships values(${g},${u.id},'manager')`;
        }
      }
      await audit(
        q,
        u,
        b.invite
          ? "invite"
          : b.close
            ? "closed"
            : b.transfer
              ? "transfer"
              : "revoke",
        g,
      );
    });
    if (inviteCode)
      return s
        .type("text")
        .send(
          "Share this code privately with the named recipient. It expires after 24 hours.\n" +
            inviteCode,
        );
    back(s, "/team");
  });
}
