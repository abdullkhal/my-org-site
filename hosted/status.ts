import { inbox } from "./inbox.ts";
import { authPolicy, privateBucket } from "../market/provider-policy.mjs";
// Server-only integration check. No request-selected upstream path or DB query.
import postgres from "npm:postgres@3.4.7";
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, {
  prepare: false,
  max: 1,
  idle_timeout: 5,
  connect_timeout: 4,
});
const root = Deno.env.get("SUPABASE_URL")!;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = { apikey: key, Authorization: "Bearer " + key };
async function hash(value: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(buf), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
async function call(
  path: string,
  method = "GET",
  body?: BodyInit,
  headers: Record<string, string> = admin,
) {
  return fetch(root + path, {
    method,
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
}
Deno.serve(async (request) => {
  const token = await hash(request.headers.get("x-piik-check") || "");
  if (request.method === "GET" && token === "STATUS_SHA256") {
    try {
      const [summary, auth, storage] = await Promise.all([
        sql.begin(async (q) => {
          await q.unsafe("set local role piik_runtime");
          await q.unsafe("set local role piik_gate");
          const [m] =
            await q`select count(*)::int enabled from piik.markets where active`;
          await q.unsafe("set local role piik_api");
          await q.unsafe("set local search_path=piik,pg_catalog");
          const [p] =
            await q`select count(*)::int listings from posts p where live(p) and kind='listing'`;
          return { ...m, ...p };
        }),
        call("/auth/v1/settings"),
        call("/storage/v1/bucket/piik-photos"),
      ]);
      if (!auth.ok || !storage.ok) throw Error();
      const [settings, bucket] = await Promise.all([
        auth.json(),
        storage.json(),
      ]);
      return Response.json({
        ...authPolicy(settings),
        privateBucket: privateBucket(bucket),
        database: true,
        auth: true,
        storage: true,
        ...summary,
      });
    } catch {
      return Response.json({ ready: false }, { status: 503 });
    }
  }
  if (request.method === "POST" && token === "STATUS_SHA256") {
    try {
      return await inbox(sql, await request.json());
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  // TEST_ONLY
  return new Response(null, { status: 404 });
});
