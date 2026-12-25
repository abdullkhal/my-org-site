// Entry point for a separate founder-owned workers.dev deployment only.
// No zone binding. Fail closed before any static page or status request.
import app from "../.private/worker/server/index.js";
const digest = (s) =>
  crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
export default {
  async fetch(req, env) {
    if (!env.STAGING_PASSWORD || env.STAGING_PASSWORD.length < 32)
      return new Response(null, { status: 503 });
    const expected = "Basic " + btoa("piik:" + env.STAGING_PASSWORD);
    const [a, b] = await Promise.all(
      [expected, req.headers.get("Authorization") || ""].map(digest),
    );
    if (!crypto.subtle.timingSafeEqual(a, b))
      return new Response(null, {
        status: 401,
        headers: {
          "WWW-Authenticate": 'Basic realm="PIIK private staging"',
          "Cache-Control": "no-store",
        },
      });
    return app.fetch(req, env);
  },
};
