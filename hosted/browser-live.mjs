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
  await go("/guest");
  await page.selectOption("[name=nickname]", "Alex");
  await page.selectOption("[name=topic]", "Costs");
  await page.check("[name=contact]");
  const send = async (text) => {
    const [r] = await Promise.all([
      page.waitForResponse(
        (r) => r.request().method() === "POST" && r.url() === root + "/guest",
      ),
      page.getByText(text, { exact: true }).click(),
    ]);
    assert.equal(r.status(), 303);
    await page.waitForLoadState();
  };
  await send("Send private enquiry");
  await page.getByText(/Enquiry received/).waitFor();
  await page.reload();
  await page.getByText(/Enquiry received/).waitFor();
  await send("Delete enquiry");
  await page.getByText("Send private enquiry").waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser guest write, reload and deletion passed");
} finally {
  await browser.close();
}
