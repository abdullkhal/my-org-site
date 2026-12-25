import sharp from "sharp";
import multer from "multer";
import { assistRoutes } from "./assist.mjs";
import { guestRoutes } from "./guest.mjs";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import fs from "node:fs";
import path from "node:path";
import { env, curr, local, origin, need, data } from "./core.mjs";
import { authRoutes, session, enabled } from "./auth.mjs";
import { opsRoutes } from "./ops.mjs";
import { postRoutes } from "./posts.mjs";
import { crmRoutes } from "./crm.mjs";
import { publicRoutes } from "./public.mjs";
import { formRoutes } from "./forms.mjs";
import {
  layout,
  h,
  link,
  heading,
  btn,
  market,
  raw,
  esc,
  header,
  footer,
} from "./ui.mjs";
import { extras } from "./extras.mjs";
import { business } from "./business.mjs";
import { url } from "./posts.mjs";
import { startMedia } from "./services.mjs";
const app = express();
if (enabled && !local) startMedia();
const publicLive = !local && env.PUBLIC_RELEASE === "yes";
app.disable("x-powered-by");
app.set("query parser", "simple");
if (env.TRUST_ONE_PROXY === "yes") app.set("trust proxy", 1);
const captcha = enabled && !local ? ["https://challenges.cloudflare.com"] : [];
app.use(
  helmet({
    strictTransportSecurity: local ? false : undefined,
    referrerPolicy: { policy: "same-origin" },
    contentSecurityPolicy: {
      directives: {
        "upgrade-insecure-requests": local ? null : [],
        "default-src": ["'self'"],
        "script-src": ["'self'", ...captcha],
        "frame-src": ["'self'", ...captcha],
        "style-src": ["'self'"],
        "img-src": ["'self'", "blob:", "data:"],
        "base-uri": ["'none'"],
        "object-src": ["'none'"],
        "frame-ancestors": ["'none'"],
        "form-action": ["'self'"],
      },
    },
  }),
);
app.use((r, s, n) => {
  s.set("Permissions-Policy", "camera=(),microphone=(),geolocation=()");
  if (
    !publicLive ||
    /^\/(image|admin|manage|edit|account|team|dashboard|inbox|offers|saved|export|crm|new|signin|join|recover|reset|report|compare)(\/|$)/.test(
      r.path,
    )
  )
    s.set("X-Robots-Tag", "noindex, nofollow");
  if (r.method === "POST")
    need(
      r.headers.origin === origin ||
        (local && r.headers.origin === "http://localhost:" + env.PORT),
      "Origin check failed.",
    );
  n();
});
const file = (f) => (r, s) => s.sendFile(path.resolve(f), { maxAge: 3600000 });
app.use(
  "/ui",
  express.static("market/public", {
    index: false,
    maxAge: 60000,
    redirect: false,
  }),
);
app.get(
  "/font/sans.woff2",
  file(
    "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  ),
);
for (const f of ["normal", "italic"])
  app.get(
    "/font/" + (f === "normal" ? "serif" : f) + ".woff2",
    file(
      "node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-wght-" +
        f +
        ".woff2",
    ),
  );
for (const f of [
  "editorial.css",
  "style.css",
  "tools.js",
  "editorial.js",
  "app.js",
  "feed.xml",
  "assets/piik-logo.webp",
  "assets/favicon.svg",
])
  app.get("/" + f, file(f));
for (const f of fs
  .readdirSync("assets/imagery")
  .filter((x) => x.endsWith(".webp")))
  app.get("/assets/imagery/" + f, file("assets/imagery/" + f));
app.get("/robots.txt", (r, s) =>
  s
    .type("text")
    .send(
      publicLive
        ? fs.readFileSync("robots.txt", "utf8")
        : "User-agent: *\nDisallow: /",
    ),
);
app.use(
  express.urlencoded({ extended: false, limit: "125kb", parameterLimit: 85 }),
);
const writeLimit = rateLimit({
  windowMs: 60000,
  limit: local ? 600 : 45,
  legacyHeaders: false,
  standardHeaders: true,
});
app.use((r, s, n) => {
  s.set("Cache-Control", "private, no-store");
  if (r.method === "POST") return writeLimit(r, s, n);
  n();
});
app.use(session);
app.get("/health", (r, s) =>
  s.status(r.offline ? 503 : 200).json({
    status: r.offline ? "degraded" : "ok",
    accounts: r.active.length > 0,
  }),
);
app.get("/sitemap.xml", async (r, s) => {
  const paths = [
    "properties",
    "professionals",
    "requests",
    "policies",
    "studio",
    "help",
    "markets",
    "investment",
    "listing-rules",
    "cookies",
    "standards",
    "copyright",
    "information",
  ];
  if (r.active.length)
    paths.push(
      ...(
        await data(
          null,
          (q) =>
            q`select id,kind,slug from posts p where live(p) and kind not in ('external','comment') limit 5000`,
        )
      ).map((p) => url(p).slice(1)),
    );
  s.type("xml").send(
    fs
      .readFileSync("sitemap.xml", "utf8")
      .replace(
        /<url>\s*<loc>https:\/\/piikkenya.com\/credits.html<\/loc>\s*<\/url>/,
        "",
      )
      .replace(
        "</urlset>",
        paths
          .map(
            (p) => "<url><loc>https://piikkenya.com/" + esc(p) + "</loc></url>",
          )
          .join("") + "</urlset>",
      ),
  );
});
const throttle = rateLimit({
  limit: local ? 100 : 15,
  windowMs: 900000,
  standardHeaders: true,
  legacyHeaders: false,
});
authRoutes(app, throttle);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5000000, files: 1, fields: 4, fieldSize: 200 },
}).single("image");
postRoutes(app, upload, async (f) => {
  let data;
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
  return data;
});
opsRoutes(app);
crmRoutes(app);
guestRoutes(app);
assistRoutes(app);
publicRoutes(app);
formRoutes(app);
business(app);
extras(app);
app.get("/credits.html", (r, s) => s.redirect(301, "/updates.html"));
const pages = fs
  .readdirSync(".")
  .filter(
    (f) =>
      /^[a-z-]+\.html$/.test(f) &&
      ![
        "index.html",
        "terms.html",
        "privacy.html",
        "credits.html",
        "about.html",
      ].includes(f),
  );
for (const f of pages)
  app.get("/" + f, (r, s) => {
    let html = fs
      .readFileSync(f, "utf8")
      .replace(/<figcaption>[^<]*AI-generated[^<]*<\/figcaption>/gi, "")
      .replace(/AI-generated (illustration of |illustrative scene of )?/gi, "")
      .replace(/<header [\s\S]*?<\/header>/, () => header(r).toString())
      .replace(/<footer [\s\S]*?<\/footer>/, () => footer(r).toString())
      .replace('<body class="editorial">', '<body class="editorial">')
      .replace(
        "</head>",
        '<link href="/ui/main.css" rel="stylesheet"><script src="/ui/site.js" defer></script></head>',
      )
      .replace(/<a class="skip-link".*?<\/a>/, "");
    html = html
      .replace(
        'credits.html#sources">Source review status',
        'updates.html#sources">Browse official information',
      )
      .replaceAll(
        "Independent destination review pending",
        "Contact the authority directly",
      )
      .replace(/Review recorded /g, "Checked ")
      .replace(
        "Seven worksheets and a professional finder added. Automatic updates are off. Check current details with each publisher.",
        "Review publication dates and confirm changes with each publisher.",
      );
    if (f === "directory.html")
      html = html.replace(
        "The directory has no reviewed business profiles yet.",
        '<a href="/professionals?market=KE">Browse professional profiles in Kenya →</a>',
      );
    if (
      [
        "premises.html",
        "mortgage.html",
        "yield.html",
        "rent.html",
        "construction.html",
        "purchase.html",
      ].includes(f)
    ) {
      const currency = curr[market(r)];
      const selector = h`<div class="wrap row inner-short"><label>Worksheet currency<select id="worksheet-currency">${["KSh", "ETB", "SOS", "USD"].map((c) => h`<option ${currency === c ? "selected" : ""}>${c}</option>`)}</select></label><small>Enter all amounts in this currency. Changing units does not convert numbers.</small></div>`;
      html = html.replace(
        '<main id="main">',
        () => '<main id="main">' + selector,
      );
    }
    if (f === "tools.html")
      html = html.replace(
        '<main id="main">',
        '<main id="main"><div class="wrap row inner-short"><a href="/investment">Investment, renovation, off-plan & currency tools →</a><a href="/studio">Marketing Studio →</a></div>',
      );
    if (f === "tools.html" && market(r) !== "KE")
      html = html.replace(
        /href="(investment|(?:premises|mortgage|rent|yield|construction|purchase)\.html)"/g,
        'href="$1?market=' + market(r) + '"',
      );
    s.send(html);
  });
app.use((r, s) => {
  need(false, "Page unavailable.", 404);
});
app.use((e, r, s, next) => {
  if (s.headersSent) return next(e);
  r.active ||= [];
  r.community ||= [];
  const invalid =
    ["ZodError", "SyntaxError", "MulterError"].includes(e.name) ||
    e.code === "ERR_INVALID_URL";
  const errors = {
    23505: "Already recorded or unavailable. Check your details.",
    P0001: "Capacity reached. Archive an item or try later.",
    42501: "You cannot access this record.",
    23503: "This record is still linked.",
  };
  const status = e.safe
    ? e.status
    : invalid
      ? 400
      : errors[e.code]
        ? 409
        : e.status === 413
          ? 413
          : 500;
  const message = e.safe
    ? e.message
    : errors[e.code] ||
      (invalid
        ? "Check your entries, amounts and file sizes."
        : status === 413
          ? "The upload is too large."
          : "This action is temporarily unavailable.");
  if (status === 500)
    console.error(
      "Request failure",
      e.name,
      e.code,
      local && e.stack?.split("\n").find((x) => x.includes("/market/")),
    );
  if (status === 401 && r.method === "GET")
    return s.redirect(303, "/signin?market=" + market(r));
  s.status(status).send(
    layout(r, "Unable to continue", [
      heading(message),
      h`<div class="row"><button data-back>Go back</button>${link("/", "Home")} ${r.user ? link("/account", "Account") : link("/signin", "Sign in")}</div>`,
    ]),
  );
});
app.listen(+env.PORT || 3000, local ? "127.0.0.1" : "0.0.0.0", () =>
  console.log("PIIK ready at " + origin),
);
