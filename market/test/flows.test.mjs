import assert from "node:assert/strict";
import test from "node:test";
import postgres from "postgres";
import sharp from "sharp";
import { TOTP, Secret } from "otpauth";
import { randomUUID } from "node:crypto";
process.loadEnvFile(".env.test");
const { origin, policies, data, db, costs } = await import("../core.mjs");
const { validate } = await import("../ops.mjs");
assert.equal(origin, "http://127.0.0.1:3100");
assert.match(process.env.MIGRATION_URL, /@127.0.0.1:5540/);
const sql = postgres(process.env.MIGRATION_URL, {
  onnotice: () => {},
  connection: { search_path: "piik,pg_catalog" },
});
const base = {
  kind: "listing",
  city: "Nairobi",
  category: "Commercial",
  title: "Synthetic shop " + randomUUID().slice(0, 6),
  description: "QA only",
  price: "40000",
  market: "KE",
  deal: "Rent",
  period: "Monthly",
  currency: "KES",
  rights: "yes",
  relationship: "Owner",
  depositMonths: "2",
  fees: "0",
  fitOut: "60000",
  serviceUpfront: "5000",
  permits: "0",
  advanceMonths: "0",
  other: "0",
};
const form = (props, file) => {
  const b = new FormData();
  for (const [k, v] of Object.entries(props)) b.set(k, v);
  b.set("image", new Blob([file], { type: "image/jpeg" }), "file.jpg");
  return b;
};
async function mail(u) {
  const url = "http://127.0.0.1:8125/api/v1/";
  const { messages } = await fetch(url + "messages?limit=100").then((r) =>
    r.json(),
  );
  const msg = messages.find((x) => x.To[0].Address === u.email);
  const { Text } = await fetch(url + "message/" + msg.ID).then((r) => r.json());
  return Text.match(/[\w-]{43}/)[0];
}
function client() {
  const u = { email: randomUUID() + "@example.test", password: randomUUID() };
  u.call = async (path, b, status = b ? 303 : 200, source = origin) => {
    const res = await fetch(origin + path, {
      headers: { cookie: u.cookie || "", origin: source },
      redirect: "manual",
      method: b ? "POST" : "GET",
      body: b instanceof FormData ? b : b ? new URLSearchParams(b) : null,
    });
    if (res.headers.has("set-cookie"))
      u.cookie = res.headers.get("set-cookie").split(";")[0];
    const content = await res.text();
    assert.equal(
      res.status,
      status,
      path +
        " returned " +
        res.status +
        " " +
        (content.match(/<h1>(.*?)<\/h1>/)?.[1] || content.slice(0, 50)),
    );
    return status === 303 ? res.headers.get("location") : content;
  };
  u.signup = async () => {
    u.fields = {
      email: u.email,
      password: u.password,
      terms: policies,
      privacy: policies,
      market: "KE",
      purpose: "Owner",
      name: "QA",
    };
    await u.call("/join", u.fields);
    u.id = (await sql`select id from accounts where email=${u.email}`)[0].id;
  };
  u.confirm = async () => {
    await u.call("/challenge", {});
    await u.call("/confirm", { code: await mail(u) });
  };
  u.post = async (b) => (await u.call("/post", b)).split("/").at(-1);
  u.sign = async (otp = "", status = 303) =>
    u.call("/signin", { email: u.email, password: u.password, otp }, status);
  return u;
}
const owner = client(),
  other = client(),
  buyer = client(),
  admin = client(),
  guest = client();
let id, photo, org, request, leadId, profile;
const moderate = async (id, action = "Approve", revision = 1) =>
  admin.call("/moderate", { id, revision, action, reason: "QA" });
const submit = (u, id) => u.call("/status", { id, state: "submit" });
const picture = await sharp("assets/imagery/residence-640.webp")
  .jpeg()
  .withMetadata()
  .toBuffer();
test.before(async () => {
  await sql`truncate table accounts,sources,audit,private_requests,limits cascade`;
});
test.after(async () => {
  await db.end();
  await sql.end();
});
test("anonymous search, CSRF and direct file boundary", async () => {
  await guest.call("/");
  await guest.call("/properties?market=ET");
  await guest.call("/join", {}, 403, "https://other.test");
  for (const path of [
    "/.env.local",
    "/market/server.mjs",
    "/data/enquiries.json",
    "/assets/imagery/manifest.json",
  ])
    await guest.call(path, null, 404);
  await guest.call("/admin", null, 303);
});
test("auth, pending mailbox, duplicate signup, no pre-hijack", async () => {
  await owner.signup();
  assert.match(await owner.call("/dashboard"), /Confirm your email/);
  await guest.call("/join", owner.fields, 409);
  id = await owner.post(base);
  await owner.call("/status", { id, state: "submit" }, 403);
  await owner.call("/challenge", {});
  const old = await mail(owner);
  await owner.sign();
  await owner.call("/confirm", { code: old }, 403);
  await owner.confirm();
  await owner.call("/account");
  for (const u of [buyer, other, admin]) {
    await u.signup();
    await u.confirm();
  }
});
test("admin MFA, replay and ordinary denial", async () => {
  const secret = new Secret({ size: 32 });
  await sql`update accounts set mfa=${secret.base32} where id=${admin.id}`;
  await admin.sign("", 401);
  const otp = new TOTP({ secret }).generate();
  await admin.sign(otp);
  await admin.sign(otp, 401);
  await admin.call("/admin");
  await owner.call("/admin", null, 403);
  await owner.call("/moderate", { id, action: "Approve" }, 403);
});
test("media signature, dimensions, EXIF, draft privacy and publication", async () => {
  await owner.call(
    "/photo",
    form({ id, rights: "yes" }, "<svg/onload=bad>"),
    400,
  );
  await owner.call(
    "/photo",
    form({ id, rights: "yes" }, Buffer.alloc(5000001)),
    400,
  );
  await other.call("/photo", form({ id, rights: "yes" }, picture), 404);
  await owner.call("/photo", form({ id, rights: "yes" }, picture));
  const [f] = await sql`select * from photos where post=${id}`;
  photo = "/image/" + f.id;
  assert.equal((await sharp(f.data).metadata()).exif, undefined);
  await owner.call(photo);
  for (const u of [other, guest]) {
    await u.call(photo, null, 404);
    await u.call("/property/" + id, null, 404);
  }
  await other.call("/manage/" + id, null, 404);
  await owner.call("/manage/" + id);
  await submit(owner, id);
  await admin.call("/admin/review/" + id);
  await moderate(id, "Approve", 2);
  await guest.call(photo);
  assert.match(
    await guest.call("/properties?location=NBO&market=KE&budget=50000"),
    new RegExp(base.title),
  );
  assert.doesNotMatch(
    await guest.call("/properties?market=ET"),
    new RegExp(base.title),
  );
  assert.match(await guest.call("/property/" + id), /185,000/);
});
test("Registration-free enquiry requires consent and usable contact, deduplicates and stays private", async () => {
  const fields = {
    name: "Test Visitor",
    contact: "visitor@example.test",
    body: "Could I view on Monday?",
    id,
    once: randomUUID(),
    consent: "yes",
  };
  const detail = "/property/" + id;
  assert.match(await guest.call(detail), /Enquire without an account/);
  for (const bad of [
    { contact: "555" },
    { name: "" },
    { consent: "" },
    { website: "spam" },
  ])
    await guest.call("/guest", { ...fields, ...bad }, 400);
  await guest.call("/guest", fields, 403, "https://elsewhere.test");
  assert.equal(await guest.call("/guest", fields), "/guest/sent");
  await guest.call("/guest", { ...fields, once: randomUUID() }, 429);
  const [entry] =
    await sql`select id from leads where preference=${fields.contact}`;
  const path = "/inbox/" + entry.id;
  assert.match(await owner.call(path), /visitor@example.test/);
  assert.match(await owner.call(path), /Could I view on Monday/);
  await other.call(path, null, 404);
  assert.doesNotMatch(
    await guest.call(detail),
    /Test Visitor|visitor@example.test|Could I view/,
  );
  await sql`update leads set expires=now() where id=${entry.id}`;
  await owner.call(path, null, 404);
  await sql`select expire_contacts()`;
  assert.equal((await sql`select from leads where id=${entry.id}`).length, 0);
  assert.equal((await sql`select from work where lead=${entry.id}`).length, 0);
});
test("Guest property requests and general enquiries are staff-only and removable", async () => {
  const form = {
    market: "KE",
    name: "Private Guest",
    contact: "+254700000001",
    body: "Near public transport",
    purpose: "Property request",
    city: "Kisumu",
    deal: "Rent",
    budget: "41000",
    category: "House",
    period: "Monthly",
    consent: "yes",
    once: randomUUID(),
  };
  await guest.call("/request?market=KE");
  await guest.call("/guest", { ...form, budget: "0" }, 400);
  await guest.call("/guest", { ...form, contact: "" }, 400);
  await guest.call("/guest", form);
  await guest.call("/guest", { ...form, once: randomUUID() }, 429);
  await guest.call("/guest", {
    ...form,
    purpose: "Enquiry",
    body: "Please clarify the terms",
    once: randomUUID(),
  });
  const items =
    await sql`select id from private_requests where contact=${form.contact}`;
  assert.equal(items.length, 2);
  assert.match(await admin.call("/admin"), /Near public transport/);
  assert.doesNotMatch(
    await guest.call("/requests"),
    /Private Guest|254700000001/,
  );
  assert.equal(
    (await data({ id: owner.id }, (q) => q`select * from private_requests`))
      .length,
    0,
  );
  await sql`update private_requests set expires=now() where id=${items[0].id}`;
  await sql`select expire_contacts()`;
  assert.equal((await sql`select from private_requests where contact=${form.contact}`).length, 1);
  await admin.call("/resolve-request", { id: items[1].id });
  assert.doesNotMatch(await admin.call("/admin"), /Near public transport/);
});
test("scope-specific checks and professional portfolio", async () => {
  const slug = "test-" + randomUUID();
  profile = await owner.post({
    ...base,
    kind: "profile",
    category: "Agent",
    slug,
  });
  await submit(owner, profile);
  await moderate(profile);
  await owner.call("/check", {
    id: profile,
    scope: "Professional registration",
    issuer: "QA issuer",
    reference: "private-test-code",
  });
  const [c] = await sql`select id from checks where post=${profile}`;
  await admin.call("/moderate", {
    id: c.id,
    action: "Checked",
    reason: "Test only",
    expires: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
  });
  const page = await guest.call("/pro/" + slug);
  assert.match(page, /QA issuer/);
  assert.doesNotMatch(page, /private-test-code/);
  assert.match(page, new RegExp(base.title));
});
test("private CRM, cross-tenant RLS, reply, note, viewing, CSV", async () => {
  leadId = (await buyer.call("/enquire", { id, body: "Can we view?" }))
    .split("/")
    .at(-1);
  await owner.call("/work", {
    id: leadId,
    kind: "Note",
    body: "confidential note",
  });
  await owner.call("/work", {
    id: leadId,
    kind: "Viewing",
    body: "view",
    due: "2030-01-01T10:00",
  });
  await owner.call("/lead", { id: leadId, stage: "Negotiating" });
  await owner.call("/reply", { id: leadId, body: "Yes, Tuesday." });
  assert.match(await owner.call("/crm"), /Negotiating/);
  assert.match(await owner.call("/inbox/" + leadId), /confidential note/);
  const result = await buyer.call("/inbox/" + leadId);
  assert.match(result, /Yes, Tuesday/);
  assert.doesNotMatch(result, /confidential note/);
  assert.doesNotMatch(
    await other.call("/export"),
    /confidential note|Yes, Tuesday/,
  );
  await other.call("/inbox/" + leadId, null, 404);
  await other.call("/reply", { id: leadId, body: "blocked" }, 404);
  await data(other, async (q) => {
    for (const t of ["leads", "messages", "work", "checks"])
      assert.equal((await q`select * from ${q(t)}`).length, 0);
  });
  await owner.call("/manual", {
    authority: "yes",
    label: "=danger",
    source: "consent",
    preference: "email",
  });
  assert.match(await owner.call("/crm.csv"), /'=danger/);
});
test("request, offer and shortlist with unknown goodwill", async () => {
  request = await buyer.post({
    ...base,
    kind: "request",
    title: "Seeking space",
  });
  await submit(buyer, request);
  await moderate(request);
  await owner.call("/wanted/" + request);
  const path = await owner.call("/enquire", {
    id: request,
    offer: id,
    body: "See our shop",
  });
  await buyer.call("/choice", {
    id: path.split("/").at(-1),
    choice: "Shortlisted",
  });
  const page = await buyer.call("/offers");
  assert.match(page, /185,000/);
  assert.match(page, /goodwill/);
  assert.match(page, /Shortlisted/);
  await other.call(path, null, 404);
  assert.equal(costs({ ...base, details: base }).upfront.total, 185000);
});
test("separate organisations, invitation recipient, membership and revocation", async () => {
  await owner.call("/team", { create: "yes", name: "Agency A" });
  await buyer.call("/team", { create: "yes", name: "Agency B" });
  org = (await sql`select id from organisations where owner=${owner.id}`)[0].id;
  const code = (
    await owner.call(
      "/team",
      { org, invite: "yes", email: other.email, role: "member" },
      200,
    )
  )
    .split("\n")
    .at(-1);
  await buyer.call("/team", { accept: "yes", code }, 403);
  await other.call("/team", { accept: "yes", code });
  const p = await owner.post({ ...base, org });
  await other.call("/manage/" + p);
  await buyer.call("/manage/" + p, null, 404);
  await buyer.call("/team", { org, member: other.id, remove: "yes" }, 403);
  await owner.call("/team", { org, member: other.id, remove: "yes" });
  await other.call("/manage/" + p, null, 404);
  await other.call("/team", { accept: "yes", code }, 403);
});
test("community edit, report, mute, resolution, takedown, deletion", async () => {
  const p = await buyer.post({
    ...base,
    kind: "question",
    category: "Viewing",
  });
  await submit(buyer, p);
  await moderate(p);
  await owner.call("/comment", { id: p, description: "Public reply" });
  const [c] = await sql`select id from posts where parent=${p}`;
  await moderate(c.id);
  await owner.call("/comment", {
    id: p,
    edit: c.id,
    description: "Updated reply",
  });
  await moderate(c.id, "Approve", 2);
  assert.match(await guest.call("/topic/" + p), /Updated reply/);
  await other.call("/report", { id: p, kind: "Abuse", detail: "Check" });
  const [report] = await sql`select id from reports where post=${p}`;
  await moderate(report.id, "Resolve report");
  await other.call("/block", { id: p });
  await other.call("/topic/" + p, null, 404);
  await moderate(p, "Remove");
  await guest.call("/topic/" + p, null, 404);
  await buyer.call("/status", { id: p, state: "delete" });
});
test("rights, expiry, duplicate and approved import with rollback", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const src = {
    publisher: "QA source",
    url: "https://inventory.example.test/item",
    ref: "test",
    market: "KE",
    rights: "facts-link-only",
    evidence: "PERM-TESTING",
    observed: today,
    checked: today,
    expires: today,
    available: "yes",
    city: "Nairobi",
    category: "Land",
    deal: "Sale",
    price: "1",
    currency: "KES",
    period: "Once",
    title: "QA reference",
  };
  const raw = JSON.stringify([src]);
  for (const bad of [
    { url: "http://127.0.0.1/" },
    { rights: "none" },
    { expires: "2020-01-01" },
    { phone: "none" },
  ])
    assert.throws(() => validate(JSON.stringify([{ ...src, ...bad }])));
  await admin.call("/import-preview", { raw }, 200);
  const { hash } = await import("../core.mjs");
  await admin.call("/import", { raw, confirm: hash(raw) });
  await admin.call("/import-preview", { raw }, 409);
  const [p] =
    await sql`select p.id,s.batch from posts p join sources s on p.source=s.id`;
  await moderate(p.id);
  assert.match(await guest.call("/property/" + p.id), /inventory.example.test/);
  await admin.call("/rollback", { batch: p.batch });
  await guest.call("/property/" + p.id, null, 404);
});
test("material edit, renewal, pause, sale, expiry and delete", async () => {
  await owner.call("/post", {
    ...base,
    id,
    revision: 2,
    title: "Updated <script>bad()</script>",
  });
  await guest.call(photo, null, 404);
  await submit(owner, id);
  await moderate(id, "Approve", 3);
  assert.doesNotMatch(await guest.call("/property/" + id), /<script>bad/);
  for (const state of ["paused", "renew", "let"])
    await owner.call("/status", { id, state });
  await guest.call(photo, null, 404);
  await sql`update posts set status='published',expires=now()-interval '1 minute' where id=${id}`;
  await guest.call("/property/" + id, null, 404);
  await owner.call("/status", { id, state: "delete" });
  assert.equal((await sql`select from photos where post=${id}`).length, 0);
});
test("quota race across concurrent submissions", async () => {
  await Promise.allSettled(Array.from({ length: 9 }, () => other.post(base)));
  assert.equal(
    (await sql`select id from posts where owner=${other.id} and kind='listing'`)
      .length,
    5,
  );
});
test("recovery, old session revoked, password change, login, export and deletion", async () => {
  await guest.call("/recover", { email: buyer.email });
  buyer.password = randomUUID();
  await guest.call("/reset", {
    code: await mail(buyer),
    newPassword: buyer.password,
  });
  await buyer.call("/dashboard", null, 303);
  await buyer.sign();
  await buyer.call("/logout", { all: "yes" });
  assert.match(await buyer.call("/export", null, 303), /^\/signin/);
  await other.call("/delete-account", { password: other.password });
  await other.sign("", 401);
});

test("limits apply across sessions, expired codes cannot recover accounts", async () => {
  const email = randomUUID() + "@example.test";
  for (let n = 0; n < 4; n++) await guest.call("/recover", { email });
  await guest.call("/recover", { email }, 429);
  await guest.call(
    "/reset",
    { code: randomUUID(), newPassword: randomUUID() },
    403,
  );
});
test("market and community gates isolate public reads and reject writes", async () => {
  try {
    await sql`update markets set active=false where code='ET'`;
    await owner.call("/post", { ...base, market: "ET", currency: "ETB" }, 400);
    await sql`update markets set community=false where code='KE'`;
    await owner.call(
      "/post",
      { ...base, kind: "question", category: "Advice" },
      403,
    );
    await sql`update entitlements set cap=0 where key='bytes'`;
    const id = await owner.post({ ...base, title: "Temporary draft" });
    await owner.call("/photo", form({ id, rights: "yes" }, picture), 409);
    await owner.call("/status", { id, state: "delete" });
  } finally {
    await sql`update markets set active=true,community=true`;
    await sql`update entitlements set cap=180000000 where key='bytes'`;
  }
});
test("cleanup is idempotent, protects public freshness when no scheduler runs", async () => {
  const [p] =
    await sql`update posts set expires=now()-interval '3 days',status='published' where id=${profile} returning slug`;
  await guest.call("/pro/" + p.slug, null, 404);
  await sql`update jobs set created=now()-interval '1 hour'`;
  await gateMaintenance();
  assert.equal(
    (await sql`select status from posts where id=${profile}`)[0].status,
    "expired",
  );
  assert.equal(await gateMaintenance(), 0);
  async function gateMaintenance() {
    return (await sql`select maintain() qty`)[0].qty;
  }
});
test("role boundary and private projections", async () => {
  await assert.rejects(data(null, (q) => q`select * from accounts`));
  await data(null, async (q) => {
    assert.equal((await q`select from work`).length, 0);
    assert.equal(
      (
        await q`select from photos where post in(select id from posts where status='draft')`
      ).length,
      0,
    );
    assert.equal((await q`select * from quota_status()`).length, 0);
  });
});
