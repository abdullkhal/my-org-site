import { authPolicy } from "./provider-policy.mjs";
import { TOTP, Secret } from "otpauth";
import { randomUUID } from "node:crypto";
import { bucketReady, verifyBot, mailer, hostedSettings } from "./services.mjs";
import {
  edge,
  gate,
  data,
  db,
  env,
  local,
  access,
  token,
  hash,
  need,
  one,
  str,
  email,
  roles,
  cookie,
  policies,
  audit,
  back,
  origin,
} from "./core.mjs";
const options = { httpOnly: true, sameSite: "lax", secure: !local, path: "/" };
const password = (p) => {
  need(
    typeof p === "string" && p.length >= 12 && Buffer.byteLength(p) <= 72,
    "Use a password of 12 to 72 bytes.",
    400,
  );
  return p;
};
async function provider(path, body, method = "POST") {
  const result = await fetch(env.AUTH_URL + path, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: {
      apikey: env.AUTH_KEY,
      Authorization: "Bearer " + env.AUTH_KEY,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
  });
  if (result.status === 429) need(false, "Too many attempts. Try later.", 429);
  if (!result.ok) return null;
  return result.json();
}
const authenticate = (id, p) =>
  provider("/token?grant_type=password", {
    email: id + "@login.invalid",
    password: password(p),
  });
async function issue(q, user, s, staff = false) {
  const t = token();
  await q`insert into sessions values(${hash(t)},${user.id},${staff},now()+interval '12 hours')`;
  s.cookie(cookie, t, { ...options, maxAge: 43200000 });
}
export const enabled = !!(
  db &&
  env.AUTH_URL &&
  env.AUTH_KEY &&
  (local ||
    ((!edge || (origin === "https://piikkenya.com" && env.SMTP_PORT === "465")) &&
      env.LEGAL_RELEASE === policies &&
      env.MAIL_TESTED === "yes" &&
      env.BOT_TESTED === "yes" &&
      hostedSettings()))
);
let maintenanceAt = 0,
  authCheckUntil = 0,
  providerReady = false,
  checking;
async function authReady() {
  if (Date.now() < authCheckUntil) return providerReady;
  if (!checking)
    checking = Promise.all([
      provider("/settings", undefined, "GET"),
      bucketReady(),
    ])
      .then(([settings, bucket]) => {
        const { directSignupClosed, emailOnly } = authPolicy(settings);
        providerReady = directSignupClosed && emailOnly && bucket;
        authCheckUntil = Date.now() + 60000;
        return providerReady;
      })
      .finally(() => {
        checking = null;
      });
  return checking;
}
export async function session(r, s, next) {
  r.active = [];
  r.community = [];
  if (enabled) {
    const raw = (r.headers.cookie || "")
      .split(/; */)
      .find((c) => c.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
    r.sid = hash(raw || "");
    try {
      if (!local)
        need(
          await authReady(),
          "Check authentication and storage settings.",
          503,
        );
      await gate(async (q) => {
        const markets = await q`select * from markets where active`;
        r.active = markets.map((m) => m.code);
        r.community = markets.filter((m) => m.community).map((m) => m.code);
        if (raw)
          [r.user] =
            await q`select a.id,a.name,a.email,a.market,a.purpose,a.contact_at,a.marketing,(a.mfa is not null and s.mfa) staff from accounts a join sessions s on s.owner=a.id join markets m on m.code=a.market where m.active and s.hash=${r.sid} and s.expires>now() and not a.suspended and (a.mfa is null or s.mfa)`;
      });
      if (Date.now() > maintenanceAt && r.user) {
        maintenanceAt = Date.now() + 900000;
        gate((q) => q`select maintain() status`)
          .then(([job]) => {
            if (job.status < 0) maintenanceAt = Date.now() + 60000;
          })
          .catch(() => {
            maintenanceAt = Date.now() + 60000;
            console.error("Maintenance unavailable");
          });
      }
    } catch {
      r.active = [];
      r.community = [];
      r.user = null;
      r.offline = true;
    }
  }
  next();
}
async function challenge(q, user, kind, sid) {
  const code = token();
  await q`insert into challenges values(${user.id},${kind},${hash(code)},now()+interval '20 minutes',${sid}) on conflict(owner,kind) do update set hash=excluded.hash,expires=excluded.expires,session=excluded.session`;
  const transport = mailer();
  await transport.sendMail({
    from: local ? "piik@example.test" : email(env.SMTP_FROM || env.SMTP_USER),
    to: user.email,
    subject: "PIIK " + kind + " code",
    text:
      "Enter this code only on " +
      origin +
      " for " +
      kind +
      ". Ignore unexpected requests.\n\n" +
      code +
      "\n\nExpires in 20 minutes.",
  });
}
async function reauth(q, u, b) {
  const [a] = await q`select * from accounts where id=${u.id} for update`;
  need(
    a && (await authenticate(a.alias, b.password)),
    "Check your credentials.",
    401,
  );
  return a;
}
function mfa(a, b) {
  if (!a.mfa) return 0;
  const otp = new TOTP({ secret: Secret.fromBase32(a.mfa) });
  const delta = otp.validate({ token: String(b.otp || ""), window: 1 });
  const step = Math.floor(Date.now() / 30000) + delta;
  need(
    delta !== null && step > Number(a.last_step),
    "Check your credentials or use the next code.",
    401,
  );
  return step;
}
const optMail = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
export function authRoutes(app, throttle) {
  app.post(
    [
      "/join",
      "/signin",
      "/recover",
      "/reset",
      "/confirm",
      "/challenge",
      "/password",
      "/delete-account",
    ],
    throttle,
    async (r, s, next) => {
      need(r.active.length, "Account access is currently unavailable.", 503);
      if (edge) {
        const [rate] = await gate(
          (q) =>
            q`select throttle(${hash("account-ip:" + r.ip)},15,900) allowed`,
        );
        need(rate.allowed, "Wait 15 minutes before trying again.", 429);
      }
      const target = optMail(r.body?.email) || r.user?.id || r.ip;
      const threshold = ["/recover", "/challenge"].includes(r.path) ? 4 : 10;
      const [result] = await gate(
        (q) =>
          q`select throttle(${hash(r.path + target)},${threshold},900) allowed`,
      );
      need(result.allowed, "Too many attempts. Wait 15 minutes.", 429);
      if (!local && ["/join", "/signin", "/recover"].includes(r.path)) {
        await verifyBot(r.path, r.body["cf-turnstile-response"]);
      }
      next();
    },
  );
  app.post("/join", async (r, s) => {
    const b = r.body,
      market = one(b.market, r.active),
      mail = email(b.email),
      alias = randomUUID();
    need(
      !local || mail.endsWith(".test"),
      "Use a synthetic .test email here.",
      400,
    );
    need(
      b.terms === policies && b.privacy === policies,
      "Read and accept the current policies.",
      400,
    );
    const name = str(b.name, 70),
      purpose = one(b.purpose, roles),
      marketing = b.marketing === "yes";
    const auth = await provider("/admin/users", {
      email: alias + "@login.invalid",
      password: password(b.password),
      email_confirm: true,
      app_metadata: { login_alias: alias },
    });
    need(auth?.id, "Registration could not be completed.", 400);
    try {
      await gate(async (q) => {
        await q`insert into accounts(id,email,name,purpose,market,marketing,alias) values(${auth.id},${mail},${name},${purpose},${market},${marketing},${alias})`;
        await q`insert into consent values(${auth.id},${policies},true,true,${marketing},now())`;
        await issue(q, auth, s);
      });
    } catch (e) {
      await provider("/admin/users/" + auth.id, undefined, "DELETE");
      throw e;
    }
    back(s);
  });
  app.post("/signin", async (r, s) => {
    const b = r.body;
    await gate(async (q) => {
      const [a] =
        await q`select * from accounts where email=${email(b.email)} and not suspended for update`;
      const result = await authenticate(a?.alias || randomUUID(), b.password);
      need(
        a && r.active.includes(a.market) && result?.user?.id === a.id,
        "Check your credentials.",
        401,
      );
      const step = mfa(a, b);
      if (step) await q`update accounts set last_step=${step} where id=${a.id}`;
      await issue(q, a, s, !!step);
    });
    back(s);
  });
  app.post("/logout", async (r, s) => {
    if (r.user)
      await gate((q) =>
        r.body.all
          ? q`delete from sessions where owner=${r.user.id}`
          : q`delete from sessions where hash=${r.sid}`,
      );
    s.clearCookie(cookie, options);
    back(s, "/");
  });
  app.post("/challenge", async (r, s) => {
    const u = access(r);
    await gate((q) => challenge(q, u, "confirmation", r.sid));
    back(s, "/account?sent=1");
  });
  app.post("/confirm", async (r, s) => {
    const u = access(r);
    await gate(async (q) => {
      need(
        (
          await q`delete from challenges where owner=${u.id} and hash=${hash(str(r.body.code))} and session=${r.sid} and kind='confirmation' and expires>now()`
        ).count,
        "Invalid or expired code.",
      );
      await q`update accounts set contact_at=now() where id=${u.id}`;
      await q`delete from sessions where owner=${u.id} and hash!=${r.sid}`;
      await audit(q, u, "mailbox control", u.id);
    });
    back(s, "/account");
  });
  app.post("/recover", async (r, s) => {
    const mail = email(r.body.email);
    await gate(async (q) => {
      const [a] =
        await q`select * from accounts where email=${mail} and contact_at is not null and not suspended`;
      if (a && r.active.includes(a.market))
        await challenge(q, a, "recovery", null);
    });
    back(s, "/reset");
  });
  app.post(["/reset", "/password"], async (r, s) => {
    const b = r.body;
    await gate(async (q) => {
      const a =
        r.path === "/reset"
          ? (
              await q`select a.* from accounts a join challenges c on c.owner=a.id where kind='recovery' and hash=${hash(str(b.code))} and expires>now() and contact_at is not null and not suspended for update`
            )[0]
          : await reauth(q, access(r), b);
      need(a && r.active.includes(a.market), "Invalid or expired code.");
      need(
        await provider(
          "/admin/users/" + a.id,
          { password: password(b.newPassword) },
          "PUT",
        ),
        "Password update unavailable.",
        400,
      );
      await q`delete from challenges where owner=${a.id}`;
      await q`delete from sessions where owner=${a.id}`;
    });
    s.clearCookie(cookie, options);
    back(s, "/signin");
  });
  app.post("/account", async (r, s) => {
    const u = access(r),
      b = r.body,
      marketing = b.marketing === "yes";
    await gate(async (q) => {
      await q`update accounts set name=${str(b.name, 70)},purpose=${one(b.purpose, roles)},marketing=${marketing} where id=${u.id}`;
      await q`insert into consent values(${u.id},${policies},true,true,${marketing},now())`;
    });
    back(s, "/account");
  });
  app.post("/delete-account", async (r, s) => {
    const u = access(r);
    await gate(async (q) => {
      await reauth(q, u, r.body);
      need(
        !(await q`select from organisations where owner=${u.id}`).length,
        "Transfer or close your organisation first.",
        409,
      );
      await q`delete from invites where email=${u.email}`;
      await q`delete from accounts where id=${u.id}`;
      need(
        await provider("/admin/users/" + u.id, undefined, "DELETE"),
        "Deletion unavailable.",
        503,
      );
      await audit(q, null, "Account removed", null);
    });
    s.clearCookie(cookie, options);
    back(s, "/");
  });
  app.get("/export", async (r, s) => {
    const u = access(r);
    const records = await data(u, async (q) => {
      const out = {};
      for (const t of [
        "posts",
        "saved",
        "leads",
        "work",
        "messages",
        "preferences",
        "reports",
        "blocks",
      ]) {
        out[t] = await q`select * from ${q(t)} where owner=${u.id}`;
      }
      out.conversations =
        await q`select id,post,choice,updated from leads where customer=me()`;
      out.photos =
        await q`select post,position,encode(data,'base64') webp from photos where post in(select id from posts where owner=me())`;
      out.checks =
        await q`select post,scope,issuer,decision,expires from checks where post in(select id from posts where owner=me())`;
      return out;
    });
    const consent = await gate(
      (q) => q`select * from consent where owner=${u.id}`,
    );
    s.attachment("piik-export.json").json({ account: u, consent, ...records });
  });
}
