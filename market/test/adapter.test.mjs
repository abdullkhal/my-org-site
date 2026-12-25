import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
process.loadEnvFile(".env.test");
assert.equal(process.env.STAGE, "local");
assert.equal(process.env.ORIGIN, "http://127.0.0.1:3100");
assert.equal(new URL(process.env.DATABASE_URL).host, "127.0.0.1:5540");
assert.equal(process.env.AUTH_URL, "http://127.0.0.1:10099");
assert.equal(process.env.SMTP_PORT, "1125");
const { createHandler } = await import("../../hosted/routes.mjs");
const { db, policies, origin, cookie } = await import("../core.mjs");
const { processPhoto } = await import("../../hosted/photo.mjs");
test("Fetch adapter connects to real isolated Auth, sessions, dashboard, listing and guest request", async () => {
  const handle = createHandler();
  let sid = "";
  const call = async (path, body, expected = body ? 303 : 200) => {
    const res = await handle(
      new Request(origin, {
        method: "POST",
        headers: {
          "x-piik-path": path,
          "x-piik-method": body ? "POST" : "GET",
          "x-piik-client": "qa",
          "x-piik-origin": origin,
          "x-piik-session": cookie + "=" + sid,
        },
        body:
          body instanceof FormData
            ? body
            : body
              ? new URLSearchParams(body)
              : null,
      }),
    );
    assert.equal(res.status, expected, path + " " + res.status);
    sid = res.cookie ?? sid;
    return res;
  };
  try {
    const credentials = {
      email: randomUUID() + "@example.test",
      password: randomUUID(),
    };
    await call("/join", {
      ...credentials,
      terms: policies,
      privacy: policies,
      name: "Adapter QA",
      market: "KE",
      purpose: "Owner",
    });
    assert.ok(sid);
    await call("/dashboard");
    await call("/logout", {});
    assert.equal(sid, "");
    assert.equal((await call("/dashboard", null, 303)).to, "/signin");
    await call("/signin", credentials);
    await call("/new/listing");
    const listing = await call("/post", {
      kind: "listing",
      market: "KE",
      title: "Adapter QA house",
      description: "Synthetic details for test",
      city: "Nairobi",
      price: "20000",
      category: "House",
      currency: "KES",
      deal: "Rent",
      period: "Monthly",
      rights: "yes",
      relationship: "Owner",
    });
    const id = listing.to.split("/").pop();
    await call(listing.to);
    const image = await sharp("assets/imagery/residence-640.webp")
      .webp()
      .toBuffer();
    const fd = new FormData();
    fd.set("image", new Blob([image], { type: "image/webp" }), "picture.webp");
    fd.set("id", id);
    fd.set("rights", "yes");
    await call("/photo", fd);
    await assert.rejects(
      processPhoto({ buffer: Buffer.from("broken"), mimetype: "image/webp" }),
    );
    await call("/challenge", {});
    const mails = await (
      await fetch("http://127.0.0.1:8125/api/v1/messages?limit=50")
    ).json();
    const found = mails.messages.find(
      (x) => x.To[0].Address === credentials.email,
    );
    const mail = await (
      await fetch("http://127.0.0.1:8125/api/v1/message/" + found.ID)
    ).json();
    await call("/confirm", { code: mail.Text.match(/[\w-]{43}/)[0] });
    await call("/status", { id, state: "submit" });
    assert.match((await call(listing.to)).body, /pending/i);
    await call("/delete-account", { password: credentials.password });
    assert.equal(sid, "");
    await call("/guest");
    await call("/request");
  } finally {
    await db.end();
  }
});
