// Public black-box acceptance check. Never print cookie values or response bodies.
import assert from "node:assert/strict";
const root = "https://piik-v6-staging.maltedlabel64.chatgpt.site";
let cookie = "";
async function visit(
  path,
  expected = 200,
  form,
  origin = root,
  anonymous = false,
) {
  const headers = {};
  if (!anonymous && cookie) headers.cookie = cookie;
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
  if (!anonymous) {
    const next = r.headers
      .getSetCookie()
      .find((c) => c.startsWith("__Host-piik-inbox="));
    if (next) {
      assert.match(next, /HttpOnly/i);
      assert.match(next, /Secure/i);
      cookie = next.split(";")[0];
    }
  }
  return r.text();
}
const contains = (s, term) => assert.ok(s.includes(term), "Missing " + term);
contains(await visit("/"), "Guest enquiry");
contains(await visit("/properties?market=ET"), "Ethiopia");
contains(await visit("/studio"), 'id="poster"');
contains(await visit("/mortgage.html"), "Mortgage");
const status = JSON.parse(await visit("/health"));
assert.ok(status.database && status.auth && status.storage && !status.accounts);
console.log(status.status);
contains(await visit("/guest"), "Send private enquiry");
assert.ok(cookie);
const body = {
  action: "send",
  nickname: "Noor",
  topic: "Viewing",
  contact: "inbox",
};
await visit("/guest", 403, body, "https://example.test");
await visit("/guest", 400, { ...body, nickname: "" });
await visit("/guest", 400, { ...body, contact: "" });
await visit("/guest", 303, body);
try {
  contains(await visit("/guest"), "Enquiry received");
  contains(
    await visit("/guest", 200, null, root, true),
    "Send private enquiry",
  );
  await visit("/guest", 409, body);
} finally {
  await visit("/guest", 303, { action: "withdraw" });
}
contains(await visit("/guest"), "Send private enquiry");
console.log("Live guest intake, validation, privacy and removal passed");
