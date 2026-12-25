// assets is generated solely from the V6 server with credentials removed.
export default {
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    const headers = {
      "Content-Security-Policy": assets.csp,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    };
    const write = request.method === "POST";
    if (
      env.PIIK_MARKET &&
      (write || ["HEAD", "GET"].includes(request.method)) &&
      (write ||
        /^\/(?:signin|join|new|edit|manage|account|dashboard|request|guest|recover|reset|image|pro|property|wanted|topic|crm|crm\.csv|saved|team|offers|inbox|catalogue|admin|export)(?:\/|$)/.test(
          pathname,
        ) ||
        (env.PIIK_LIVE === "yes" &&
          (pathname === "/" ||
            /^\/(?:index.html|studio|properties|professionals|requests|report|community|compare)$/.test(
              pathname,
            ))))
    ) {
      const response = await market(request, env, { ...headers });
      if (response) return response;
    }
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

const types = {
  html: "text/html; charset=utf-8",
  webp: "image/webp",
  json: "application/json",
  text: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
};
async function market(request, env, headers) {
  const url = new URL(request.url),
    write = request.method === "POST";
  const fail = (status) =>
    new Response(
      "This action is unavailable. Return to PIIK and try again later.",
      { headers, status },
    );
  const open =
    env.PIIK_LIVE === "yes" && url.origin === "https://piikkenya.com";
  if (write && (!open || request.headers.get("origin") !== url.origin))
    return fail(403);
  if (url.search.length > 4096 || url.pathname.length > 250) return fail(414);
  const session =
    open &&
    request.headers
      .get("cookie")
      ?.match(/(?:^|;\s*)__Host-piik=([\w-]{43})(?:;|$)/);
  const upstream = {
    "x-piik-key": env.PIIK_MARKET,
    "x-piik-method": write ? "POST" : "GET",
    "x-piik-origin": url.origin,
    "x-piik-path": url.pathname,
    "x-piik-query": url.search.slice(1),
    "x-piik-session": session ? "__Host-piik=" + session[1] : "",
  };
  let body;
  if (write) {
    const type = request.headers.get("content-type") || "";
    const photo = url.pathname === "/photo";
    if (
      !type
        .toLowerCase()
        .startsWith(
          photo ? "multipart/form-data;" : "application/x-www-form-urlencoded",
        )
    )
      return fail(415);
    const limit = photo ? 360000 : 125000;
    const length = Number(request.headers.get("content-length") || Infinity);
    if (length > limit) return fail(413);
    body = await request.arrayBuffer();
    if (body.byteLength > limit) return fail(413);
    upstream["content-type"] = type;
    upstream["x-piik-client"] = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(
            env.PIIK_MARKET +
              ":" +
              (request.headers.get("CF-Connecting-IP") || "unknown"),
          ),
        ),
      ),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("");
  }
  try {
    const res = await fetch(
      "https://ehlbybsszulxwocpcnjj.supabase.co/functions/v1/piik-market",
      {
        method: "POST",
        headers: upstream,
        body,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!res.ok) throw Error();
    const reply = await res.json();
    headers["X-PIIK-Route"] = "market";
    if (open) {
      headers["Content-Security-Policy"] = assets.csp
        .replace(
          "script-src 'self'",
          "script-src 'self' https://challenges.cloudflare.com",
        )
        .replace(
          "frame-src 'self'",
          "frame-src 'self' https://challenges.cloudflare.com",
        );
      if (
        typeof reply.cookie === "string" &&
        /^(?:[\w-]{43})?$/.test(reply.cookie)
      )
        headers["Set-Cookie"] =
          "__Host-piik=" +
          reply.cookie +
          "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=" +
          (reply.cookie ? 43200 : 0);
    }
    if (
      reply.status === 303 &&
      /^\/(?![\\/])/.test(reply.to) &&
      new URL(reply.to, url).origin === url.origin
    )
      return new Response(null, {
        status: 303,
        headers: { ...headers, Location: reply.to },
      });
    if (!Object.hasOwn(types, reply.type)) return fail(503);
    if (reply.file && /^[\w.-]+$/.test(reply.file))
      headers["Content-Disposition"] =
        'attachment; filename="' + reply.file + '"';
    headers["Content-Type"] = types[reply.type];
    return new Response(
      request.method === "HEAD"
        ? null
        : reply.type === "webp"
          ? decode(reply.body)
          : reply.body,
      { headers, status: reply.status },
    );
  } catch {
    return !write && !open && assets[url.pathname] ? null : fail(503);
  }
}
