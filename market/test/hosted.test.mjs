import test from "node:test";
import assert from "node:assert/strict";
import { hostedSettings, verifyBot, mailer, syncPhoto } from "../services.mjs";
import { hash } from "../core.mjs";
import { checkGrant } from "../ops.mjs";
const config = {
  AUTH_URL: "https://abcdefghijklmnopqrst.supabase.co/auth/v1",
  AUTH_KEY: "test-secret",
  DATABASE_URL:
    "postgresql://piik_runtime:x@db.abcdefghijklmnopqrst.supabase.co/postgres",
  TURNSTILE_KEY: "synthetic",
  TURNSTILE_SECRET: "synthetic",
  SMTP_USER: "piik@example.test",
  SMTP_PASS: "synthetic",
  SMTP_PORT: "465",
  SMTP_HOST: "mail.example.test",
};
const origin = "https://stage.example.test";
test("Hosted credentials scoped to project and runtime login", () => {
  assert.ok(hostedSettings(config, origin));
  for (const settings of [
    { DATABASE_URL: config.DATABASE_URL.replace("piik_runtime", "postgres") },
    { AUTH_URL: "https://evil.example.test/auth/v1" },
    { SMTP_PORT: "25" },
    { DATABASE_URL: config.DATABASE_URL + "?sslmode=disable" },
  ])
    assert.equal(hostedSettings({ ...config, ...settings }, origin), false);
  const transport = mailer({ ...config, SMTP_PORT: "587" }, false);
  assert.equal(transport.options.secure, false);
  assert.ok(
    transport.options.requireTLS && transport.options.tls.rejectUnauthorized,
  );
});
test("Turnstile rejects mismatched hostname, form, result and oversized tokens", async () => {
  const run = (v, token = "challenge") =>
    verifyBot(
      "/join",
      token,
      async (url, options) => {
        assert.equal(new URL(url).hostname, "challenges.cloudflare.com");
        assert.equal(options.body.get("response"), token);
        return Response.json({
          success: true,
          hostname: "stage.example.test",
          action: "join",
          ...v,
        });
      },
      config,
      origin,
    );
  await run({});
  for (const v of [
    { hostname: "elsewhere.test" },
    { action: "recover" },
    { success: false },
    { action: null },
  ])
    await assert.rejects(run(v));
  await assert.rejects(run({}, "a".repeat(2049)));
});
test("Private storage upsert, integrity check, deletion and failure handling", async () => {
  const data = Buffer.from("image"),
    id = "c53d7504-b2d7-44c7-924b-3b58d66eaa88",
    job = { id, data, digest: hash(data) };
  const calls = [];
  const fake = async (url, opts) => {
    calls.push([url, opts]);
    return Response.json({});
  };
  await syncPhoto(job, fake, config);
  await syncPhoto({ id, remove: true }, fake, config);
  assert.ok(calls[0][0].endsWith("/piik-photos/" + id + ".webp"));
  assert.equal(calls[0][1].headers["x-upsert"], "true");
  assert.equal(calls[1][1].method, "DELETE");
  assert.deepEqual(JSON.parse(calls[1][1].body).prefixes, [id + ".webp"]);
  await assert.rejects(
    syncPhoto({ ...job, digest: "incorrect" }, fake, config),
  );
  await assert.rejects(
    syncPhoto(job, async () => new Response(null, { status: 429 }), config),
  );
  assert.equal(calls.length, 2);
});
test("Inventory grant binds publisher, market, scope, evidence and end date", () => {
  const grant = {
    host: "source.example.test",
    publisher: "QA",
    evidence: "PERM-TESTING",
    market: "KE",
    rights: "facts-link-only",
    through: "2026-12-30",
  };
  const row = {
    ...grant,
    url: "https://source.example.test/detail",
    expires: "2026-12-30",
  };
  const run = (values) =>
    checkGrant({ ...row, ...values }, JSON.stringify([grant]));
  run({});
  for (const v of [
    { market: "ET" },
    { publisher: "Other" },
    { expires: "2026-12-31" },
    { evidence: "PERM-REPLACED" },
    { url: "https://elsewhere.test/path" },
    { rights: "full" },
  ])
    assert.throws(() => run(v));
});
import { widget } from "../../hosted/cloudflare.mjs";
test("Cloudflare setup touches only account-scoped Turnstile and reuses exact widgets", async () => {
  const env = {
    ORIGIN: origin,
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
    CLOUDFLARE_API_TOKEN: "synthetic",
  };
  const w = {
    name: "PIIK V6 stage.example.test",
    domains: ["stage.example.test"],
    mode: "managed",
    sitekey: "synthetic_sitekey",
    secret: "synthetic_secret",
  };
  for (const exists of [false, true]) {
    const calls = [];
    const run = await widget(env, async (url, opts) => {
      assert.ok(
        url.startsWith(
          "https://api.cloudflare.com/client/v4/accounts/" +
            env.CLOUDFLARE_ACCOUNT_ID +
            "/challenges/widgets",
        ),
      );
      calls.push(opts.method);
      if (opts.method === "POST")
        assert.deepEqual(JSON.parse(opts.body).domains, w.domains);
      return Response.json({
        success: true,
        result: calls.length === 1 ? (exists ? [w] : []) : w,
      });
    });
    assert.match(run, /TURNSTILE_SECRET=synthetic_secret/);
    assert.deepEqual(calls, ["GET", exists ? "GET" : "POST"]);
  }
});
