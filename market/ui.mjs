import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { edge, markets, curr, local, origin, costs, price } from "./core.mjs";
import { url } from "./posts.mjs";
class Html {
  constructor(value) {
    this.value = value;
  }
  toString() {
    return this.value;
  }
}
export const raw = (s) => new Html(s);
export const esc = (v) =>
  v instanceof Html
    ? v.value
    : Array.isArray(v)
      ? v.map(esc).join("")
      : v == null || v === false
        ? ""
        : String(v)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("'", "&#39;");
export const h = (parts, ...vals) =>
  raw(parts.reduce((s, p, i) => s + p + esc(vals[i]), ""));
const icons = new Map();
export function loadIcons(source) {
  for (const [name, svg] of Object.entries(source))
    icons.set(name, raw(svg.replace("<svg", '<svg aria-hidden="true"')));
}
export function icon(name) {
  if (!icons.has(name))
    icons.set(
      name,
      raw(
        fs
          .readFileSync(
            "node_modules/lucide-static/icons/" + name + ".svg",
            "utf8",
          )
          .replace("<svg", '<svg aria-hidden="true"'),
      ),
    );
  return icons.get(name);
}
export const date = (x) =>
  x
    ? new Date(x).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
export const link = (href, label, cls = "") =>
  h`<a class="${cls}" href="${href}">${label}</a>`;
export const btn = (href, label, cls = "") => link(href, label, "btn " + cls);
export const hidden = (name, value) =>
  h`<input type="hidden" name="${name}" value="${value}">`;
export const field = (
  name,
  label,
  value = "",
  type = "text",
  required = false,
  attrs = "",
) =>
  h`<label>${label}<input type="${type}" name="${name}" value="${value}" ${required ? "required" : ""} ${type === "number" ? raw('min="0" step="0.01"') : ""} ${raw(attrs)}></label>`;
export const memo = (name, label, value = "", max = 1600, required = true) =>
  h`<label class="full">${label}<textarea name="${name}" rows="4" maxlength="${max}" ${required ? "required" : ""}>${value}</textarea></label>`;
export const check = (
  name,
  label,
  value = "yes",
  required = true,
  checked = false,
) =>
  h`<label class="tick"><input type="checkbox" name="${name}" value="${value}" ${required ? "required" : ""} ${checked ? "checked" : ""}><span>${label}</span></label>`;
export const options = (list, v) =>
  Object.entries(
    Array.isArray(list) ? Object.fromEntries(list.map((x) => [x, x])) : list,
  ).map(
    ([key, text]) =>
      h`<option value="${key}" ${key === v ? "selected" : ""}>${text}</option>`,
  );
export const select = (name, label, list, v, attrs = "") =>
  h`<label>${label}<select name="${name}" ${raw(attrs)}>${options(list, v)}</select></label>`;
export const button = (text, cls = "", name = "", value = "") =>
  h`<button class="${cls}" ${name ? h`name="${name}" value="${value}"` : ""}>${text}</button>`;
export const form = (
  action,
  fields,
  submit = "",
  cls = "stack",
  multipart = false,
) =>
  h`<form method="post" class="${cls}" action="${action}" ${edge && action === "/photo" ? "data-edge" : ""} ${multipart ? raw('enctype="multipart/form-data"') : ""}>${hidden("once", randomUUID())}${fields}${submit && button(submit)}</form>`;
export const small = (path, vals, title, cls = "light") =>
  form(
    path,
    [...Object.entries(vals).map(([k, v]) => hidden(k, v)), button(title, cls)],
    "",
    "inline",
  );
export const panel = (title, body) =>
  h`<section class="panel stack"><h2>${title}</h2>${body}</section>`;
export const heading = (title, sub = "", links = "") =>
  h`<div class="heading"><div><h1>${title}</h1>${sub && h`<p>${sub}</p>`}</div>${links}</div>`;
export const row = (...v) => h`<div class="row">${v}</div>`;
export const grid = (items, cls = "") =>
  h`<div class="grid ${cls}">${items}</div>`;
export const market = (r) =>
  Object.hasOwn(markets, r.query.market)
    ? r.query.market
    : r.user?.market || "KE";
export const route = (path, m) =>
  path + (path.includes("?") ? "&" : "?") + "market=" + m;
export const logo = h`<a href="/" class="brand" aria-label="PIIK home"><img src="/assets/favicon.svg" alt="" width="41" height="41">PIIK</a>`;
const groups = [
  [
    "Explore",
    ["Buy", "/properties?deal=Sale"],
    ["Rent", "/properties?deal=Rent"],
    ["Land", "/properties?category=Land"],
    ["Commercial", "/properties?category=Commercial"],
    ["Requests", "/requests"],
    ["Markets", "/markets"],
  ],
  [
    "Professionals",
    ["Find a professional", "/professionals"],
    ["Profession finder", "/directory.html"],
    ["Marketing Studio", "/studio"],
    ["Official registers", "/verify.html#official-hub"],
  ],
  [
    "Property tools",
    ["All calculators", "/tools.html"],
    ["Mortgage & finance", "/mortgage.html"],
    ["Compare premises", "/premises.html"],
    ["Land & construction", "/construction.html"],
    ["Investment", "/investment"],
    ["PIIK Check", "/verify.html"],
  ],
  [
    "Intelligence",
    ["Weekly", "/weekly.html"],
    ["Watch", "/watch.html"],
    ["Official updates", "/updates.html"],
    ["Knowledge Centre", "/knowledge.html"],
    ["Search resources", "/search.html"],
    ["RSS", "/feed.xml"],
  ],
  [
    "PIIK",
    ["About", "/about.html"],
    ["Help centre", "/help"],
    ["Contact", "mailto:info@piikkenya.com"],
    ["Safety & reporting", "/report"],
    ["Terms & policies", "/policies"],
  ],
];
const policyLinks = [
  ["Terms", "/terms.html"],
  ["Privacy", "/privacy.html"],
  ["Cookie preferences", "/cookies"],
  ["Listing rules", "/listing-rules"],
  ["Community standards", "/standards"],
  ["Copyright", "/copyright"],
  ["Contact", "mailto:info@piikkenya.com"],
];
export function footer(r) {
  const m = market(r);
  return h`<footer class="foot"><div class="wrap"><div class="footnav">${groups.map(([name, ...items], i) => h`<div><strong>${name}</strong>${items.map(([label, path]) => link(i === 0 || path === "/professionals" ? route(path, m) : path, label))}${i === 1 && r.active.includes(m) && [link("/new/listing", "List property free"), link("/crm", "Private CRM")]}${!i && r.community.includes(m) && link("/community", "Community")}</div>`)}</div><div class="bottom"><span>© ${new Date().getFullYear()} PIIK</span>${policyLinks.map(([l, p]) => link(p, l))}</div></div></footer>`;
}
export function header(r) {
  const m = market(r),
    on = r.active.includes(m),
    flags = { KE: "🇰🇪", SO: "🇸🇴", ET: "🇪🇹" };
  const nav = [
    ...groups[0].slice(1, 5),
    ["Professionals", "/professionals"],
    ["Requests", "/requests"],
  ];
  const more = h`<details class="drop"><summary>Explore ${icon("chevron-down")}</summary><div>${[
    ["Property tools", "/tools.html"],
    ["Marketing Studio", "/studio"],
    ["PIIK Check", "/verify.html"],
    ["Intelligence", "/weekly.html"],
    ["Knowledge Centre", "/knowledge.html"],
    ["Help", "/help"],
  ].map(([l, p]) =>
    link(p, l),
  )}${r.community.includes(m) && link(route("/community", m), "Community")}</div></details>`;
  const links = nav.map(([text, path]) => link(route(path, m), text));
  const sign = r.user ? link("/dashboard", "Dashboard") : "";
  const actions = h`<nav class="quicklinks" aria-label="Marketplace"><div class="wrap">
   ${link(route("/assistant", m), "PIIK Assistant", "assistant-link")}
   ${link(route("/request", m), "Request property", "request-link")}
   ${link(route("/guest", m), "Guest enquiry", "request-link")}
   ${r.user ? link("/dashboard", "Dashboard") : [link(route("/signin", m), "Sign In"), link(route("/join", m), "Create Account")]}
   ${btn(route("/new/listing", m), "List Property")}
  </div></nav>`;
  return h`<a class="skip" href="#main">Skip to content</a><header class="top"><div class="wrap">${logo}<nav class="desktop" aria-label="Main">${links}${link(m === "KE" ? "/tools.html" : route("/tools.html", m), "Tools")}${more}</nav><div class="account"><details class="drop country"><summary><span aria-hidden="true">${flags[m]}</span> ${markets[m]} ${icon("chevron-down")}</summary><div>${Object.entries(markets).map(([k, v]) => link(route(["/properties", "/requests", "/professionals", "/markets"].includes(r.path) ? r.path : "/", k), v))}<label class="lang-picker" hidden>Search language<select id="piik-language"><option value="en">English</option><option value="sw" lang="sw">Kiswahili</option><option value="so" lang="so">Soomaali</option><option value="am" lang="am">አማርኛ</option></select></label></div></details>${btn("/studio", "Create poster")}<details class="drop mobile"><summary aria-label="Menu">${icon("menu")}</summary><div>${sign}${links}${link(m === "KE" ? "/tools.html" : route("/tools.html", m), "Tools")}${more}</div></details></div></div></header>${actions}`;
}
export function layout(r, title, body, opts = {}) {
  const canonical = origin + (opts.url || r.path);
  const description =
    opts.description ||
    "Search for property, connect with professionals and compare costs across Kenya, Ethiopia and Somalia.";
  const image = origin + (opts.image || "/assets/imagery/residence-1024.webp");
  return (
    "<!doctype html>" +
    h`<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | PIIK</title><meta name="description" content="${description}"><link rel="icon" href="/assets/favicon.svg"><link rel="canonical" href="${canonical}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${image}"><link rel="alternate" type="application/rss+xml" href="/feed.xml" title="PIIK Weekly"><link rel="stylesheet" href="/ui/main.css"><script src="/ui/site.js" defer></script><script src="/ui/photo.js" defer></script></head><body>${header(r)}<main id="main" class="${opts.home ? "" : "wrap inner"}">${body}</main>${footer(r)}</body></html>`
  );
}
export function workspace(r) {
  return h`<nav class="sub" aria-label="Workspace">${[
    ["Dashboard", "/dashboard"],
    ["Saved", "/saved"],
    ["Inbox", "/inbox"],
    ["Offers", "/offers"],
    ["CRM", "/crm"],
    ["Team", "/team"],
    ["Studio", "/studio"],
    ["Account", "/account"],
  ].map(([l, p]) =>
    link(p, l, r.path === p ? "current" : ""),
  )}${r.user.staff && link("/admin", "Control centre")}${small("/logout", {}, "Sign out", "plain")}</nav>`;
}
export function card(p) {
  return h`<article class="tile"><a href="${url(p)}">${p.photo ? h`<img src="/image/${p.photo}" alt="" loading="lazy">` : ""}<div><small>${p.kind === "external" ? "External reference · " : ""}${p.city} · ${p.category}</small><h3>${p.title}</h3>${p.price && h`<strong>${price(p.price, p.currency)} · ${p.period}</strong>`}<p>${p.description.slice(0, 110)}${p.description.length > 110 ? "…" : ""}</p></div></a></article>`;
}
export function totals(p) {
  if (p.category !== "Commercial" || p.period !== "Monthly") return "";
  const { upfront, monthly } = costs(p);
  return h`<div class="stack"><h3>Occupancy costs</h3>${[
    ["Move in", upfront],
    ["Each month", monthly],
  ].map(
    ([name, g]) =>
      h`<div><strong>${name} · ${price(g.total, p.currency)}</strong>${g.missing.length > 0 && h`<p>Known subtotal. Still unknown — ${g.missing.join(", ")}</p>`}</div>`,
  )}<small>Move-in includes the first month’s rent. Advance months are additional.</small>${link("/premises.html", "Compare premises with your own figures →")}</div>`;
}
