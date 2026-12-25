// assets is generated solely from the V6 server with credentials removed.
export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    const headers = {
      "Content-Security-Policy": assets.csp,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    };
    if (pathname === "/guest") return guest(request, env, headers);
    if (!["GET", "HEAD"].includes(request.method))
      return new Response(null, { status: 405, headers });
    if (pathname === "/health") {
      try {
        if (!env.PIIK_STATUS) throw Error();
        const r = await fetch(
          "https://ehlbybsszulxwocpcnjj.supabase.co/functions/v1/piik-status",
          {
            headers: { "x-piik-check": env.PIIK_STATUS },
            redirect: "error",
            signal: AbortSignal.timeout(8000),
          },
        );
        const data = await r.json();
        if (
          !r.ok ||
          data.database !== true ||
          data.auth !== true ||
          data.storage !== true ||
          !Number.isSafeInteger(data.listings) ||
          data.listings < 0 ||
          ![data.directSignupClosed, data.emailOnly, data.privateBucket].every(
            (v) => typeof v === "boolean",
          )
        )
          throw Error();
        return Response.json(
          {
            status:
              data.directSignupClosed && data.emailOnly && data.privateBucket
                ? "ok"
                : "configuration_required",
            directSignupClosed: data.directSignupClosed,
            emailOnly: data.emailOnly,
            privateBucket: data.privateBucket,
            accounts: false,
            database: true,
            auth: true,
            storage: true,
            listings: data.listings,
          },
          { headers },
        );
      } catch {
        return Response.json(
          { status: "unverified", accounts: false },
          { headers, status: 503 },
        );
      }
    }
    if (pathname === "/credits.html")
      return Response.redirect(new URL("/updates.html", request.url), 302);
    const m = searchParams.get("market");
    const record =
      (["ET", "SO"].includes(m) && assets[pathname + "?market=" + m]) ||
      assets[pathname];
    if (!record)
      return new Response("Page unavailable", { status: 404, headers });
    const [type, body] = record;
    headers["Content-Type"] = type;
    const html = type.startsWith("text/html");
    if (!html) headers["Cache-Control"] = "private, max-age=300";
    return new Response(
      request.method === "HEAD" ? null : html ? body : decode(body),
      { headers },
    );
  },
};

function decode(body) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(body);
  const binary = atob(body),
    result = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) result[i] = binary.charCodeAt(i);
  return result;
}

const escapeHTML = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const digest = async (value) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
async function guest(request, env, headers) {
  headers["Referrer-Policy"]="same-origin";
  const url = new URL(request.url),
    post = request.method === "POST";
  const render = (content, status = 200) => {
    const page = assets["/help"][1]
      .replace(
        /<main[\s\S]*?<\/main>/,
        () =>
          '<main id="main" class="wrap inner"><div class="heading"><h1>Guest enquiry</h1></div><section class="panel stack">' +
          content +
          "</section></main>",
      )
      .replace(/<title>.*?<\/title>/, "<title>Guest enquiry | PIIK</title>");
    return new Response(request.method === "HEAD" ? null : page, {
      status,
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    });
  };
  const error = (message, status) =>
    render(
      '<p role="alert">' +
        message +
        '</p><a href="/guest">Return to enquiries</a>',
      status,
    );
  const session = request.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__Host-piik-inbox=([a-f0-9]{64})(?:;|$)/)?.[1];
  if (!["HEAD", "GET", "POST"].includes(request.method))
    return error("Method unavailable.", 405);
  if (post && (!session || request.headers.get("origin") !== url.origin))
    return error("Reopen the enquiry page to continue.", 403);
  const key =
    session ||
    crypto.randomUUID().replaceAll("-", "") +
      crypto.randomUUID().replaceAll("-", "");
  if (!session)
    headers["Set-Cookie"] =
      "__Host-piik-inbox=" +
      key +
      "; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400";
  const box = await digest(key);
  let mail = null;
  if (post || session) {
    if (!env.PIIK_STATUS) return error("Inbox temporarily unavailable.", 503);
    let action = "read",
      nickname,
      topic;
    if (post) {
      if (
        !request.headers
          .get("content-type")
          ?.startsWith("application/x-www-form-urlencoded") ||
        Number(request.headers.get("content-length") ?? 99999) > 1024
      )
        return error("Invalid submission.", 400);
      const form = new URLSearchParams(await request.text());
      action = form.get("action");
      nickname = form.get("nickname");
      topic = form.get("topic");
      if (
        !["send", "withdraw"].includes(action) ||
        form.get("website") ||
        (action === "send" &&
          (!["Alex", "Sam", "Noor"].includes(nickname) ||
            !["Viewing", "Costs", "Availability"].includes(topic) ||
            form.get("contact") !== "inbox"))
      )
        return error(
          "Choose a test name, topic and private contact method.",
          400,
        );
    }
    try {
      const client = await digest(
        env.PIIK_STATUS +
          "|" +
          (request.headers.get("CF-Connecting-IP") || "unknown") +
          "|" +
          new Date().toISOString().slice(0, 10),
      );
      const result = await fetch(
        "https://ehlbybsszulxwocpcnjj.supabase.co/functions/v1/piik-status",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: {
            "Content-Type": "application/json",
            "x-piik-check": env.PIIK_STATUS,
          },
          body: JSON.stringify({ box, client, action, nickname, topic }),
        },
      );
      if (result.status === 429)
        return error("Too many submissions. Please try later.", 429);
      if (result.status === 409)
        return error("Your enquiry is already in the inbox.", 409);
      if (!result.ok) throw Error();
      const data = await result.json();
      if (post) {
        if (action === "withdraw")
          headers["Set-Cookie"] =
            "__Host-piik-inbox=; Secure; HttpOnly; SameSite=Strict; Path=/; Max-Age=0";
        return new Response(null, {
          status: 303,
          headers: { ...headers, Location: "/guest" },
        });
      }
      mail = data.mail;
    } catch {
      return error("Inbox temporarily unavailable. Try again shortly.", 503);
    }
  }
  if (mail)
    return render(
      "<h2>Private inbox</h2><p>Enquiry received · " +
        escapeHTML(mail.topic) +
        " · " +
        escapeHTML(mail.nickname) +
        "</p><p>" +
        escapeHTML(mail.reply || "Awaiting a reply from the staging team.") +
        '</p><p>Return in this browser within 24 hours to check for a reply.</p><a href="/guest">Refresh inbox</a><form method="post" action="/guest"><button class="light" name="action" value="withdraw">Delete enquiry</button></form>',
    );
  return render(`<h2>Contact the staging team</h2><p>No account needed. Use a sample name and receive replies in this browser for 24 hours. This test does not contact an advertiser.</p>
 <form class="stack" method="post" action="/guest"><label>Test name<select name="nickname" required><option value="">Choose a name</option><option>Alex</option><option>Noor</option><option>Sam</option></select></label>
 <label>Enquiry<select name="topic" required><option value="">Choose a topic</option><option>Viewing</option><option>Costs</option><option>Availability</option></select></label>
 <label hidden>Leave blank<input name="website" autocomplete="off" tabindex="-1"></label>
 <label class="tick"><input type="checkbox" name="contact" value="inbox" required><span>Use my private browser inbox for replies. Keep the secure cookie on this device.</span></label>
 <button name="action" value="send">Send private enquiry</button></form>`);
}
