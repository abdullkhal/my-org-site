import { guestForm } from "./guest.mjs";
import {
  access,
  markets,
  curr,
  categories,
  data,
  need,
  uuid,
  price,
  origin,
} from "./core.mjs";
import { search, url, manage } from "./posts.mjs";
import {
  h,
  icon,
  field,
  btn,
  link,
  hidden,
  select,
  options,
  form,
  small,
  button,
  memo,
  heading,
  row,
  panel,
  grid,
  market,
  route,
  card,
  date,
  totals,
  layout,
} from "./ui.mjs";
export const places = {
  KE: ["Nairobi", "Mombasa", "Kisumu", "Nakuru", "Eldoret"],
  ET: ["Addis Ababa", "Dire Dawa", "Hawassa"],
  SO: ["Mogadishu", "Kismayo", "Baidoa"],
};
const types = { ...Object.fromEntries(categories.map((t) => [t, t])) };
const quick = [
  ["Apartments", "Apartment", "apartments"],
  ["Houses", "House", "residence"],
  ["Land", "Land", "land"],
  ["Commercial", "Commercial", "skyline"],
];
const tools = [
  [
    "calculator",
    "Calculate your costs",
    "Plan a mortgage, estimate yield or set a renovation budget.",
    "/tools.html",
  ],
  [
    "store",
    "Compare commercial spaces",
    "Include deposits, goodwill and fit-out in your move-in costs.",
    "/premises.html",
  ],
  [
    "shield-check",
    "Check before you commit",
    "Find official registers and build a due diligence checklist.",
    "/verify.html",
  ],
];
function hero(m) {
  const to = (path) => route(path, m);
  return h`<section class="hero"><img class="cover" fetchpriority="high" src="/assets/imagery/residence-1536.webp" srcset="/assets/imagery/residence-640.webp 640w,/assets/imagery/residence-1024.webp 1024w,/assets/imagery/residence-1536.webp 1536w" sizes="100vw" width="1536" height="1024" alt=""><div class="wrap"><div class="eyebrow">Property marketplace</div><h1>Find your place<br>in <em>${markets[m]}.</em></h1><p>Homes, land and commercial spaces, all in one place.</p>
 <form class="finder" action="/properties">${hidden("market", m)}<div class="tabs">${[
   ["Sale", "Buy"],
   ["Rent", "Rent"],
   ["Land", "Land"],
   ["Commercial", "Commercial"],
 ].map(
   ([k, t], i) =>
     h`<label><input type="radio" name="mode" value="${k}" ${i === 0 ? "checked" : ""}><span>${t}</span></label>`,
 )}</div>
 <div class="criteria"><label>${icon("map-pin")}<span>Location<input type="search" name="location" placeholder="City or neighbourhood" list="cities" maxlength="80"></span></label><datalist id="cities">${options(places[m])}</datalist>
 <label>${icon("house")}<span>Property type<select name="category">${options({ "": "All types", ...types })}</select></span></label>
 <label>${icon("banknote")}<span>Max budget (${curr[m]})<input type="number" name="budget" placeholder="Any price" min="0" step=".01"></span></label>
 <button>${icon("search")} Search</button></div></form>
 <div class="popular"><strong>Popular areas</strong>${places[m].slice(0, 4).map((c) => link(to("/properties?location=" + encodeURIComponent(c)), c))}</div></div></section>`;
}
async function home(r, s) {
  const m = market(r),
    to = (path) => route(path, m),
    on = r.active.includes(m);
  let recent = [];
  if (on)
    try {
      recent = await data(
        null,
        (q) =>
          q`select *,(select id from photos where post=p.id order by position limit 1) photo from posts p where market=${m} and kind='listing' and live(p) order by published desc limit 3`,
      );
    } catch {
      r.offline = true;
    }
  const body = h`${hero(m)}<div class="wrap sections">
 <section><div class="bar"><h2>Explore by property type</h2>${link(to("/properties"), h`View all properties ${icon("arrow-right")}`)}</div>
 <div class="photos">${quick.map(([l, t, img]) => h`<a href="${to("/properties?category=" + t)}"><img src="/assets/imagery/${img}-640.webp" alt="" loading="lazy" width="640" height="427"><span>${l} ${icon("arrow-up-right")}</span></a>`)}</div></section>
 ${recent.length ? h`<section><h2>New in ${markets[m]}</h2>${grid(recent.map(card))}</section>` : h`<section class="banner"><div><h2>${r.offline ? "Search is temporarily unavailable" : on ? "Looking for a particular property?" : "Plan your next move in " + markets[m]}</h2><p>${on && !r.offline ? "There are no active property listings here yet. Describe what you need so advertisers can respond." : "Compare costs and prepare questions for your next viewing."}</p></div>${on && !r.offline ? btn(to("/new/request"), "Post a request") : btn("/tools.html", "Explore the tools")}</section>`}
 <section><h2>Make an informed decision</h2>${grid(tools.map(([i, l, d, path]) => h`<a class="panel guide" href="${path}">${icon(i)}<h3>${l}</h3><p>${d}</p></a>`))}</section>
 <section class="split"><img loading="lazy" src="/assets/imagery/collaboration-640.webp" alt=""><div><h2>Find a property professional</h2><p>Explore local expertise, from estate agents to surveyors. Check credentials with the relevant authority before you appoint anyone.</p>${row(btn(to("/professionals"), "Browse professionals"), on && link("/new/profile", "Create a free profile →"))}</div></section>
 <section><div class="bar"><h2>Property intelligence</h2>${link("/weekly.html", "Read PIIK Weekly →")}</div>${grid(
   [
     [
       "How to check a Kenyan estate agent",
       "/article-estate-agent-gazette.html",
     ],
     [
       "What a land search leaves for a site visit",
       "/article-land-search-and-site-check.html",
     ],
     ["Buying from overseas", "/guide-diaspora.html"],
   ].map(
     ([t, path]) =>
       h`<a href="${path}" class="panel"><h3>${t} ${icon("arrow-up-right")}</h3></a>`,
   ),
 )}</section>
 <section class="banner dark"><div><h2>Bring your portfolio to life</h2><p>Create shareable property posters, status images and brochures for free.</p></div>${btn("/studio", "Open Marketing Studio", "gold")}</section></div>`;
  s.send(layout(r, "Find property in " + markets[m], body, { home: true }));
}
function query(r) {
  const b = { ...r.query };
  if (["Rent", "Sale"].includes(b.mode)) b.deal = b.mode;
  if (["Commercial", "Land"].includes(b.mode)) b.category = b.mode;
  delete b.mode;
  return b;
}
async function results(r, s) {
  const m = market(r),
    b = query(r),
    on = r.active.includes(m);
  const [kind, title, cta] = {
    "/properties": ["listing", "Properties", "List property free"],
    "/professionals": ["profile", "Professionals", "Create a profile"],
    "/requests": ["request", "Property requests", "Post a request"],
    "/community": ["question", "Community", "Ask a question"],
  }[r.path];
  const property = ["listing", "request"].includes(kind),
    enabled = on && (kind !== "question" || r.community.includes(m));
  const posts = enabled ? await data(r.user, (q) => search(q, b, kind, m)) : [];
  const page = Math.max(1, parseInt(b.page) || 1),
    total = Number(posts[0]?.total || 0);
  const pagePath = (n) =>
    r.path + "?" + new URLSearchParams({ ...b, page: n, market: m });
  const body = h`${heading(title, markets[m], enabled && btn(route("/new/" + kind, m), cta))}
 <form class="panel filters" action="${r.path}">${select("market", "Country", markets, m)}${field("location", "City or area", b.location)}
 ${property && [select("deal", "Transaction", { "": "Buy or rent", Sale: "Buy", Rent: "Rent" }, b.deal), select("category", "Property type", { "": "All types", ...types }, b.category), select("currency", "Currency", { "": "All · budget in " + curr[m], [curr[m]]: curr[m], USD: "USD" }, b.currency), field("budget", "Max budget", b.budget, "number")]}
 ${!property && field("category", kind === "profile" ? "Profession" : "Topic", b.category)}
 ${field("use", property ? "Use or features" : "Keyword", b.use)}
 ${property && h`<details class="full"><summary>More filters</summary><div class="filters">${field("min", "Min price", b.min, "number")}${select("period", "Period", ["", "Once", "Monthly", "Weekly", "Yearly"], b.period)}${field("size", "Min area", b.size, "number")}${select("unit", "Unit", ["m²", "ft²", "ha", "acres"], b.unit)}${field("beds", "Min bedrooms", b.beds, "number")}${select("sort", "Sort by", ["Newest", "Price", "Relevance"], b.sort)}</div></details>`}
 ${button("Search")}</form><div class="bar"><b>${total} ${total === 1 ? "result" : "results"}</b>${r.user && kind === "listing" && small("/save", { search: pagePath(1) }, "Save search")}</div>
 ${posts.length ? grid(posts.map(card)) : panel(r.offline ? "Search unavailable" : "No matching " + title.toLowerCase(), h`<p>${enabled ? "Try another area or broaden the filters." : "There are no public records in this market right now."}</p>${row(link(route(r.path, m), "Clear filters"), link(route("/assistant", m), "PIIK Assistant"), link(route("/request", m), "Request a property"), kind === "profile" ? link("/directory.html", "Find a profession") : link("/tools.html", "Property calculators"), enabled && property && btn(route("/new/request", m), "Post a request"))}`)}
 ${row(page > 1 && link(pagePath(page - 1), "← Previous"), total > page * 12 && link(pagePath(page + 1), "Next →"))}
 ${kind === "profile" && m === "KE" && link("/directory.html", "Explore Kenya’s profession finder and official resources →")}`;
  s.send(layout(r, title + " in " + markets[m], body));
}
export function facts(p, pics) {
  return h`${pics.length > 0 && h`<div class="gallery">${pics.map((id, i) => h`<img alt="${p.title} · ${i + 1}" src="/image/${id}">`)}</div>`}
 <div class="panel stack"><small>${markets[p.market]} · ${p.city} · ${p.category} ${p.deal}</small>
 ${p.price && h`<h2>${price(p.price, p.currency)} · ${p.period}</h2>`}<p class="preserve">${p.description}</p>
 <dl>${Object.entries(p.details)
   .filter(([, v]) => v !== null && v !== "")
   .map(
     ([k, v]) =>
       h`<div><dt>${k.replace(/[A-Z]/g, (c) => " " + c.toLowerCase())}</dt><dd>${v}</dd></div>`,
   )}</dl>${totals(p)}</div>`;
}
async function detail(r, s) {
  const u = r.user;
  need(r.active.length, "This page is unavailable.", 404);
  const info = await data(u, async (q) => {
    const [p] =
      await q`select * from posts p where live(p) and ${r.path.startsWith("/pro/") ? q`slug=${r.params.id} and kind='profile'` : q`id=${uuid(r.params.id)}`}`;
    need(
      p &&
        url(p) === r.path &&
        r.active.includes(p.market) &&
        !["comment"].includes(p.kind),
      "This page is unavailable.",
      404,
    );
    const photos =
      await q`select id from photos where post=${p.id} order by position`;
    const [profile] =
      await q`select * from posts a where live(a) and kind='profile' and market=${p.market} and (case when ${p.org}::uuid is null then owner=${p.owner} and org is null else org=${p.org} end) limit 1`;
    const more =
      await q`select *,(select id from photos where post=a.id order by position limit 1) photo from posts a where live(a) and kind='listing' and market=${p.market} and id!=${p.id} and ${p.kind === "profile" ? (p.org ? q`org=${p.org}` : q`owner=${p.owner} and org is null`) : q`category=${p.category}`} order by published desc limit 12`;
    const comments =
      p.kind === "question"
        ? await q`select * from posts a where parent=${p.id} and live(a) order by published limit 100`
        : [];
    const offers =
      p.kind === "request" && u
        ? await q`select id,title from posts a where live(a) and controls(owner,org) and market=${p.market} and kind='listing' and category=${p.category} and period=${p.period} and currency=${p.currency}`
        : [];
    const [ref] = await q`select * from references_public where id=${p.id}`;
    const checks = await q`select * from check_results where post=${p.id}`;
    const [own] = await q`select controls(${p.owner},${p.org}) own`;
    return {
      p,
      photos,
      profile,
      more,
      comments,
      offers,
      ref,
      checks,
      own: own.own,
    };
  });
  const { p, photos, profile, more, comments, offers, ref, checks, own } = info;
  const respond =
    p.kind === "question"
      ? "Reply"
      : p.kind === "request"
        ? "Send a private offer"
        : "Send a private enquiry";
  const body = h`${heading(p.title, p.kind === "listing" ? "Availability confirmed by advertiser on " + date(p.confirmed) : "Published " + date(p.published), h`<button type="button" data-share="${origin + url(p)}">${icon("share-2")} Share</button>`)}
 <div class="columns"><div class="stack">${facts(
   p,
   photos.map((f) => f.id),
 )}
 ${comments.map((c) => panel("Reply · " + date(c.published), [h`<p>${c.description}</p>`, link("/report?id=" + c.id, "Report"), u && c.owner !== u.id && small("/block", { id: c.id }, "Block author"), u?.id === c.owner && form("/comment", [hidden("id", p.id), hidden("edit", c.id), memo("description", "Edit reply", c.description, 700)], "Submit edit")]))}</div>
 <aside class="stack">${
   ref
     ? panel("External reference", [
         h`<p>${ref.publisher} · Observed ${date(ref.observed)}</p>`,
         btn(ref.url, "Visit original advertiser ↗"),
       ])
     : h`${p.kind === "listing" && panel("Advertiser", profile ? link(url(profile), profile.title) : "Private advertiser · PIIK inbox")}
 ${checks.map((c) => panel(c.scope, h`Checked against ${c.issuer} on ${date(c.decided)}. Expires ${date(c.expires)}. This check covers the stated scope only.`))}
 ${own ? btn(manage(p), "Manage") : u ? panel(respond, p.kind === "request" && !offers.length ? "Publish a matching property to make an offer." : form(p.kind === "question" ? "/comment" : "/enquire", [hidden("id", p.id), p.kind === "request" && select("offer", "Your matching property", Object.fromEntries(offers.map((x) => [x.id, x.title]))), memo(p.kind === "question" ? "description" : "body", "Message")], respond)) : ["listing", "profile"].includes(p.kind) ? guestForm(p.id) : btn("/signin", "Sign in to respond")}`
 }
 ${u && small("/save", { id: p.id }, "Save to favourites")}${["listing", "external"].includes(p.kind) && btn("/compare?ids=" + p.id, "Compare", "light")}
 ${link("/report?id=" + p.id, "Report or request a correction")}${u && !own && !ref && small("/block", { id: p.id }, "Block author")}
 <small>Visit the site and check authority independently before sending money.</small></aside></div>
 ${more.length > 0 && [h`<h2>${p.kind === "profile" ? "Portfolio" : "Related properties"}</h2>`, grid(more.map(card))]}`;
  s.send(
    layout(r, p.title + " · " + p.city, body, {
      description: p.description.slice(0, 155),
      image: photos.length ? "/image/" + photos[0].id : null,
    }),
  );
}
export function publicRoutes(app) {
  app.get(["/", "/index.html"], home);
  app.get(
    ["/properties", "/professionals", "/requests", "/community"],
    results,
  );
  app.get(["/property/:id", "/pro/:id", "/wanted/:id", "/topic/:id"], detail);
  app.get("/compare", async (r, s) => {
    const ids = (r.query.ids || "")
      .split(",")
      .filter(Boolean)
      .slice(0, 4)
      .map(uuid);
    const rows =
      ids.length && r.active.length
        ? await data(
            r.user,
            (q) =>
              q`select * from posts a where id in ${q(ids)} and live(a) and kind in ('listing','external')`,
          )
        : [];
    s.send(
      layout(r, "Compare properties", [
        heading(
          "Compare properties",
          "Use up to four published properties. Prices keep their original currency and period.",
        ),
        h`<form class="row" data-compare>${hidden("ids", ids.join(","))}${field("item", "Paste another PIIK property link", "", "url", true)}${button("Add property")}</form>`,
        grid(
          rows.map((p) =>
            panel(link(url(p), p.title), [
              facts(p, []),
              link(
                "/compare?ids=" + ids.filter((id) => id !== p.id).join(","),
                "Remove",
              ),
            ]),
          ),
          "two",
        ),
      ]),
    );
  });
}
