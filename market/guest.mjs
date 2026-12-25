import { prepare } from "./assist.mjs";
import {
  action,
  audit,
  policies,
  markets,
  curr,
  amount,
  one,
  categories,
  gate,
  hash,
  need,
  local,
  env,
  str,
  uuid,
  email,
} from "./core.mjs";
import {
  h,
  layout,
  market,
  select,
  btn,
  route,
  panel,
  form,
  field,
  memo,
  hidden,
  check,
  link,
  heading,
} from "./ui.mjs";
import { verifyBot } from "./services.mjs";
export function guestForm(id, m, request = false) {
  const target = id ? "advertiser or their team" : "PIIK team";
  return panel(
    request
      ? "Request a property without an account"
      : "Enquire without an account",
    form(
      "/guest",
      [
        id
          ? hidden("id", id)
          : [
              hidden("market", m),
              hidden("purpose", request ? "Property request" : "Enquiry"),
            ],
        request && [
          field("city", "City or area", "", "text", true, 'maxlength="70"'),
          select("category", "Property type", categories),
          select("deal", "Looking to", ["Rent", "Buy"]),
          field(
            "budget",
            "Maximum budget (" + curr[m] + ")",
            "",
            "number",
            true,
          ),
          select("period", "Budget period", [
            "Monthly",
            "Weekly",
            "Yearly",
            "Total",
          ]),
        ],
        field(
          "name",
          "Your name",
          "",
          "text",
          true,
          'maxlength="70" autocomplete="name"',
        ),
        field(
          "contact",
          "Email or phone with country code",
          "",
          "text",
          true,
          'maxlength="240"',
        ),
        memo("body", "Your message · no payment or identity details", "", 600),
        h`<label hidden>Leave blank<input name="website" tabindex="-1" autocomplete="off"></label>`,
        check(
          "consent",
          "I agree to share these details privately with the " +
            target +
            " to reply. Retention is up to 30 days.",
        ),
        !local &&
          h`<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script><div class="cf-turnstile" data-action="guest" data-sitekey="${env.TURNSTILE_KEY}"></div>`,
      ],
      request ? "Send private request" : "Send private enquiry",
    ),
  );
}
export function guestRoutes(app) {
  app.get(["/guest", "/request"], (r, s) => {
    const m = market(r),
      request = r.path === "/request";
    if (!r.active.includes(m))
      return s.send(prepare(r, request ? "request" : "enquiry"));
    s.send(
      layout(r, request ? "Request a property" : "Guest enquiry", [
        heading(request ? "Request a property" : "Contact PIIK", markets[m]),
        guestForm(null, m, request),
        link("/privacy.html", "Privacy notice"),
      ]),
    );
  });
  app.post(
    "/resolve-request",
    action(
      async (q, b, u) => {
        const id = uuid(b.id);
        need(
          (await q`delete from private_requests where id=${id}`).count,
          "Request unavailable.",
          404,
        );
        await audit(q, u, "Guest request removed", id);
        return "/admin";
      },
      { verified: true, staff: true },
    ),
  );
  app.post("/guest", async (r, s) => {
    need(r.active.length, "Guest enquiries unavailable.", 403);
    const b = r.body,
      id = b.id ? uuid(b.id) : null,
      name = str(b.name, 70, 2),
      note = str(b.body, 600, 5);
    const m = id ? null : one(b.market, r.active);
    const purpose = id
      ? "Enquiry"
      : one(b.purpose, ["Property request", "Enquiry"]);
    let message = note;
    if (purpose === "Property request") {
      const deal = one(b.deal, ["Rent", "Buy"]);
      const period =
        deal === "Buy"
          ? "Total"
          : one(b.period, ["Monthly", "Weekly", "Yearly"]);
      const budget = amount(b.budget, true);
      need(Number(budget) > 0, "Enter a positive budget.", 400);
      message = [
        str(b.city, 70, 2),
        one(b.category, categories),
        deal,
        curr[m],
        budget,
        period,
        note,
      ].join(" · ");
    }
    need(
      b.consent === "yes" &&
        !b.website &&
        /^[\p{L}\p{M} .’'-]+$/u.test(name) &&
        /\p{L}.*\p{L}/u.test(name) &&
        !/(https?:|www\.|[\x00-\x08])/i.test(note),
      "Check your name, message and permission.",
      400,
    );
    const raw = str(b.contact, 240, 6);
    const contact = raw.includes("@") ? email(raw) : raw.replace(/[ ()-]/g, "");
    need(
      contact.includes("@")
        ? local ||
            !/@(?:.*\.)?(test|invalid|example|localhost)$|\.(test|invalid|example)$|@example\.(com|org|net)$/i.test(
              contact,
            )
        : /^\+[1-9]\d{7,14}$/.test(contact),
      "Use an email or international phone number.",
      400,
    );
    if (!local) await verifyBot("/guest", b["cf-turnstile-response"]);
    const ok = await gate(async (q) => {
      for (const [key, max, seconds] of [
        ["ip" + r.ip, 8, 900],
        ["contact" + contact, 5, 3600],
        ["post" + (id || m + purpose), id ? 40 : 100, 3600],
        ["once" + uuid(b.once), 1, 86400],
        ["duplicate" + (id || m) + contact + message, 1, 900],
      ]) {
        const [limit] =
          await q`select throttle(${hash("guest:" + key)},${max},${seconds}) ok`;
        if (!limit.ok) return "limit";
      }
      if (!id) {
        await q`select purge_requests()`;
        await q`insert into private_requests(market,purpose,display_name,contact,message,consent_version) values(${m},${purpose},${name},${contact},${message},${policies})`;
        return true;
      }
      return (
        await q`select guest_lead(${id},${name},${contact},${note}) ok`
      )[0].ok;
    });
    need(ok !== "limit", "Already sent or too many attempts. Try later.", 429);
    need(ok, "This advertiser is unavailable.", 404);
    s.redirect(303, "/guest/sent");
  });
  app.get("/guest/sent", (r, s) =>
    s.send(
      layout(r, "Enquiry sent", [
        heading(
          "Enquiry sent",
          "Your enquiry is private. The recipient can reply using your contact details.",
        ),
        link("/properties", "Browse properties"),
      ]),
    ),
  );
}
