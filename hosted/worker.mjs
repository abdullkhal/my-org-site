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
