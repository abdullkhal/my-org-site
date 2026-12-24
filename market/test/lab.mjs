import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.PIIK_CHROMIUM || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 870 } });
  const dev = await page.context().newCDPSession(page);
  await dev.send("Network.enable");
  await dev.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: 200000,
    uploadThroughput: 80000,
  });
  await page.addInitScript(() => {
    window.metrics = { cls: 0, lcp: null };
    new PerformanceObserver((list) => {
      for (const x of list.getEntries())
        if (!x.hadRecentInput) window.metrics.cls += x.value;
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver(
      (list) => (window.metrics.lcp = list.getEntries().at(-1).startTime),
    ).observe({ type: "largest-contentful-paint", buffered: true });
  });
  for (const port of [3200, 3000]) {
    const base = "http://127.0.0.1:" + port;
    await page.goto(base + "/");
    await page.waitForTimeout(800);
    console.log(
      port,
      await page.evaluate(() => ({
        ...window.metrics,
        bytes: performance
          .getEntriesByType("resource")
          .reduce((sum, x) => x.transferSize + sum, 0),
      })),
    );
    await page.locator(".country summary").click();
    await page.locator(".country a").nth(1).click();
    await page.waitForURL("**/?market=ET");
    assert.match(await page.innerText("h1"), /Ethiopia/);
    await page.goto(base + "/mortgage.html?market=ET");
    assert.equal(await page.locator("#worksheet-currency").inputValue(), "ETB");
    for (const [id, val] of Object.entries({
      principal: 1200000,
      term: 12,
      rate: 0,
    }))
      await page.fill("#A-" + id, String(val));
    await page.press("#A-rate", "Enter");
    assert.match(await page.locator("#report").innerText(), /ETB 100,000/);
    await page.goto(base + "/professionals");
    await page.setViewportSize({ width: 720, height: 450 });
    await dev.send("Emulation.setPageScaleFactor", { pageScaleFactor: 2 });
    assert(
      await page.evaluate(
        () =>
          visualViewport.scale === 2 &&
          document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await dev.send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
    await page.setViewportSize({ width: 390, height: 870 });
    if (port === 3200) {
      const res = await page.request.post(base + "/join", {
        form: { email: "demo@example.test" },
        headers: { origin: base },
      });
      assert.equal(res.status(), 503);
      assert.equal(
        (await page.request.get(base + "/health").then((r) => r.json()))
          .accounts,
        false,
      );
    }
  }
  console.log(
    "Slow network, zoom, account gate, currency and selector checks passed",
  );
} finally {
  await browser.close();
}
