import { createServer } from "node:http";
import { chromium } from "playwright";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import assert from "node:assert/strict";
const worker = (
  await import(resolve(process.argv[2] || ".private/worker/server/index.js"))
).default;
const root = "http://127.0.0.1:3430";
// Exercise both configuration warnings and transport failures without using
// provider secrets or contacting real services.
const realFetch = globalThis.fetch;
try {
  const baseline = {
    database: true,
    auth: true,
    storage: true,
    listings: 0,
    directSignupClosed: true,
    emailOnly: true,
    privateBucket: true,
  };
  for (const [override, expected] of [
    [{}, "ok"],
    [{ directSignupClosed: false }, "configuration_required"],
    [{ emailOnly: false }, "configuration_required"],
    [{ privateBucket: false }, "configuration_required"],
    [{ privateBucket: null }, "unverified"],
    [{ listings: "invalid" }, "unverified"],
  ]) {
    globalThis.fetch = async (url, options) => {
      assert.equal(new URL(url).pathname, "/functions/v1/piik-status");
      assert.equal(options.headers["x-piik-check"], "test-only");
      return Response.json({
        ...baseline,
        ...override,
        extra: "do-not-forward",
      });
    };
    const response = await worker.fetch(new Request(root + "/health"), {
      PIIK_STATUS: "test-only",
    });
    const body = await response.json();
    assert.equal(body.status, expected);
    assert.equal(body.accounts, false);
    assert.equal(body.extra, undefined);
    assert.equal(response.status, expected === "unverified" ? 503 : 200);
  }
} finally {
  globalThis.fetch = realFetch;
}
const server = createServer(async (req, res) => {
  const r = await worker.fetch(
    new Request(root + req.url, { method: req.method }),
    {},
  );
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
});
server.listen(3430, "127.0.0.1");
const browser = await chromium.launch({
  executablePath: process.env.PIIK_CHROMIUM || "/usr/bin/chromium",
});
try {
  for (const [route, status, method] of [
    ["/health", 503],
    ["/.env", 404],
    ["/join", 405, "POST"],
    ["/dashboard", 404],
    ["/pdf.js", 200],
    ["/font/sans.woff2", 200],
  ]) {
    const res = await fetch(root + route, { method });
    assert.equal(res.status, status, route);
    assert.match(res.headers.get("x-robots-tag"), /noindex/);
    assert.match(
      res.headers.get("content-security-policy"),
      /frame-ancestors 'none'/,
    );
    await res.arrayBuffer();
  }
  const crawl = await promisify(execFile)("python3", [
    "market/test/crawl.py",
    "3430",
  ]);
  console.log(crawl.stdout.trim());
  const page = await browser.newPage({ acceptDownloads: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [lang, market, label] of [
    ["sw", "KE", "Tafuta"],
    ["so", "SO", "Raadi"],
    ["am", "ET", "ፈልግ"],
  ]) {
    await page.goto(root + "/?market=" + market);
    await page.locator(".country summary").first().click();
    await Promise.all([
      page.waitForURL("**&lang=" + lang),
      page.selectOption("#piik-language", lang),
    ]);
    await page.waitForLoadState();
    assert.equal((await page.innerText(".finder button")).trim(), label);
    const check = async () => {
      for (const width of [320, 390, 768, 1440]) {
        await page.setViewportSize({ width, height: 880 });
        const size = await page.evaluate(
          () => document.documentElement.scrollWidth,
        );
        assert.equal(
          size,
          width,
          lang + " " + width + " " + page.url() + " " + size,
        );
      }
    };
    await check();
    await page.fill("input[name=location]", "Kismayo");
    await page.locator(".tabs label").nth(1).click();
    await page.fill("input[name=budget]", "32000");
    await page.click(".finder button");
    await page.waitForURL("**/properties?**");
    for (const [name, v] of Object.entries({
      market,
      deal: "Rent",
      budget: "32000",
      location: "Kismayo",
      lang,
    }))
      assert.equal(
        await page.inputValue("form.filters [name=" + name + "]"),
        v,
      );
    await check();
  }
  await page.goto(root + "/studio");
  await page.fill("[name=title]", "Private title");
  await page.fill("[name=place]", "Nairobi");
  await page.fill("[name=contact]", "Private contact");
  await page.selectOption("[name=status]", "For rent");
  await page.click("#caption-assistant summary");
  await page.selectOption("[name=captionLang]", "sw");
  await page.check("[name=captionAI]");
  const plain = await page.inputValue("[name=caption]");
  await page.click("#draft-caption");
  assert.match(await page.innerText("#suggestion"), /Inapangishwa/);
  assert.equal(await page.inputValue("[name=caption]"), plain);
  await page.click("#apply-caption");
  assert.match(await page.inputValue("[name=caption]"), /Mahali · Nairobi/);
  await page.evaluate(() => {
    localStorage.setItem("piik-choice", "on");
    window.prompts = [];
    Object.defineProperty(window, "LanguageModel", {
      value: {
        availability: async () => "available",
        create: async () => ({
          prompt: async (p) => {
            window.prompts.push(p);
            return window.prompts.length === 1 ? "location" : "invented claim";
          },
          destroy() {},
        }),
      },
    });
  });
  for (let i = 0; i < 6; i++) {
    await page.click("#draft-caption");
    await page.waitForSelector("#apply-caption:visible");
    const suggested = await page.innerText("#suggestion");
    if (i === 0) assert.ok(suggested.startsWith("Mahali"));
    assert.ok(!suggested.includes("invented"));
  }
  const prompts = await page.evaluate(() => window.prompts);
  assert.equal(prompts.length, 5);
  assert.doesNotMatch(prompts.join(""), /Private|Nairobi|Inapangishwa/);
  assert.deepEqual(errors, []);
  console.log(
    "Private Worker headers, 24 translated viewports, 3 searches, offline caption, stubbed model privacy, invalid output and cap passed",
  );
} finally {
  await browser.close();
  server.close();
}
