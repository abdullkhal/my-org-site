"use strict";
const unit = $("[name=unit]");
try {
  if (localStorage.getItem("piik-choice") === "on")
    unit.value = localStorage.getItem("piik-unit") || unit.value;
} catch {}
unit.onchange = () => {
  try {
    if (localStorage.getItem("piik-choice") === "on")
      localStorage.setItem("piik-unit", unit.value);
  } catch {}
  document.querySelectorAll("output").forEach((x) => (x.textContent = ""));
};
const fmt = (x, c = unit.value) =>
  c + " " + x.toLocaleString("en-KE", { maximumFractionDigits: 2 });
for (const form of document.querySelectorAll("[data-tool]")) {
  const out = form.nextElementSibling;
  form.onreset = form.oninput = () => {
    out.textContent = "";
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const [a, b, c, d, f, g, h, i, j, k, l] = [
      ...form.querySelectorAll("[type=number]"),
    ].map((x) => +x.value);
    let result;
    switch (form.dataset.tool) {
      case "0": {
        const cash = b * 12 - c - d;
        result =
          a && f && h && i
            ? "Annual cash flow " +
              fmt(cash) +
              "\nHolding period ROI " +
              (((cash * h + g - f) / f) * 100).toFixed(2) +
              "% · assumes constant cash flow and net sale proceeds after repaying debt.\nPrice per m² " +
              fmt(a / i) +
              "\nRent over term " +
              fmt(j * h) +
              " · buy outright " +
              fmt(a + k * h - l) +
              " net of sale. No discounting or financing in the outright comparison."
            : "Enter positive price, cash invested, holding period and floor area.";
        break;
      }
      case "1":
        result =
          d && Number.isInteger(d) && d <= 360 && a >= b + c
            ? "Balance " +
              fmt(a - b - c) +
              "\n" +
              Array.from(
                { length: d },
                (_, i) =>
                  "Instalment " +
                  (i + 1) +
                  " · " +
                  fmt(
                    (Math.round(((a - b - c) * 100 * (i + 1)) / d) -
                      Math.round(((a - b - c) * 100 * i) / d)) /
                      100,
                  ),
              ).join("\n")
            : "Check deposit, final payment and 1–360 whole instalments.";
        break;
      case "2": {
        const n = Math.ceil(a * b * (1 + c / 100));
        result =
          n +
          " units including waste · total " +
          fmt((n * d + f) * (1 + g / 100)) +
          " including labour and contingency.";
        break;
      }
      case "3":
        result = b
          ? fmt(a * b, form.elements.target.value) +
            " at your assumed rate of " +
            b +
            " per " +
            unit.value +
            " on " +
            form.elements.asof.value
          : "Enter a positive rate.";
    }
    out.textContent = result;
  };
}
