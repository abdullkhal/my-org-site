"use strict";

// A null operand never becomes an implicit zero in a complete total.
const format = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 2 });
let worksheetCurrency = "KSh";
const cash = x => x == null ? "Unknown" : worksheetCurrency + " " + format.format(x);
const pct = x => x == null ? "Unknown" : format.format(x) + "%";
const complete = values => values.every(x => x != null);
const sum = values => values.reduce((a, b) => a + (b ?? 0), 0);
function amount(...values) {
  if (complete(values)) return cash(sum(values));
  if (values.every(v => v == null)) return "Unknown";
  return cash(sum(values)) + " known subtotal, additional amount unknown";
}
function payment(principal, rate, months) {
  const r = rate / 1200;
  return r ? principal * r / -Math.expm1(-months * Math.log1p(r)) : principal / months;
}

const calculators = {
  mortgage({ principal, deposit, fees, term, rate, income }) {
    const due = payment(principal, rate, term);
    const higher = payment(principal, rate + 2, term);
    const schedule = [];
    let balance = principal;
    for (let month = 1; month <= term; month++) {
      const interest = balance * rate / 1200;
      const paid = due - interest;
      balance = month === term ? 0 : Math.max(0, balance - paid);
      schedule.push([month, cash(paid), cash(interest), cash(balance)]);
    }
    return {
      "Monthly payment": cash(due),
      "Total interest": cash(due * term - principal),
      "Total loan repayments": cash(due * term),
      "Deposit and fees": amount(deposit, fees),
      "Share of income": pct(income && 100 * due / income),
      "Monthly at +2 points": cash(higher),
      "Extra each month": cash(higher - due),
      schedule
    };
  },
  rent({ rent, utilities, service, deposit, advance, moving, fees, income }) {
    const monthly = [rent, utilities, service];
    const known = income && complete(monthly);
    return {
      "Cash to move": amount(deposit, advance, moving, fees),
      "Potentially refundable": cash(deposit),
      "Fees and moving": amount(fees, moving),
      "Monthly housing": amount(...monthly),
      "Share of income": pct(known ? sum(monthly) * 100 / income : null),
      "Income left": cash(known ? income - sum(monthly) : null)
    };
  },
  premises(x) {
    const deposit = x.months == null ? null : x.rent * x.months;
    const age = x.checked ? Math.floor((Date.now() - Date.parse(x.checked)) / 86400000) : null;
    return {
      "Locality": x.locality || "Unknown",
      "Initial cash": amount(x.rent, deposit, x.service, x.goodwill, x.agency, x.utilities, x.fit, x.permits, x.other),
      "Monthly occupancy": amount(x.rent, x.service, x.bills),
      "Deposit": cash(deposit),
      "Availability": age == null ? "Unknown" : x.checked + (age > 30 ? " · Recheck" : " · Confirm before paying")
    };
  },
  yield({ value, rent, vacancy, expenses }) {
    const net = complete([vacancy, expenses]) ? (12 - vacancy) * rent - expenses : null;
    return {
      "Gross annual yield": pct(1200 * rent / value),
      "Net annual yield": pct(net == null ? null : 100 * net / value),
      "Net annual income": cash(net)
    };
  },
  construction({ area, rate, fees, site, permits, reserve }) {
    const base = area * rate;
    const items = [base, fees, site, permits];
    return {
      "Base build": cash(base),
      "Before contingency": amount(...items),
      "Including contingency": cash(complete([...items, reserve]) ? sum(items) * (1 + reserve / 100) : null)
    };
  },
  purchase({ price, duty, registration, legal, valuation, other, deposit }) {
    if (deposit > price) throw Error("Deposit cannot exceed the agreed price.");
    const items = [price, duty, registration, legal, valuation, other];
    return {
      "Acquisition cost": amount(...items),
      "Remaining cash": cash(complete([...items, deposit]) ? sum(items) - deposit : null)
    };
  },
  area({ area, unit }) {
    const factors = { "m²": 1, hectares: 10000, acres: 4046.8564224 };
    return Object.fromEntries(Object.entries(factors).map(([label, factor]) => {
      const result = area * factors[unit] / factor;
      return [label, result.toLocaleString("en-KE", { maximumSignificantDigits: 12 })];
    }));
  }
};

if (typeof module !== "undefined") module.exports = calculators;
else initSheet(document.querySelector(".sheet"));

function initSheet(sheet) {
  const tool = sheet.dataset.tool;
  const form = sheet.querySelector("form");
  const report = sheet.querySelector("#report");
  const issue = sheet.querySelector("#issue");
  const outputs = sheet.querySelector("#outputs");
  const file = sheet.querySelector("#file");
  const groups = [...form.querySelectorAll("fieldset")].map(group => [...group.querySelectorAll("[data-key]")]);
  const label = input => input.parentElement.firstChild.textContent.replace(/ \*$/, "");
  const key = input => input.dataset.key;
  const blank = input => input.value === "" && !input.validity.badInput;
  const values = group => Object.fromEntries(group.map(input => [key(input), input.value]));
  const currencySelect = document.getElementById("worksheet-currency");
  function displayCurrency() {
    if (!currencySelect) return;
    worksheetCurrency = currencySelect.value;
    for (const node of sheet.querySelectorAll("label, p")) {
      for (const text of node.childNodes) {
        if (text.nodeType === Node.TEXT_NODE) text.textContent = text.textContent.replace(/\b(KSh|ETB|USD|SOS)\b/g, worksheetCurrency);
      }
    }
    for (const field of sheet.querySelectorAll("[aria-label]")) {
      field.setAttribute("aria-label",field.getAttribute("aria-label").replace(/\b(KSh|ETB|USD|SOS)\b/g, worksheetCurrency));
    }
    invalidate();
  }
  let snapshot;
  if (currencySelect) {
    currencySelect.addEventListener("change", displayCurrency);
    displayCurrency();
  }
  form.hidden = false;
  form.noValidate = true;
  function invalidate() {
    outputs.hidden = true;
    report.replaceChildren();
    issue.textContent = "";
    snapshot = null;
  }
  function parse(group) {
    return Object.fromEntries(group.map(input => {
      if (input.type === "date") input.max = new Date().toISOString().slice(0, 10);
      if (!input.checkValidity() || input.value.length > 110 || (input.type === "number" && /e/i.test(input.value))) {
        if (input.isConnected) input.focus();
        throw Error(input.getAttribute("aria-label") + " — " + (input.validationMessage || "Check the value and use ordinary decimal notation."));
      }
      return [key(input), blank(input) ? null : input.type === "number" ? input.valueAsNumber : input.value.trim()];
    }));
  }
  function append(parent, tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  function calculate() {
    invalidate();
    const active = groups.filter((group, i) => !i || !group.every(blank));
    const inputs = active.map(parse);
    const results = inputs.map(calculators[tool]);
    snapshot = { version: 1, tool, inputs: active.map(values) };
    if (worksheetCurrency !== "KSh") Object.assign(snapshot,{version: 2, currency: worksheetCurrency});
    append(report, "h2", results.length === 2 ? "Side by side" : "Your estimate");
    const table = append(report, "table", "");
    function row(title, cells, header = false) {
      const tr = table.insertRow();
      append(tr, "th", title).scope = header ? "col" : "row";
      for (const cell of cells) {
        if (header) append(tr, "th", cell).scope = "col";
        else append(tr, "td", cell);
      }
    }
    row("Estimate", results.map((_, i) => tool === "premises" ? "Unit " + "AB"[i] : "Result"), true);
    for (const title of Object.keys(results[0])) {
      if (title !== "schedule") row(title, results.map(result => result[title]));
    }
    row("Assumptions", inputs.map(() => "Your inputs"), true);
    for (const field of groups[0]) {
      row(label(field), inputs.map(x => x[key(field)] || (x[key(field)] === 0 ? "0" : "Unknown")));
    }
    const schedule = results[0].schedule;
    if (schedule) {
      const details = append(report, "details", "");
      append(details, "summary", "Monthly amortisation · expand to include in print");
      const ledger = append(details, "table", "");
      const head = ledger.insertRow();
      for (const title of ["Month", "Principal", "Interest", "Balance"]) append(head, "th", title).scope = "col";
      for (const items of schedule) {
        const tr = ledger.insertRow();
        for (const item of items) append(tr, "td", item);
      }
    }
    outputs.hidden = false;
    report.focus();
  }
  form.oninput = event => { if (event.target !== file) invalidate(); };
  form.onreset = invalidate;
  form.onsubmit = event => {
    event.preventDefault();
    try { calculate(); } catch (error) { issue.textContent = error.message; }
  };
  sheet.querySelector("#print").onclick = () => window.print();
  sheet.querySelector("#save").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(snapshot)], { type: "application/json" }));
    link.download = "piik-" + tool + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  sheet.querySelector("#load").onclick = () => file.click();
  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    file.value = "";
    try {
      if (selected.size > 32000) throw Error();
      const data = JSON.parse(await selected.text());
      const loadedCurrency = data?.version === 1 ? "KSh" : data?.currency;
      if (!(data?.version === 1 || (currencySelect && data?.version === 2 && ["USD","ETB","SOS"].includes(loadedCurrency))) || data.tool !== tool || !Array.isArray(data.inputs) ||
          !data.inputs.length || data.inputs.length > groups.length) throw Error();
      // Verify the entire file on detached controls before replacing any work.
      const draft = data.inputs.map((record, i) => {
        if (Object.keys(record).length !== groups[i].length) throw Error();
        const copy = groups[i].map(input => {
          const raw = record[key(input)];
          if (typeof raw !== "string" || raw.length > 110) throw Error();
          const clone = input.cloneNode(true);
          clone.value = raw;
          if (clone.value !== raw) throw Error();
          return clone;
        });
        calculators[tool](parse(copy));
        return copy;
      });
      form.reset();
      if (currencySelect) {
        currencySelect.value = loadedCurrency;
        displayCurrency();
      }
      draft.forEach((group, i) => group.forEach((field, j) => { groups[i][j].value = field.value; }));
      calculate();
    } catch {
      issue.textContent = "Cannot import. Choose a valid JSON export from this calculator.";
    }
  };
}
