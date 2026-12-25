import { chromium } from "playwright";
import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
const root = "https://piik-v6-staging.maltedlabel64.chatgpt.site";
const browser = await chromium.launch({
  executablePath: process.env.PIIK_CHROMIUM,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  page.setDefaultTimeout(12000);
  const go = async (path) => {
    const r = await page.goto(root + path);
    assert.equal(r.status(), 200);
    assert.equal(new URL(page.url()).origin, root);
  };
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.name));
  await go("/?market=KE&lang=sw");
  assert.equal((await page.innerText(".finder button")).trim(), "Tafuta");
  await page.fill(".finder [name=location]", "Nairobi");
  await page.locator(".tabs label").nth(1).click();
  await page.click(".finder button");
  await page.waitForURL("**/properties?**");
  assert.equal(await page.inputValue("form.filters [name=deal]"), "Rent");
  assert.equal(
    await page.inputValue("form.filters [name=location]"),
    "Nairobi",
  );
  console.log("Mobile Kiswahili discovery passed");
  await go("/investment");
  const currency = page.locator('[data-tool="3"]');
  for (const [name, value] of Object.entries({
    n0: "100",
    n1: "0.5",
    asof: "2026-01-01",
  }))
    await currency.locator("[name=" + name + "]").fill(value);
  await currency.getByText("Calculate").click();
  assert.match(await currency.locator("..").innerText(), /USD 50/);
  console.log("Currency calculation passed");
  await go("/studio");
  await page.fill("[name=title]", "Synthetic staging check");
  for (const label of ["Download PNG", "PDF brochure"]) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByText(label, { exact: true }).click(),
    ]);
    assert.ok((await stat(await download.path())).size > 1000);
    console.log(label, "passed");
  }
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await go("/");
    for (const label of [
      "Sign In",
      "Create Account",
      "List Property",
      "PIIK Assistant",
    ]) {
      const button = page
        .locator(".quicklinks")
        .getByText(label, { exact: true });
      const box = await button.boundingBox();
      assert.ok(
        box &&
          box.width > 0 &&
          box.x >= 0 &&
          box.x + box.width <= width &&
          box.y < 300,
        label + " " + width,
      );
    }
  }
  console.log("Desktop and mobile navigation passed");
  await page.locator(".quicklinks").getByText("PIIK Assistant").click();
  await page.fill(
    "#guide-query input",
    "Rent a 2 bedroom flat in Nairobi under 50,000",
  );
  await page.click("#guide-run");
  const search = new URL(
    await page
      .locator("#guide-answer a")
      .first()
      .evaluate((a) => a.href),
  );
  for (const [key, value] of Object.entries({
    location: "Nairobi",
    deal: "Rent",
    beds: "2",
    category: "Apartment",
    budget: "50000.00",
  }))
    assert.equal(search.searchParams.get(key), value, key);
  assert.ok(
    (await page.locator('#guide-external a[rel~="noreferrer"]').count()) >= 1,
  );
  console.log("Assistant parsing and external attribution passed");
  for (const path of ["/guest", "/request", "/new/listing"]) {
    await go(path);
    const sent = [];
    const observe = (r) => {
      if (r.method() !== "GET" || r.url().includes("PrivateTest"))
        sent.push(r.method());
    };
    page.on("request", observe);
    await page.fill("#local-draft [name=title]", "PrivateTest");
    await page.fill("#local-draft [name=city]", "Nairobi");
    if (path !== "/guest")
      await page.fill("#local-draft [name=price]", "50000");
    await page.fill("#local-draft [name=description]", "PrivateTest notes");
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      page.click("[data-save-draft]"),
    ]);
    await page.fill("#local-draft [name=title]", "");
    await page.setInputFiles("#open-draft", await dl.path());
    await page.getByText("Draft opened on this device.").waitFor();
    assert.equal(
      await page.inputValue("#local-draft [name=title]"),
      "PrivateTest",
    );
    page.off("request", observe);
    assert.deepEqual(sent, []);
  }
  console.log("Three local draft round trips, no uploads");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
