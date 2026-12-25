// Public black-box acceptance check. Never print cookie values or response bodies.
import assert from "node:assert/strict";
const root = "https://piik-v6-staging.maltedlabel64.chatgpt.site";
async function visit(path, expected = 200, form, origin = root) {
  const headers = {};
  if (form) headers.origin = origin;
  const r = await fetch(root + path, {
    headers,
    method: form ? "POST" : "GET",
    body: form && new URLSearchParams(form),
    redirect: "manual",
    signal: AbortSignal.timeout(20000),
  });
  console.log(path, r.status);
  assert.equal(r.status, expected);
  assert.ok(!r.headers.getSetCookie().some((c) => /^__Host-piik(?:-inbox)?=/.test(c)));
  return r.text();
}
const contains = (s, term) => assert.ok(s.includes(term), "Missing " + term);
contains(await visit("/"), "Guest enquiry");
contains(await visit("/properties?market=ET"), "Ethiopia");
contains(await visit("/studio"), 'id="poster"');
contains(await visit("/mortgage.html"), "Mortgage");
const status = JSON.parse(await visit("/health"));
assert.ok(status.database && status.auth && status.storage && !status.accounts);
assert.equal(status.privateBucket, true);
assert.equal(status.emailOnly, true);
assert.equal(typeof status.directSignupClosed, "boolean");
console.log(status.status, "directSignupClosed", status.directSignupClosed);
for (const path of [
  "/join",
  "/signin",
  "/new/listing",
  "/guest",
  "/request",
  "/dashboard",
]) {
  const r = await fetch(root + path, {
    redirect: "manual",
    signal: AbortSignal.timeout(25000),
  });
  console.log("Backend", path, r.status, r.headers.get("x-piik-route"));
  assert.equal(r.headers.get("x-piik-route"), "market");
  if (path === "/dashboard") {
    assert.equal(r.status, 303);
    assert.ok(r.headers.get("location").endsWith("/signin"));
    continue;
  }
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.ok(!html.includes('method="post"'));
  contains(
    html,
    path === "/join" || path === "/signin"
      ? "Account access is closed"
      : "Prepare a private draft",
  );
}
for (const path of ["/join", "/signin", "/post", "/guest", "/request", "/photo", "/recover", "/reset"])
  await visit(path, 403, {});
await visit("/guest", 403, {}, "https://elsewhere.test");
console.log(
  "Live market route dispatch, session protection and data collection gates passed",
);
