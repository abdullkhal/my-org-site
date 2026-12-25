import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
const target = process.argv[2] || ".private/worker";
const ORIGIN = process.env.PREVIEW_ORIGIN;
assert(/^https:\/\/[\w.-]+$/.test(ORIGIN));
const PORT = "3426",
  base = "http://127.0.0.1:" + PORT;
const app = spawn(process.execPath, ["market/server.mjs"], {
  env: { PORT, ORIGIN, PATH: process.env.PATH },
  stdio: "inherit",
});
try {
  for (let i = 0; i < 60; i++) {
    await delay(100);
    assert.equal(app.exitCode, null);
    if (
      await fetch(base + "/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
  }
  assert.deepEqual(await (await fetch(base + "/health")).json(), {
    status: "ok",
    accounts: false,
  });
  const assets = {},
    pages = [
      "/",
      ...readdirSync(".")
        .filter((n) => /^[a-z-]+\.html$/.test(n) && n !== "credits.html")
        .map((n) => "/" + n),
      ..."properties markets professionals requests studio help recover report investment policies listing-rules cookies standards copyright information compare community"
        .split(" ")
        .map((n) => "/" + n),
    ];
  const files = [
    "/pdf.js",
    "/robots.txt",
    "/sitemap.xml",
    "/feed.xml",
    "/assets/favicon.svg",
    "/assets/piik-logo.webp",
    "/tools.js",
    "/app.js",
    "/editorial.js",
    "/editorial.css",
    "/style.css",
    ...["sans", "serif", "italic"].map((n) => "/font/" + n + ".woff2"),
    ...readdirSync("market/public")
      .filter((x) => /\.(js|css|txt)$/.test(x))
      .map((n) => "/ui/" + n),
    ...readdirSync("assets/imagery")
      .filter((n) => n.endsWith(".webp"))
      .map((n) => "/assets/imagery/" + n),
  ];
  for (const path of [...files, ...pages]) {
    for (const suffix of pages.includes(path)
      ? ["", "?market=ET", "?market=SO"]
      : [""]) {
      const r = await fetch(base + path + suffix, { redirect: "error" });
      assert.equal(r.status, 200, path);
      const type = r.headers.get("content-type");
      const html = type.startsWith("text/html");
      const val = html
        ? await r.text()
        : Buffer.from(await r.arrayBuffer()).toString("base64");
      if (html) {
        assert(!val.includes('method="post"'), path);
        assert(!val.includes("cf-turnstile"));
      }
      assets[path + suffix] = [
        type,
        html
          ? val
              .replace(
                '<div class="bottom">',
                '<div class="bottom"><a href="/guest">Guest enquiry</a>',
              )
              .replace(
                "Compare costs and prepare questions for your next viewing.</p>",
                'Compare costs and prepare questions for your next viewing.</p><a href="/guest">Make a guest enquiry</a>',
              )
              .replace(
                "There are no public records in this market right now.</p>",
                'There are no public records in this market right now.</p><a href="/guest">Make a guest enquiry</a>',
              )
          : val,
      ];
      if (path === "/") assets.csp = r.headers.get("content-security-policy");
    }
  }
  const source =
    "const assets=" +
    JSON.stringify(assets) +
    ";\n" +
    readFileSync("hosted/worker.mjs", "utf8");
  const bytes = gzipSync(source).length;
  console.log(Object.keys(assets).length, "entries", bytes, "compressed bytes");
  assert(bytes < 3000000);
  mkdirSync(target + "/server", { recursive: true });
  writeFileSync(target + "/server/index.js", source);
} finally {
  app.kill();
}
