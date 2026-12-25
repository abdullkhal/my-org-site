import { prepare } from "./assist.mjs";
import {
  one,
  access,
  data,
  gate,
  need,
  curr,
  categories,
  markets,
  roles,
  policies,
  env,
  local,
  financial,
  uuid,
} from "./core.mjs";
import {
  h,
  raw,
  link,
  btn,
  field,
  select,
  form,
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
  card,
} from "./ui.mjs";
import { url, manage, owned } from "./posts.mjs";
import { facts, places } from "./public.mjs";
const password = field(
  "password",
  "Password",
  "",
  "password",
  true,
  'minlength="12" maxlength="72" autocomplete="current-password"',
);
const mail = field("email", "Email", "", "email", true, 'autocomplete="email"');
const code = field(
  "code",
  "Code from email",
  "",
  "text",
  true,
  'autocomplete="one-time-code"',
);
const newPass = field(
  "newPassword",
  "New password · 12 characters minimum",
  "",
  "password",
  true,
  'minlength="12" autocomplete="new-password"',
);
const personal = (u) => [
  field("name", "Display name", u?.name, "text", true),
  select("purpose", "I am a", roles, u?.purpose),
];
const marketing = (u) =>
  check(
    "marketing",
    "I would like occasional PIIK updates by email.",
    "yes",
    false,
    u?.marketing,
  );
const captcha = (action) =>
  !local
    ? h`<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script><div class="cf-turnstile" data-action="${action}" data-sitekey="${env.TURNSTILE_KEY}"></div>`
    : "";
export const orgs = (list, v) =>
  list.length > 0 &&
  select(
    "org",
    "Workspace",
    { "": "Personal", ...Object.fromEntries(list.map((g) => [g.id, g.name])) },
    v,
  );
const hide = (p) => hidden("id", p.id);
const moneyNames = [
  "Deposit in months",
  "Additional advance months",
  "Upfront service charge",
  "Goodwill / key money",
  "Agency fees",
  "Permits",
  "Fit-out",
  "Other upfront costs",
  "Monthly service charge",
  "Monthly utilities",
];
function edit(p, groups, m) {
  const k = p.kind,
    d = p.details || {},
    listing = k === "listing",
    profile = k === "profile",
    request = k === "request",
    commercial = listing || request;
  const number = (name, label) => field(name, label, d[name], "number");
  return form(
    "/post",
    [
      hidden("kind", k),
      hidden("market", m),
      p.id && [hide(p), hidden("revision", p.revision)],
      !p.id && (listing || profile) && orgs(groups),
      field(
        "title",
        profile
          ? "Business or professional name"
          : k === "question"
            ? "Question"
            : "Title",
        p.title,
        "text",
        true,
        'maxlength="90"',
      ),
      field("city", "City or town", p.city, "text", true, 'list="city"'),
      h`<datalist id="city">${places[m].map((c) => h`<option>${c}</option>`)}</datalist>`,
      commercial
        ? [
            select("category", "Type", categories, p.category),
            select("deal", "Transaction", ["Sale", "Rent"], p.deal),
            field(
              "price",
              request ? "Maximum budget" : "Price",
              p.price,
              "number",
              true,
            ),
            select("currency", "Currency", [curr[m], "USD"], p.currency),
            select(
              "period",
              "Rental period",
              ["Monthly", "Weekly", "Yearly"],
              p.period,
            ),
            number("size", "Area"),
            select("unit", "Unit", ["m²", "ft²", "ha", "acres"], d.unit),
            field("area", "Neighbourhood", d.area),
            field("region", "County or region", d.region),
            field("amenities", "Features and amenities", d.amenities),
            field(
              "timeframe",
              request ? "Needed by" : "Available from",
              d.timeframe,
            ),
            field(
              "preference",
              "Contact preference",
              d.preference || "PIIK inbox",
            ),
            listing && [
              select(
                "relationship",
                "Relationship",
                ["Owner", "Landlord", "Authorised agent", "Developer"],
                d.relationship,
              ),
            ],
            h`<div class="fields full" data-types="House Apartment Development">${number("beds", "Bedrooms")}${number("baths", "Bathrooms")}</div>
 <div class="fields full" data-types="Land Commercial Development">${field("use", "Proposed or declared use", d.use)}${field("access", "Floor and access", d.access)}</div>
 <div class="fields full" data-types="Commercial"><p class="full">Leave unknown costs blank. Enter 0 only when confirmed.</p>${financial.map((x, i) => number(x, moneyNames[i]))}</div>`,
          ]
        : field(
            "category",
            profile ? "Profession" : "Topic",
            p.category,
            "text",
            true,
          ),
      profile && [
        field(
          "slug",
          "Web address · piik / pro /",
          p.slug,
          "text",
          true,
          'pattern="[a-z0-9]+(\-[a-z0-9]+)*"',
        ),
        field("specialism", "Specialisms and services", d.specialism),
        field("area", "Areas served", d.area),
        field("contact", "Public business phone or email", d.contact),
      ],
      memo(
        "description",
        profile
          ? "Biography and portfolio"
          : "Details · omit private addresses, contacts and payment instructions",
        p.description,
      ),
      listing &&
        check(
          "rights",
          "I have authority to advertise this property and the details are accurate.",
        ),
      p.id &&
        h`<p>Saving removes this version from public view until approved again.</p>`,
    ],
    "Save draft",
    "fields panel",
  );
}
export function formRoutes(app) {
  app.get(["/join", "/signin", "/recover", "/reset"], (r, s) => {
    const m = market(r),
      join = r.path === "/join";
    const [title, fields, submit, extra] = {
      "/join": [
        "Create your account",
        [
          ...personal(),
          mail,
          field(
            "password",
            "Password · 12 characters minimum",
            "",
            "password",
            true,
            'minlength="12" autocomplete="new-password"',
          ),
          select(
            "market",
            "Market",
            Object.fromEntries(r.active.map((k) => [k, markets[k]])),
            m,
          ),
          check(
            "terms",
            h`I agree to the ${link("/terms.html", "Terms of use")}.`,
            policies,
          ),
          check(
            "privacy",
            h`I have read the ${link("/privacy.html", "Privacy notice")}.`,
            policies,
          ),
          marketing(),
          captcha("join"),
        ],
        "Create account",
        link("/signin", "Already a member? Sign in"),
      ],
      "/signin": [
        "Sign in",
        [
          mail,
          password,
          field("otp", "Authenticator code · administrators only"),
          captcha("signin"),
        ],
        "Sign in",
        row(
          link("/join?market=" + m, "Create free account"),
          link("/recover", "Forgot password?"),
        ),
      ],
      "/recover": [
        "Recover your account",
        [
          h`<p>Recovery is available for confirmed email addresses.</p>`,
          mail,
          captcha("recover"),
        ],
        "Request code",
        link("/signin", "Sign in"),
      ],
      "/reset": [
        "Choose a new password",
        [
          h`<p>If the account is eligible, use the code sent to the confirmed email address.</p>`,
          code,
          newPass,
        ],
        "Reset password",
        "",
      ],
    }[r.path];
    s.send(
      layout(
        r,
        title,
        h`<section class="narrow panel stack"><h1>${title}</h1>${r.active.length ? [local && h`<p class="notice">Private test environment. Use fictitious details and an address ending in .test only.</p>`, form(r.path, fields, submit), extra] : h`<p>Account access is closed while we complete privacy and registration checks. You can still prepare a listing on your device or search for property.</p>${row(btn("/new/listing", "Prepare a listing"), link("/assistant", "PIIK Assistant"))}`}</section>`,
      ),
    );
  });
  app.get("/account", async (r, s) => {
    const u = access(r);
    const { reports, blocks, p } = await data(u, async (q) => ({
      reports:
        await q`select * from reports where owner=me() order by created desc limit 50`,
      blocks: await q`select * from blocks`,
      p: (await q`select * from preferences`)[0] || {},
    }));
    s.send(
      layout(r, "Account", [
        workspace(r),
        heading("Account", u.email),
        grid(
          [
            panel(
              "Email control",
              u.contact_at
                ? "Confirmed on " + date(u.contact_at)
                : [
                    h`<p>Confirm your inbox to publish, send messages, join a team and recover your account.</p>`,
                    small("/challenge", {}, "Send confirmation code"),
                    r.query.sent &&
                      h`<p>Use the code from your inbox within 20 minutes.</p>`,
                    form("/confirm", code, "Confirm email"),
                  ],
            ),
            panel(
              "Personal details",
              form("/account", [...personal(u), marketing(u)], "Save changes"),
            ),
            panel(
              "Studio & messaging",
              form(
                "/preferences",
                [
                  field("brand", "Brand", p.brand),
                  field("contact", "Business contact", p.contact),
                  field(
                    "colour",
                    "Brand colour",
                    p.colour || "#144533",
                    "color",
                  ),
                  memo(
                    "template",
                    "My response template",
                    p.template,
                    500,
                    false,
                  ),
                ],
                "Save preferences",
              ),
            ),
            panel("Security", [
              form("/password", [password, newPass], "Change password"),
              small("/logout", { all: "yes" }, "Sign out everywhere"),
            ]),
            panel("Privacy", [
              link("/export", "Download my data"),
              link("/report", "Privacy request or appeal"),
              h`<details><summary>Delete account</summary><p>Removes your posts, photos, messages and CRM records. This cannot be undone.</p>${form("/delete-account", [password, button("Permanently delete", "danger")])}</details>`,
            ]),
            panel("Reports & blocks", [
              ...reports.map(
                (x) => h`<p>${x.kind} · ${x.state} · ${x.reason}</p>`,
              ),
              ...blocks.map((x) =>
                small(
                  "/block",
                  { remove: x.target },
                  "Unblock " + x.target.slice(0, 8),
                ),
              ),
              !reports.length && !blocks.length && "Nothing recorded.",
            ]),
          ],
          "two",
        ),
      ]),
    );
  });
  app.get("/dashboard", async (r, s) => {
    const u = access(r);
    const { posts, alerts, counts } = await data(u, async (q) => ({
      posts:
        await q`select p.*,(select count(*) from leads l where (l.post=p.id or l.offer=p.id) and customer is not null) interest from posts p where controls(owner,org) order by updated desc limit 100`,
      alerts:
        await q`select * from work where due<now()+interval '7 days' and not done order by due limit 10`,
      counts: (
        await q`select count(*) filter(where case when customer=me() then last_sender!=me() and (customer_seen is null or customer_seen<updated) else last_sender=customer and (agent_seen is null or agent_seen<updated) end) unread,count(*) filter(where customer is not null) conversations,count(*) filter(where stage='New' and controls(owner,org)) fresh from leads`
      )[0],
    }));
    s.send(
      layout(r, "Dashboard", [
        workspace(r),
        heading("Welcome, " + u.name, markets[u.market] + " · " + u.purpose),
        !u.contact_at &&
          h`<div class="notice">Drafts are ready to use. ${link("/account", "Confirm your email")} to publish and unlock account recovery.</div>`,
        row(
          btn("/new/listing", "List property free"),
          btn("/new/profile", "Create professional profile", "light"),
          btn("/new/request", "Post request", "light"),
          r.community.includes(u.market) &&
            btn("/new/question", "Start discussion", "light"),
        ),
        row(
          link(
            "/inbox",
            counts.conversations +
              " conversations · " +
              counts.unread +
              " unread",
          ),
          link("/crm", counts.fresh + " new leads"),
          ...alerts.map((a) =>
            link("/inbox/" + a.lead, a.kind + " due " + date(a.due)),
          ),
        ),
        h`<h2>My portfolio</h2>`,
        posts.length
          ? grid(
              posts.map((p) =>
                panel(p.title, [
                  h`<small>${p.kind} · ${p.status} · ${p.interest} conversations ${p.expires && p.status === "published" && "· expires " + date(p.expires)} ${p.status === "published" && p.expires - Date.now() < 604800000 && "· renewal due"}</small>`,
                  row(
                    link(manage(p), "Manage"),
                    p.status === "published" &&
                      link(url(p), "View public page"),
                  ),
                ]),
              ),
            )
          : panel(
              "Start with a draft",
              "Add a property or describe the space you need. You can review your details before sharing.",
            ),
      ]),
    );
  });
  app.get(["/new/:kind", "/edit/:id"], async (r, s) => {
    if (!r.user && !r.params.id && r.params.kind === "listing")
      return s.send(prepare(r, "listing"));
    const u = access(r);
    const [p, groups] = await data(u, async (q) => [
      r.params.id
        ? await owned(q, r.params.id)
        : {
            kind: one(r.params.kind, [
              "profile",
              "listing",
              "request",
              "question",
            ]),
          },
      await q`select * from organisations`,
    ]);
    const m = p.market || market(r);
    access(r, false, m);
    if (p.kind === "question") need(r.community.includes(m));
    const title = (p.id ? "Edit " : "New ") + p.kind;
    s.send(
      layout(r, title, [
        workspace(r),
        heading(title, markets[m]),
        edit(p, groups, m),
      ]),
    );
  });
  app.get("/manage/:id", async (r, s) => {
    const u = access(r);
    const { p, photos, checks } = await data(u, async (q) => {
      const p = await owned(q, r.params.id);
      return {
        p,
        photos:
          await q`select id from photos where post=${p.id} order by position`,
        checks:
          await q`select * from checks where post=${p.id} and revision=${p.revision}`,
      };
    });
    const status = (state, t) =>
      small(
        "/status",
        { id: p.id, state },
        t,
        state === "submit" ? "" : "light",
      );
    const live = p.status === "published",
      draft = p.status === "draft",
      listing = p.kind === "listing",
      media = listing || p.kind === "profile";
    s.send(
      layout(r, "Manage " + p.kind, [
        workspace(r),
        heading(p.title, "Private preview · " + p.status),
        row(
          draft && status("submit", "Submit for review"),
          !["removed", "archived"].includes(p.status) &&
            p.kind !== "comment" &&
            btn("/edit/" + p.id, "Edit", "light"),
          live && link(url(p), "Public page"),
          p.kind !== "comment" && live && status("paused", "Pause"),
          live &&
            listing &&
            status(
              p.deal === "Sale" ? "sold" : "let",
              p.deal === "Sale" ? "Mark sold" : "Mark let",
            ),
          p.kind !== "comment" &&
            ["paused", "published", "expired"].includes(p.status) &&
            status("renew", "Confirm availability & renew"),
          media && btn("/studio?id=" + p.id, "Marketing Studio", "light"),
          p.kind !== "comment" &&
            p.status !== "removed" &&
            status("archived", "Archive"),
          status("delete", "Delete"),
          link("/report?id=" + p.id, "Appeal or report"),
        ),
        h`<div class="columns"><div class="stack">${facts(
          p,
          photos.map((x) => x.id),
        )}</div><aside class="stack">
 ${draft && media && panel(listing ? "Property photos" : "Logo and portfolio", [h`<p>Up to five actual images. JPEG, PNG or WebP, 5 MB each.</p>`, form("/photo", [hide(p), field("image", "Choose a picture", "", "file", true, 'accept="image/jpeg,image/png,image/webp"'), check("rights", "I can publish this image and it accurately represents this " + p.kind + ".")], "Upload", "stack", true), ...photos.map((f, i) => row("Picture " + (i + 1), small("/order", { id: p.id, photo: f.id }, "Move first"), small("/order", { id: p.id, photo: f.id, remove: "yes" }, "Remove")))])}
 ${media && panel("Request a check", [h`<p>Send public register references only. Never include identity documents.</p>`, ...checks.map((c) => h`<p>${c.scope} · ${c.decision} ${c.reason}</p>`), form("/check", [hide(p), select("scope", "Scope", ["Professional registration", "Business registration", "Authority to advertise", "Listing evidence", "Profile review"]), field("issuer", "Issuer"), field("reference", "Public reference")], "Request review")])}</aside></div>`,
      ]),
    );
  });
  app.get("/saved", async (r, s) => {
    const u = access(r);
    const rows = await data(
      u,
      (q) =>
        q`select s.id saved_id,s.search,p.* from saved s left join posts p on p.id=s.post and live(p) order by s.id`,
    );
    s.send(
      layout(r, "Saved", [
        workspace(r),
        heading("Saved properties & searches"),
        rows.length
          ? grid(
              rows.map(
                (x) =>
                  h`<div class="stack">${x.search ? link(x.search, "Search · " + decodeURIComponent(x.search).slice(0, 100)) : x.id ? card(x) : "No longer available"}${small("/save", { remove: x.saved_id }, "Remove")}</div>`,
              ),
            )
          : link("/properties", "Find a property"),
        btn(
          "/compare?ids=" +
            rows
              .filter((x) => ["listing", "external"].includes(x.kind))
              .map((x) => x.id)
              .slice(0, 4)
              .join(","),
          "Compare up to four saved properties",
        ),
      ]),
    );
  });
  app.get("/report", (r, s) => {
    s.send(
      layout(
        r,
        "Reporting",
        h`<div class="narrow stack"><h1>Safety & reporting</h1><p>Stop any payment if you suspect fraud. Report immediate danger to local emergency services. Send the page link and a short explanation to ${link("mailto:info@piikkenya.com", "info@piikkenya.com")}. Leave out personal documents.</p>${r.user && form("/report", [hidden("id", r.query.id || ""), select("kind", "Reason", ["Scam", "Privacy", "Rights", "Correction", "Abuse", "Appeal", "Data request", "Other"]), memo("detail", "What happened?", null, 800)], "Send report")}</div>`,
      ),
    );
  });
}
