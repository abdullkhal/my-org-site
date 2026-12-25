import { markets, curr, categories } from "./core.mjs";
import {
  h,
  field,
  select,
  btn,
  link,
  market,
  route,
  heading,
  panel,
  layout,
  row,
  memo,
} from "./ui.mjs";

export function prepare(r, kind) {
  const m = market(r),
    listing = kind === "listing",
    enquiry = kind === "enquiry";
  const title = listing
    ? "List Property"
    : enquiry
      ? "Guest enquiry"
      : "Request a property";
  return layout(r, title, [
    heading(title, markets[m]),
    panel("Prepare a private draft", [
      h`<p>${r.active.includes(m) ? "Sign in to submit a listing for review." : "Online submissions are closed for this market."} Download a draft to keep on your device. Nothing here is sent to PIIK. Omit private contact information and exact addresses.</p>
   <div id="local-draft" class="fields" data-market="${m}" data-kind="${kind}">
   ${field("title", enquiry ? "Subject" : "Headline", "", "text", true, 'maxlength="90"')}
   ${field("city", "City or area", "", "text", true, 'maxlength="70"')}
   ${!enquiry && [select("category", "Property type", categories), select("deal", "Transaction", ["Rent", "Sale"]), field("price", (listing ? "Price" : "Maximum budget") + " (" + curr[m] + ")", "", "number", true), select("period", "Period", ["Monthly", "Weekly", "Yearly", "Once"])]}
   ${memo("description", enquiry ? "Your question" : "Details", "", enquiry ? 600 : 1600)}
   <button type="button" data-save-draft>Download draft</button>
   <label>Open saved draft<input id="open-draft" type="file" accept=".json"></label>
   <p role="status" class="full"></p></div>`,
      row(
        listing && btn(route("/signin", m), "Sign In", "light"),
        listing && link("/studio", "Create a poster"),
        link(route("/assistant", m), "PIIK Assistant"),
      ),
    ]),
  ]);
}

export function assistRoutes(app) {
  app.get("/assistant", (r, s) => {
    const m = market(r);
    s.send(
      layout(r, "PIIK Assistant", [
        heading(
          "PIIK Assistant",
          "Find a property, plan a budget or work out what to check next.",
        ),
        panel("What are you looking for?", [
          h`<div class="fields" id="guide-query">
 ${select("country", "Market", markets, m)}
 ${field("question", "Describe your search or ask a question", "", "text", true, 'maxlength="240" placeholder="Rent a 2 bedroom flat in Nairobi under 50,000"')}
 <div class="row full"><button type="button" id="guide-run">Ask PIIK</button><button type="button" class="light" data-prompt="How do I check an agent?">Check an agent</button><button type="button" class="light" data-prompt="Calculate commercial premises costs">Compare costs</button></div>
 <small class="full">Answers use PIIK guides and search rules on this device. Keep personal information out of questions.</small></div>
 <div class="stack" aria-live="polite" id="guide-answer"></div>`,
        ]),
        panel("Other places to search", [
          h`<p>These external sites manage their own advertisements. PIIK has not checked the properties or advertisers. No question or search details are shared when you open these links.</p><div class="row" id="guide-external"></div>`,
        ]),
        row(
          btn(route("/request", m), "Request a property"),
          link(route("/guest", m), "Guest enquiry"),
        ),
        h`<script src="/ui/assistant.js" defer></script>`,
      ]),
    );
  });
}
