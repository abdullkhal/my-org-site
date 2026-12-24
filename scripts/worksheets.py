"""Static, linkable worksheets. Field keys form the v1 local file contract."""
from html import escape as h

# Unmarked fields are optional KSh amounts. A blank means unknown.
TOOLS = {
    "premises": (
        "Compare business premises",
        "Budget for a shop or office. Compare two locations against your customer access, delivery and fit-out needs.",
        "Initial cash includes the first month’s rent and service charge, the deposit (rent × months), goodwill and all one-off costs. Monthly occupancy includes rent, service and other recurring bills. Check refund terms, permitted use, foot traffic and renewals in writing. Availability over 30 days old is flagged for a fresh enquiry.",
        "commercial-costs",
        dict(locality="Locality:text", size="Size (m²):size", floor="Floor:text", use="Proposed use:text",
             needs="Access and location needs:text", source="Quote source (no names):text", checked="Availability checked:date",
             rent="Monthly rent:money!", months="Deposit (months):months", service="Monthly service charge",
             bills="Other monthly bills", goodwill="Goodwill", agency="Agency fee", utilities="Utility connections",
             fit="Fit-out", permits="Permits", other="Other one-off charges", notes="Other cost details:text")),
    "mortgage": (
        "Mortgage repayment",
        "Enter the amount borrowed after your deposit. Use your lender’s annual quote. Compare monthly payments with your take-home income and other commitments.",
        "Fixed monthly payments use principal × r ÷ (1 − (1 + r)⁻ⁿ), where r is annual percent ÷ 1,200 and n is months. At zero interest, divide principal by n. Fees are paid upfront. The stress test adds two percentage points for the full term. Actual variable rates, insurance and lender rounding may change repayments. This is not loan approval.",
        "buying-checks",
        dict(principal="Principal:money!", deposit="Cash deposit", fees="Upfront fees", rate="Annual interest (%):rate!",
             term="Term (whole months):term!", income="Monthly take-home income:positive")),
    "rent": (
        "Residential rent budget",
        "See how much you need to move and how much income remains each month.",
        "Cash to move includes the security deposit, all rent paid in advance (include month one), moving and fees. Add any prepaid bills in fees. Monthly housing = rent + utilities + service. Check deposit refund conditions in the lease. Fees and moving are treated as spent.",
        "rental-deposit",
        dict(rent="Monthly rent:money!", deposit="Security deposit", advance="Advance rent paid in cash",
             utilities="Monthly utilities", service="Monthly service charge", moving="Moving costs",
             fees="Fees and prepaid bills", income="Monthly take-home income:positive")),
    "yield": (
        "Rental yield",
        "Compare gross rent with income after vacancy and operating expenses.",
        "Gross yield = 12 × monthly rent ÷ property value × 100. Net yield uses occupied months only, less annual expenses, before financing and tax. Vacancy is measured in equivalent months per year. Returns can be negative.",
        "buying-checks", dict(value="Property value:money!", rent="Monthly rent:amount!", vacancy="Vacancy (months):vacancy", expenses="Annual expenses")),
    "construction": (
        "Construction budget",
        "Use a quoted cost per square metre to plan your project.",
        "Base = floor area × quoted rate. Add fees, site works and permits outside the quote. Contingency applies to this combined amount. Check exclusions and quantities with a quantity surveyor.",
        "construction-approvals", dict(area="Floor area (m²):size!", rate="Cost per m²:money!", fees="Professional fees",
                                      site="Site works", permits="Permits", reserve="Contingency (%):rate")),
    "purchase": (
        "Purchase costs",
        "Plan for more than the asking price. Get written estimates for taxes and fees.",
        "Total acquisition cost = agreed price + every entered expense. A deposit already paid reduces remaining cash, not the price. Confirm taxes with the relevant authority and your advocate before committing.",
        "buying-checks", dict(price="Agreed price:money!", duty="Duty and taxes", registration="Registration and searches",
                              legal="Legal fees", valuation="Survey and valuation", other="Other costs", deposit="Deposit already paid")),
    "area": (
        "Land area converter",
        "Convert acres, hectares and square metres before comparing parcels.",
        "1 hectare = 10,000 m². 1 international acre = 4,046.8564224 m². Convert to square metres first, then divide by the target unit. Confirm surveyed area and boundaries separately.",
        "land-searches", dict(area="Area:size!", unit="Starting unit:unit!")),
}

# minimum, maximum, step
LIMITS = {
    "amount": (0, 1_000_000_000_000, ".01"), "money": (.01, 1_000_000_000_000, ".01"),
    "positive": (.01, 1_000_000_000_000, ".01"), "size": (.000001, 100_000_000, ".000001"),
    "months": (0, 120, ".01"), "term": (1, 600, 1), "rate": (0, 100, ".0001"),
    "vacancy": (0, 12, ".01"),
}


def field(key, spec, side):
    label, _, kind = spec.partition(":")
    required = kind.endswith("!")
    kind = kind.rstrip("!") or "amount"
    suffix = " (KSh)" if kind in ("money", "amount", "positive") else ""
    name = label + suffix
    attrs = f'id="{side}-{key}" data-key="{key}" aria-label="{name} · {side}"'
    if required:
        attrs += ' required'
    if kind == "unit":
        control = f'<select {attrs}><option>m²</option><option>hectares</option><option>acres</option></select>'
    elif kind in ("date", "text"):
        control = f'<input type="{kind}" maxlength="110" {attrs}>'
    else:
        low, high, step = LIMITS[kind]
        control = f'<input type="number" inputmode="decimal" min="{low}" max="{high}" step="{step}" {attrs}>'
    return f'<label>{name}{" *" if required else ""}{control}</label>'


def worksheet(key):
    title, description, formula, guide, fields = TOOLS[key]
    compare = key == "premises"
    groups = "".join(
        f'<fieldset><legend>{"Unit " + side if compare else "Your figures"}</legend>'
        + "".join(field(k, v, side) for k, v in fields.items()) + "</fieldset>"
        for side in ("AB" if compare else "A")
    )
    hint = " Leave unit B empty to estimate just one space." if compare else ""
    return f"""
<div class="container sheet" data-tool="{key}">
  <p class="kicker"><a href="tools.html">← All calculators</a></p>
  <h1>{title}</h1><p>{description}{hint}</p>
  <noscript>Enable JavaScript for calculations or use the formula below.</noscript>
  <form autocomplete="off" hidden>
    <p>* Required. Enter 0 for no charge. Blank amounts stay unknown. Use estimates only and omit personal details.</p>
    <div class="entry">{groups}</div>
    <div class="controls"><button>Calculate</button><button type="reset">Reset</button>
    <button type="button" id="load">Import JSON</button><input type="file" id="file" accept=".json" hidden></div>
    <p role="alert" id="issue"></p>
  </form>
  <div id="report" tabindex="-1" aria-live="polite"></div>
  <div class="controls" id="outputs" hidden><button id="print">Print / PDF</button><button id="save">Export JSON</button></div>
  <p class="privacy-note">Private to this page. Exports contain your figures in plain text. Keep them safe. These are estimates based on your inputs, not verified listings or quotes.</p>
  <h2>How it works</h2><p>{formula}</p>
  <p class="next"><a href="guide-{guide}.html">Read the related guide</a> · <a href="directory.html">Choose a professional</a> · <a href="verify.html#piik-check">Build a checklist</a> · <a href="updates.html">Source notes</a></p>
</div><script src="tools.js" defer></script>"""
