import { gate, hash, need, local, env, str, uuid, email } from "./core.mjs";
import {
  h,
  layout,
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
export function guestForm(id) {
  return panel(
    "Enquire without an account",
    form(
      "/guest",
      [
        hidden("id", id),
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
          "Share my details privately with this advertiser or their team to reply. PIIK retains the enquiry for up to 30 days.",
        ),
        !local &&
          h`<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script><div class="cf-turnstile" data-action="guest" data-sitekey="${env.TURNSTILE_KEY}"></div>`,
      ],
      "Send private enquiry",
    ),
  );
}
export function guestRoutes(app) {
  app.post("/guest", async (r, s) => {
    need(r.active.length && !r.user, "Guest enquiries unavailable.", 403);
    const b = r.body,
      id = uuid(b.id),
      name = str(b.name, 70, 2),
      note = str(b.body, 600, 5);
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
        ["post" + id, 40, 3600],
        ["once" + uuid(b.once), 1, 86400],
        ["duplicate" + id + contact + note, 1, 900],
      ]) {
        const [limit] =
          await q`select throttle(${hash("guest:" + key)},${max},${seconds}) ok`;
        if (!limit.ok) return "limit";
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
          "The advertiser can reply using the contact details you supplied.",
        ),
        link("/properties", "Browse properties"),
      ]),
    ),
  );
}
