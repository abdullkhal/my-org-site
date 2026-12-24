import fs from "node:fs";
import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
process.loadEnvFile(".env.test");
const base = process.env.ORIGIN;
assert.equal(base, "http://127.0.0.1:3100");
assert.match(process.env.MIGRATION_URL, /@127.0.0.1:5540/);
const sql = postgres(process.env.MIGRATION_URL);
const out = process.env.QA_DIR || ".private/qa";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PIIK_CHROMIUM || "/usr/bin/chromium",
});
const errors = [],
  violations = [],
  overflow = [],
  axe = fs.readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const page = await browser.newPage({
  viewport: { width: 1440, height: 970 },
  reducedMotion: "reduce",
});
page.setDefaultTimeout(8000);
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (e) => {
  if (e.type() === "error") errors.push(e.text().slice(0, 95));
});
const go = async (path) => {
  const res = await page.goto(base + path);
  assert.ok(res.ok(), path + " " + res.status());
  await page.evaluate(() => document.fonts.ready);
};
const fill = (name, value) =>
  page
    .locator('body [name="' + name + '"]')
    .first()
    .fill(value);
const choose = (name, value) =>
  page
    .locator('select[name="' + name + '"]')
    .first()
    .selectOption(value);
const click = (label) =>
  page.getByRole("button", { name: label, exact: true }).first().click();
const download = async (label) => {
  const [d] = await Promise.all([page.waitForEvent("download"), click(label)]);
  return fs.readFileSync(await d.path());
};
let scans = 0,
  views = 0;
const scan = async (name) => {
  await page.evaluate(axe);
  const list = await page.evaluate(async () =>
    (
      await axe.run(document, {
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      })
    ).violations.map((v) => [
      v.id,
      v.nodes.slice(0, 4).map((n) => n.target.join("/")),
    ]),
  );
  if (list.length) violations.push([name, list]);
  scans++;
};
const responsive = async (name) => {
  for (const width of [360, 390, 768, 1024, 1440, 320]) {
    await page.setViewportSize({ width, height: 970 });
    const scroll = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    if (scroll > width) overflow.push([name, width, scroll]);
    if (name === "home" && [390, 1440].includes(width))
      await page.screenshot({
        path: out + "/" + name + "-" + width + ".png",
        fullPage: true,
      });
    views++;
  }
};
try {
  if (!process.env.SKIP_SWEEP) {
    for (const path of [
      "/",
      "/properties",
      "/professionals",
      "/requests",
      "/join",
      "/signin",
      "/cookies",
      "/tools.html",
      "/verify.html",
      "/premises.html",
      "/studio",
      "/investment",
      "/markets",
      "/community",
      "/directory.html",
      "/report",
      "/policies",
    ]) {
      await go(path);
      await responsive(path === "/" ? "home" : path);
      await scan(path);
      console.log("sweep", path);
    }
    console.log("issues", JSON.stringify({ violations, overflow, errors }));
  }
  await go("/");
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement.getAttribute("href")),
    "#main",
  );
  await page.locator(".tabs label").nth(1).click();
  await fill("location", "Nairobi");
  await click("Search");
  assert.equal(await page.inputValue("[name=deal]"), "Rent");
  await go("/cookies");
  await click("Allow preferences");
  await page.reload();
  assert.match(await page.innerText("[role=status]"), /on/);
  await click("Decline");
  assert.match(await page.innerText("[role=status]"), /off/);
  await go("/investment");
  const currency = page.locator('[data-tool="3"]');
  await currency.locator("[name=n0]").fill("100");
  await currency.locator("[name=n1]").fill("0.5");
  await currency.locator("[name=asof]").fill("2026-01-01");
  await currency.getByText("Calculate").click();
  assert.match(await currency.locator("..").innerText(), /USD 50/);
  await go("/studio");
  const sends = [];
  const listen = (r) => {
    if (r.url().startsWith("blob:" + base + "/")) return;
    if (
      r.method() !== "GET" ||
      !r.url().startsWith(base) ||
      r.url().includes("PosterQA")
    )
      sends.push(r.url().split("?")[0]);
  };
  page.on("request", listen);
  await page.setViewportSize({ width: 390, height: 850 });
  await page.setInputFiles(
    "input[name=photo]",
    "assets/imagery/residence-640.webp",
  );
  await fill(
    "title",
    "PosterQA long headline for an office overlooking the city centre and parkland",
  );
  await fill("price", "KES 40,000 monthly");
  await fill("contact", "QA@example.test");
  await choose("format", "story");
  const png = await download("Download PNG");
  const info = await sharp(png).metadata();
  assert.equal(info.width, 1080);
  assert.equal(info.height, 1920);
  const pdf = await PDFDocument.load(await download("PDF brochure"));
  assert.equal(pdf.getPageCount(), 1);
  assert.deepEqual(sends, []);
  page.off("request", listen);
  console.log("Anonymous exports passed");
  await go("/join");
  const email = randomUUID() + "@example.test";
  await fill("name", "Browser QA");
  await fill("email", email);
  await fill("password", randomUUID());
  await choose("purpose", "Owner");
  for (const key of ["terms", "privacy"])
    await page.locator("body [name=" + key + "]").check();
  await click("Create account");
  console.log(page.url(), await page.locator("h1").innerText());
  await page.waitForURL("**/dashboard");
  await go("/account");
  await click("Send confirmation code");
  const api = "http://127.0.0.1:8125/api/v1/";
  const { messages } = await fetch(api + "messages").then((r) => r.json());
  const msg = messages.find((m) => m.To[0].Address === email);
  const { Text } = await fetch(api + "message/" + msg.ID).then((r) => r.json());
  await fill("code", Text.match(/[\w-]{43}/)[0]);
  await click("Confirm email");
  await go("/dashboard");
  await scan("dashboard");
  await responsive("dashboard");
  await go("/new/listing");
  await scan("create");
  await responsive("create");
  await fill("title", "Browser QA");
  await fill("city", "Nairobi");
  await fill("price", "40000");
  await choose("category", "Commercial");
  await choose("deal", "Rent");
  await fill("description", "Test environment only");
  await page.locator("body [name=rights]").check();
  await click("Save draft");
  await page.waitForURL("**/manage/*");
  const id = page.url().split("/").at(-1);
  await page.setInputFiles(
    "[name=image]",
    "assets/imagery/apartments-640.webp",
  );
  await page.locator("body [name=rights]").check();
  await click("Upload");
  await page.locator(".gallery img").waitFor();
  await go("/studio?id=" + id);
  assert.equal(await page.locator("canvas").getAttribute("data-url"), "");
  await go("/manage/" + id);
  await click("Submit for review");
  await page.getByText("Private preview · pending").waitFor();
  // Admin approval via UI is exercised separately through the API. Promote this isolated fixture to scan the exact poster.
  await sql`update piik.posts set status='published',published=now(),expires=now()+interval '1 day' where id=${id} and status='pending'`;
  await page.setViewportSize({ width: 1440, height: 950 });
  await go("/studio?id=" + id);
  await page.waitForFunction(
    () =>
      document.querySelector("textarea").value.includes("40000") ||
      document.querySelector("textarea").value.includes("40,000"),
  );
  const square = await download("Download PNG");
  const { data, info: i } = await sharp(square)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(i.height, 1080);
  const decoded = jsQR(new Uint8ClampedArray(data), i.width, i.height);
  assert.equal(decoded?.data, base + "/property/" + id);
  await go("/property/" + id);
  await responsive("property");
  await scan("property");
  console.log("Published QR and private draft handling passed");
  console.log(JSON.stringify({ scans, views, violations, overflow, errors }));
  assert.deepEqual([overflow, violations, errors], [[], [], []]);
} finally {
  await browser.close();
  await sql.end();
}
