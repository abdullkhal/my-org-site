import QRCode from "qrcode";
import {
  access,
  data,
  need,
  markets,
  curr,
  policies,
  origin,
  local,
  price,
} from "./core.mjs";
import {
  h,
  link,
  btn,
  field,
  select,
  button,
  memo,
  hidden,
  check,
  panel,
  row,
  small,
  workspace,
  grid,
  heading,
  date,
  layout,
  market,
  route,
} from "./ui.mjs";
import { owned, url } from "./posts.mjs";
import { places } from "./public.mjs";
import { resolve } from "node:path";
const policiesMap = {
  "/terms.html": [
    "Terms of use",
    [
      "Using PIIK",
      "PIIK is a founder-operated online platform. It is not a licensed estate agency. Contact info@piikkenya.com. PIIK provides a place to publish property information, seek premises and contact advertisers. Users make their own decisions. PIIK does not represent either party, negotiate, hold funds, handle deposits or collect commissions.",
    ],
    [
      "Your account",
      "Use an email you control. You must be an adult with authority to act for any organisation you represent. Keep credentials secure and report unauthorised access. Confirm email control before publishing or contacting another user. Never share a code outside your own session.",
    ],
    [
      "Fair access",
      "Initial access is free, subject to available capacity. Accounts normally have five open listings and five photos per listing. We may pause submissions, remove misleading content or suspend misuse. We do not automatically move accounts to a paid plan.",
    ],
    [
      "Complaints",
      "Tell us the affected page and what you would like reviewed. We will consider evidence, provide a reason and offer a human appeal. Nothing here limits your mandatory consumer rights.",
    ],
  ],
  "/privacy.html": [
    "Privacy notice",
    [
      "What is processed",
      "PIIK is founder-operated. For privacy enquiries contact info@piikkenya.com. The following account services apply only in activated markets. Account details, email control, consent records, posts, photos, saved searches, messages, offers and agency records support the services you choose. Technical connection data is used for delivery, security and abuse prevention. Do not send identity documents or private financial records.",
    ],
    [
      "Purpose and basis",
      "Proposed bases include performing the requested service for accounts and communications, legitimate interests for safety where balanced, compliance with applicable law and separate revocable consent for optional marketing. Change your choice in Account. No marketing is sent automatically.",
    ],
    [
      "Who sees it",
      "Guest requests are private to the PIIK team. Listing enquiries go to the advertiser or their team. Guest enquiries and requests expire after 30 days and are removed during cleanup. Approved listing and profile details including chosen business contacts are public. Other conversation participants and authorised agency members see relevant messages. Agency notes are private to that workspace. Staff review flagged content and submitted evidence. We do not sell contact lists.",
    ],
    [
      "Hosting and transfers",
      "Public pages use Cloudflare-backed hosting. The marketplace database and authentication service are hosted by Supabase in Ireland. PIIK Assistant processes questions in this browser. External links open independent sites under their own policies. Downloaded drafts stay on your device.",
    ],
    [
      "Retention",
      "Sessions expire after 12 hours and mailbox codes after 20 minutes. Manual lead entries expire after 90 days. Listings normally leave search after 30 days unless renewed. Delete your own records in the dashboard. Moderation cases may be retained separately for disputes. Final complaint, security log and backup periods require approval before activation.",
    ],
    [
      "Your choices",
      "Use Account for export, correction or deletion. Contact us to object, restrict processing, withdraw permission, request a copy or challenge a decision. You may complain to your local data protection authority.",
    ],
  ],
  "/cookies": [
    "Cookies and preferences",
    [
      "Essential",
      "A first-party session cookie keeps you signed in for up to 12 hours. The browser remembers your privacy choice on this device. A security challenge may be required on account forms when enabled.",
    ],
    [
      "Optional",
      "Allow preferences to remember your search language and the unit for your investment worksheet. Optional on-device caption assistance stores a daily usage count. Declining clears these preferences and the count. Calculations still work. We use no advertising cookies or behavioural analytics.",
    ],
  ],
  "/listing-rules": [
    "Listing rules",
    [
      "Represent accurately",
      "Only advertise property you own or have current authority to market. Show actual availability, transaction type, price, currency, billing period and known fees. A blank cost is unknown. Update withdrawals, sales and lets promptly.",
    ],
    [
      "Photos and claims",
      "Use current authorised photos of the actual property. Remove personal documents, faces and identifying details. Do not use misleading renders, stock images, copied listings, invented amenities, unsubstantiated planning permissions or false registration claims.",
    ],
    [
      "Fair and safe treatment",
      "No discriminatory exclusions, impersonation, advance-payment demands, duplicate adverts or links designed to collect credentials. Reports may trigger review or removal.",
    ],
  ],
  "/information": [
    "Property and financial information",
    [
      "Decisions",
      "A dated register entry, email confirmation or evidence check covers only its stated scope. None guarantees title, professional competence, current standing, suitability or transaction safety. Use current official records and independent qualified advisers.",
    ],
    [
      "Estimates",
      "Tools use your inputs and assumptions. Verify taxes, permits, survey results, exchange rates and lending terms independently. Results do not guarantee returns, credit approval or a future price. External advertisers remain responsible for their offers.",
    ],
  ],
  "/copyright": [
    "Copyright and content",
    [
      "Your rights",
      "Keep ownership of material you supply. Grant PIIK the limited non-exclusive rights needed to host, resize, display and share your approved content while you use the service. Copies already shared by others may persist. Only upload work you may license.",
    ],
    [
      "Reporting infringement",
      "Send the original work, affected URL, basis of your rights and preferred reply method. We can restrict publication while reviewing a complaint and consider a counterstatement. Do not email identity documents.",
    ],
    [
      "Editorial artwork",
      "The architectural scenes decorating the site are original conceptual illustrations. They depict no listing or named development. Advertisers are responsible for their property photographs.",
    ],
  ],
  "/standards": [
    "Community standards",
    [
      "Be constructive",
      "Ask specific local questions. Protect private identities, exact addresses and contact details. No harassment, defamation, doxxing, spam, unlawful offers, discriminatory language, financial solicitations or unsupported allegations.",
    ],
    [
      "Reports and appeals",
      "Use Report on the page or contact us with its URL. Moderators may withhold, remove or restore contributions and suspend accounts. Ask for a human review with the decision reference. Blocking an author hides their public posts for your signed-in account.",
    ],
    [
      "Trust",
      "A reviewer can record the issuer, date and scope of evidence. A contact check indicates control of a mailbox only. Review or inclusion is never an endorsement.",
    ],
  ],
};
const tools = {
  "Investment & cash flow": [
    "Purchase price",
    "Monthly rent",
    "Annual running costs",
    "Annual debt service",
    "Cash invested",
    "Sale proceeds after debt",
    "Holding years",
    "Floor area in m²",
    "Annual rent to pay instead",
    "Annual ownership costs excluding purchase",
    "Sale value after costs before debt",
  ],
  "Off-plan schedule": [
    "Agreed price",
    "Deposit",
    "Final payment",
    "Equal instalments",
  ],
  "Renovation & materials": [
    "Floor area in m²",
    "Material units per m²",
    "Waste %",
    "Cost per unit",
    "Labour",
    "Contingency %",
  ],
  "Currency conversion": ["Amount", "Your exchange rate"],
};
async function studio(r, s) {
  let p = {},
    prefs = {},
    photo = "",
    qr = "",
    target = "",
    portfolio = [];
  if (r.user) {
    await data(r.user, async (q) => {
      prefs = (await q`select * from preferences`)[0] || {};
      portfolio =
        await q`select id,slug,title,kind from posts p where controls(owner,org) and live(p) and kind in ('listing','profile') limit 30`;
      if (!r.query.id) return;
      p = await owned(q, r.query.id);
      need(["listing", "profile"].includes(p.kind));
      const [pic] =
        await q`select id from photos where post=${p.id} order by position limit 1`;
      if (pic) photo = "/image/" + pic.id;
      if (portfolio.some((x) => x.id === p.id)) target = origin + url(p);
    });
  }
  if (target)
    qr = await QRCode.toDataURL(target, {
      width: 300,
      errorCorrectionLevel: "M",
    });
  const inputs = [
    select(
      "format",
      "Format",
      {
        square: "Square · 1080 × 1080",
        story: "Status · 1080 × 1920",
        card: "Business card · 1080 × 640",
      },
      p.kind === "profile" ? "card" : "square",
    ),
    select("style", "Layout", ["Classic", "Frame"]),
    field(
      "photo",
      "Property photo",
      "",
      "file",
      false,
      'accept="image/png,image/jpeg,image/webp"',
    ),
    field(
      "logo",
      "Your logo",
      "",
      "file",
      false,
      'accept="image/png,image/jpeg,image/webp"',
    ),
    field("brand", "Business name", prefs.brand),
    field("colour", "Brand colour", prefs.colour || "#103f33", "color"),
    field("title", "Headline", p.title),
    field("place", "Location", p.city),
    field(
      "price",
      "Price and period",
      p.price ? price(p.price, p.currency) + " · " + p.period : "",
    ),
    field("contact", "Business contact", p.details?.contact || prefs.contact),
    select(
      "status",
      "Announcement",
      ["", "For rent", "For sale", "Sold", "Let"],
      p.status === "sold" ? "Sold" : p.status === "let" ? "Let" : "",
    ),
    field("details", "Key features", p.details?.amenities || ""),
  ];
  s.send(
    layout(r, "Marketing Studio", [
      r.user && workspace(r),
      heading(
        "Marketing Studio",
        "Make a poster on this device. Files you choose here stay in your browser.",
      ),
      portfolio.length > 0 &&
        row(
          "Use a published page",
          ...portfolio.map((x) => link("/studio?id=" + x.id, x.title)),
          btn("/catalogue", "Print catalogue", "light"),
        ),
      p.id &&
        !target &&
        h`<p class="notice">Private content. No public link or QR code. Review before downloading or sharing.</p>`,
      h`<div class="grid two studio"><div class="panel stack noprint"><div class="fields" id="studio">${inputs}</div>
 <details id="caption-assistant"><summary>Caption assistant</summary><div class="stack">
 ${select("captionLang","Caption labels",{en:"English",sw:"Kiswahili",so:"Soomaali",am:"አማርኛ"})}
 <p>Translates labels and announcement only. Your text stays as entered. Optional on-device AI arranges the sections using field lengths and format only. No download or upload.</p>
 ${check("captionAI","Use installed browser AI if available","yes",false)}
 <button type="button" id="draft-caption" class="light">Suggest caption</button>
 <output id="suggestion"></output><button type="button" id="apply-caption" hidden>Use this caption</button>
 </div></details>${memo("caption", "Editable caption", "", 1600, false)}
 <div class="row">${["Download PNG", "PDF brochure", "Copy caption", "Share", "WhatsApp"].map((l, i) => h`<button class="${i ? "light" : ""}" data-export="${i}">${l}</button>`)}</div><p role="status" id="status"></p></div>
 <div><canvas id="poster" width="1080" height="1080" data-url="${target}" data-photo="${photo}" data-qr="${qr}" aria-label="Your poster"></canvas></div></div>
 <script src="/ui/studio.js" defer></script>`,
    ]),
  );
}
export function extras(app) {
  app.get("/pdf.js", (r, s) =>
    s.sendFile(resolve("node_modules/pdf-lib/dist/pdf-lib.min.js")),
  );
  app.get("/studio", studio);
  app.get("/catalogue", async (r, s) => {
    const u = access(r);
    const posts = await data(
      u,
      (q) =>
        q`select *,(select id from photos where post=p.id order by position limit 1) photo from posts p where controls(owner,org) and live(p) and kind='listing' limit 50`,
    );
    s.send(
      layout(r, "Property catalogue", [
        heading("Property catalogue"),
        h`<button data-print>Print or save PDF</button>`,
        grid(
          posts.map((p) =>
            panel(link(url(p), p.title), [
              p.photo && h`<img src="/image/${p.photo}" alt="">`,
              p.city,
              price(p.price, p.currency) + " · " + p.period,
              origin + url(p),
            ]),
          ),
        ),
      ]),
    );
  });
  app.get("/policies", (r, s) =>
    s.send(
      layout(r, "Terms & policies", [
        heading("Terms & policies"),
        grid(
          Object.entries(policiesMap).map(([path, [name]]) =>
            panel(link(path, name), link(path, "Read →")),
          ),
        ),
      ]),
    ),
  );
  for (const [path, [title, ...sections]] of Object.entries(policiesMap))
    app.get(path, (r, s) =>
      s.send(
        layout(
          r,
          title,
          h`<article class="reading">${link("/policies", "All policies")}<h1>${title}</h1><p>Draft version ${policies} · Effective for isolated testing only. The public operator and effective date are awaiting confirmation.</p>${sections.map(([name, text]) => h`<h2>${name}</h2><p>${text}</p>`)}
 ${path === "/cookies" && h`<div class="row"><button data-choice="on">Allow preferences</button><button class="light" data-choice="off">Decline</button><p data-cookies role="status"></p></div>`}
 <p>${path === "/copyright" && link("/ui/licences.txt", "Font, icon and PDF library licences")}</p><p>Contact PIIK at ${link("mailto:info@piikkenya.com", "info@piikkenya.com")}. ${link("/report", "Report a concern or appeal")}.</p></article>`,
        ),
      ),
    );
  app.get("/about.html", (r, s) =>
    s.send(
      layout(r, "About PIIK", [
        heading("About PIIK"),
        panel("Property across East Africa and the Horn", [
          h`<p>PIIK is a founder-operated online platform. Contact info@piikkenya.com. PIIK connects people looking for homes, land and working spaces with the people who advertise and manage them. Our calculators, checklists and Kenya guides are open to everyone. We do not handle deposits or negotiate transactions.</p>`,
          row(
            link("/markets", "Markets"),
            link("/help", "Help centre"),
            link("mailto:info@piikkenya.com", "Contact PIIK"),
          ),
        ]),
      ]),
    ),
  );
  app.get("/help", (r, s) =>
    s.send(
      layout(r, "Help centre", [
        heading("How can we help?"),
        grid([
          panel("Find a property", [
            "Choose a market, filter by price and check the currency and period. Save published links for comparison.",
            link("/properties", "Search properties"),
          ]),
          panel("List or request", [
            "Save a draft, confirm your mailbox, add authorised photos and submit for review. Keep availability current.",
            r.active.length
              ? link("/dashboard", "My dashboard")
              : link("/studio", "Create a local poster"),
          ]),
          panel("Protect yourself", [
            "View the site, confirm rights to advertise and consult independent professionals. Never send a code or pay for a PIIK reservation.",
            link("/report", "Report a concern"),
          ]),
          panel("Account access", [
            "Confirm your mailbox while signed in to enable password recovery. Recovery cannot be sent to an unconfirmed address.",
            link("/recover", "Recover access"),
          ]),
          panel("Contact", [
            "For help or complaints, include the public page link and omit identity documents.",
            link("mailto:info@piikkenya.com", "info@piikkenya.com"),
          ]),
        ]),
      ]),
    ),
  );
  app.get("/markets", (r, s) =>
    s.send(
      layout(r, "Markets", [
        heading("Explore the markets"),
        grid(
          Object.entries(markets).map(([m, name]) =>
            panel(name, [
              curr[m] + " · USD",
              places[m].join(" · "),
              link(route("/properties", m), "Explore properties"),
              link(route("/investment", m), "Compare investments"),
              m === "KE"
                ? link("/verify.html", "Official guidance")
                : m === "ET"
                  ? "Keep quoted birr and dollar amounts separate. Confirm tenure, lease terms and permitted use with a local adviser."
                  : "Confirm billing currency, land records and local planning authority independently before committing.",
            ]),
          ),
        ),
      ]),
    ),
  );
  app.get("/investment", (r, s) =>
    s.send(
      layout(r, "Investment and project tools", [
        heading(
          "Investment & project tools",
          "Enter your own assumptions. Results exclude any costs you leave out.",
        ),
        row(
          select(
            "unit",
            "Currency",
            [curr[market(r)], "USD", "KES", "ETB", "SOS"].filter(
              (v, i, a) => a.indexOf(v) === i,
            ),
          ),
          h`<button data-print>Print or save PDF</button>`,
        ),
        ...Object.entries(tools).map(([title, labels], i) =>
          panel(title, [
            h`<form data-tool="${i}" class="fields">${labels.map((l, j) => field("n" + j, l, "", "number", true, 'max="999999999999"'))}${i === 3 && [select("target", "To currency", ["USD", "KES", "ETB", "SOS"]), field("asof", "Rate date", "", "date", true)]}${button("Calculate")}<button type="reset" class="light">Reset</button></form><output class="preserve" aria-live="polite"></output>`,
          ]),
        ),
        link("/tools.html", "More tools →"),
        h`<script src="/ui/invest.js" defer></script>`,
      ]),
    ),
  );
}
