// Interactive configuration check. No email, account or object is created.
import { hostedSettings, mailer } from "../market/services.mjs";
import { env, local, gate, data, db, transaction } from "../market/core.mjs";
if (local || !hostedSettings()) throw Error("Invalid staging settings");
const check = async (name, fn) => {
  try {
    if (!(await fn())) throw Error();
    console.log(name, "passed");
  } catch {
    console.error(name, "failed");
    process.exitCode = 1;
  }
};
try {
  await check(
    "Runtime login",
    async () => (await db`select current_user u`)[0].u === "piik_runtime",
  );
  await check("Identity role", async () =>
    gate(async (q) => (await q`select code from markets`).length === 3),
  );
  await check("Content role", async () =>
    data(
      null,
      async (q) => !!(await q`select id from posts p where live(p) limit 1`),
    ),
  );
  await check("Storage queue", async () =>
    transaction(
      "piik_media",
      null,
      async (q) =>
        !(await q`select id from media_queue where attempts>=10 limit 1`)
          .length,
    ),
  );
  const api = (path) =>
    fetch(new URL(path, env.AUTH_URL), {
      redirect: "error",
      signal: AbortSignal.timeout(6000),
      headers: {
        apikey: env.AUTH_KEY,
        Authorization: "Bearer " + env.AUTH_KEY,
      },
    });
  await check("Supabase Auth settings", async () => {
    const res = await api("/auth/v1/settings");
    const settings = await res.json();
    return (
      res.ok &&
      settings.disable_signup === true &&
      settings.external?.email === true &&
      !settings.external?.phone &&
      !settings.external?.anonymous
    );
  });
  await check("Private WebP bucket", async () => {
    const res = await api("/storage/v1/bucket/piik-photos"),
      b = await res.json();
    return (
      res.ok &&
      b.public === false &&
      b.file_size_limit === 350000 &&
      b.allowed_mime_types?.join() === "image/webp"
    );
  });
  await check("SMTP TLS and login", () => mailer().verify());
  await check("Turnstile secret rejection test", async () => {
    const r = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(5500),
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET,
          response: "invalid",
        }),
      },
    );
    const result = await r.json();
    return (
      r.ok &&
      !result.success &&
      result["error-codes"]?.includes("invalid-input-response") &&
      !result["error-codes"]?.includes("invalid-input-secret")
    );
  });
} finally {
  await db.end();
}
