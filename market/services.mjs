import { privateBucket } from "./provider-policy.mjs";
import nodemailer from "nodemailer";
import {
  edge,
  env,
  origin,
  need,
  local,
  email,
  transaction,
  hash,
} from "./core.mjs";

export function hostedSettings(config = env, site = origin) {
  try {
    const u = new URL(site),
      db = new URL(config.DATABASE_URL),
      auth = new URL(config.AUTH_URL);
    const ref = auth.hostname.split(".")[0];
    return (
      u.origin === site &&
      u.protocol === "https:" &&
      /^[a-z0-9]{20}$/.test(ref) &&
      config.AUTH_URL === "https://" + ref + ".supabase.co/auth/v1" &&
      ((edge &&
        config === env &&
        config.DATABASE_URL === Deno.env.get("SUPABASE_DB_URL")) ||
        (["postgres:", "postgresql:"].includes(db.protocol) &&
          !db.search &&
          !db.hash &&
          ((db.hostname === "db." + ref + ".supabase.co" &&
            db.username === "piik_runtime") ||
            (db.hostname.endsWith(".pooler.supabase.com") &&
              db.username === "piik_runtime." + ref)) &&
          !!db.password)) &&
      !!config.AUTH_KEY &&
      /^[a-z0-9.-]+$/i.test(config.SMTP_HOST) &&
      ["465", "587"].includes(config.SMTP_PORT) &&
      !!config.SMTP_USER &&
      !!config.SMTP_PASS &&
      !!email(config.SMTP_FROM || config.SMTP_USER) &&
      !!config.TURNSTILE_KEY &&
      !!config.TURNSTILE_SECRET
    );
  } catch {
    return false;
  }
}
export function mailer(config = env, dev = local) {
  return nodemailer.createTransport(
    dev
      ? { host: "127.0.0.1", port: +config.SMTP_PORT, ignoreTLS: true }
      : {
          host: config.SMTP_HOST,
          port: +config.SMTP_PORT,
          secure: config.SMTP_PORT === "465",
          requireTLS: true,
          tls: { minVersion: "TLSv1.2", rejectUnauthorized: true },
          disableFileAccess: true,
          disableUrlAccess: true,
          connectionTimeout: 5000,
          greetingTimeout: 5000,
          socketTimeout: 10000,
          auth: { user: config.SMTP_USER, pass: config.SMTP_PASS },
        },
  );
}
export async function verifyBot(
  path,
  value,
  request = fetch,
  config = env,
  site = origin,
) {
  const message = "Complete the security check.";
  need(
    ["/join", "/signin", "/recover", "/guest"].includes(path) &&
      typeof value === "string" &&
      value.length > 0 &&
      value.length <= 2048,
    message,
  );
  try {
    const res = await request(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
        body: new URLSearchParams({
          secret: config.TURNSTILE_SECRET,
          response: value,
        }),
      },
    );
    const v = await res.json();
    need(
      res.ok &&
        v.success === true &&
        v.hostname === new URL(site).hostname &&
        v.action === path.slice(1),
      message,
    );
  } catch (e) {
    if (e.safe) throw e;
    need(false, "Security check unavailable. Try again shortly.", 503);
  }
}
export async function bucketReady(request = fetch, config = env) {
  const res = await request(
    new URL("/storage/v1/bucket/piik-photos", config.AUTH_URL),
    {
      headers: {
        apikey: config.AUTH_KEY,
        Authorization: "Bearer " + config.AUTH_KEY,
      },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!res.ok) {
    await res.body?.cancel();
    return false;
  }
  return privateBucket(await res.json());
}
export async function syncPhoto(job, request = fetch, config = env) {
  const root =
    new URL(config.AUTH_URL).origin + "/storage/v1/object/piik-photos";
  const headers = {
    apikey: config.AUTH_KEY,
    Authorization: "Bearer " + config.AUTH_KEY,
  };
  const name = job.id + ".webp";
  const send = (url, method, type, body) =>
    request(url, {
      method,
      signal: AbortSignal.timeout(5000),
      redirect: "error",
      headers: {
        ...headers,
        "Content-Type": type,
        ...(method === "POST" ? { "x-upsert": "true" } : {}),
      },
      body,
    });
  if (!job.remove) {
    need(
      job.data && job.data.length <= 350000 && hash(job.data) === job.digest,
    );
    need(
      await bucketReady(request, config),
      "Private storage unavailable.",
      503,
    );
  }
  const res = job.remove
    ? await send(
        root,
        "DELETE",
        "application/json",
        JSON.stringify({ prefixes: [name] }),
      )
    : await send(root + "/" + name, "POST", "image/webp", job.data);
  await res.body?.cancel();
  need(res.ok, "Storage unavailable.", 503);
}
// Hold one tombstone lock through delivery. Repeating an upsert or delete after a
// dropped connection is safe. Deletions take priority and retry independently.
export async function drain() {
  return transaction("piik_media", null, async (q) => {
    const [job] =
      await q`select m.id,m.remove,p.data,p.digest from media_queue m left join photos p using(id) where due<=now() and attempts<10 order by remove desc,due limit 1 for update of m skip locked`;
    if (!job) return false;
    try {
      await syncPhoto(job);
    } catch {
      await q`update media_queue set attempts=attempts+1,due=now()+make_interval(secs=>least(3600,30*(2^attempts)::int)),updated=now() where id=${job.id}`;
      console.error("Private photo sync deferred");
      return false;
    }
    await q`delete from media_queue where id=${job.id}`;
    return true;
  });
}
export function startMedia() {
  let running = false;
  const poll = async () => {
    if (running) return;
    running = true;
    try {
      for (let i = 0; i < 6 && (await drain()); i++) {}
    } catch {
      console.error("Private photo queue unavailable");
    } finally {
      running = false;
    }
  };
  poll();
  setInterval(poll, 60000).unref();
}
