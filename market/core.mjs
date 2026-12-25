import postgres from "postgres";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
export const edge =
  typeof Deno !== "undefined" && !!Deno.env.get("SUPABASE_DB_URL");
export const env = edge
    ? {
        ...Deno.env.toObject(),
        STAGE: "edge",
        DATABASE_URL: Deno.env.get("SUPABASE_DB_URL"),
        AUTH_URL: Deno.env.get("SUPABASE_URL") + "/auth/v1",
        AUTH_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
        ORIGIN:
          Deno.env.get("PIIK_ORIGIN") ||
          "https://piik-v6-staging.maltedlabel64.chatgpt.site",
      }
    : process.env,
  local = env.STAGE === "local",
  origin = env.ORIGIN || "http://127.0.0.1:3000";
export const markets = { KE: "Kenya", ET: "Ethiopia", SO: "Somalia" },
  curr = { KE: "KES", ET: "ETB", SO: "SOS" };
export const policies = "2026-12-24.1";
export const roles = [
  "Seeker",
  "Owner",
  "Landlord",
  "Agent",
  "Agency",
  "Developer",
  "Professional",
];
export const categories = [
  "Apartment",
  "House",
  "Commercial",
  "Land",
  "Development",
];
export const cookie = local ? "piik" : "__Host-piik";
export const token = () => randomBytes(32).toString("base64url");
export const hash = (x) => createHash("sha256").update(x).digest("hex");
export function need(
  ok,
  message = "This action is unavailable.",
  status = 403,
) {
  if (!ok) throw Object.assign(Error(message), { safe: true, status });
}
export const uuid = (x) => z.uuid().parse(x);
export const str = (x, max = 150, min = 1) =>
  z.string().trim().min(min).max(max).parse(x);
export const opt = (x, max) => str(x ?? "", max, 0);
export const one = (x, list) => z.enum(list).parse(x);
export const email = (x) => z.email().max(240).parse(str(x, 240).toLowerCase());
export const amount = (x, required = false) =>
  !required && !x
    ? null
    : z
        .string()
        .regex(/^(0|[1-9]\d{0,11})(\.\d{1,2})?$/)
        .parse(x);
export const db = env.DATABASE_URL
  ? postgres(env.DATABASE_URL, {
      max: edge ? 1 : 6,
      prepare: false,
      connect_timeout: 5,
      idle_timeout: 20,
      ...(edge ? {} : { ssl: local ? false : { rejectUnauthorized: true } }),
      onnotice: () => {},
    })
  : null;
export function transaction(role, user, fn) {
  need(
    db,
    "The marketplace is resting. Tools and guides remain available.",
    503,
  );
  return db.begin(async (q) => {
    if (edge) await q.unsafe("set local role piik_runtime");
    await q.unsafe("set local role " + role);
    await q.unsafe(
      "set local search_path=piik,pg_catalog; set local statement_timeout='6s'",
    );
    if (user)
      await q`select set_config('piik.uid',${user.id},true),set_config('piik.staff',${user.staff ? "yes" : "no"},true)`;
    return fn(q);
  });
}
export const gate = (fn) => transaction("piik_gate", null, fn);
export const data = (user, fn) => transaction("piik_api", user, fn);
export const audit = (q, u, a, id, why = "") =>
  q`insert into audit(actor,action,subject,reason) values(${u?.id || null},${a},${id},${why})`;
export function access(r, verified = false, market = r.user?.market) {
  need(r.user, "Please sign in.", 401);
  need(r.active.includes(market), "Accounts are unavailable in this market.");
  if (verified) need(r.user.contact_at, "Confirm your email in Account first.");
  return r.user;
}
export const action =
  (fn, { verified = false, staff = false } = {}) =>
  async (r, s) => {
    const u = access(r, verified);
    need(!staff || u.staff, "Administrator access required.");
    const target = await data(u, async (q) => {
      if (r.body.once) {
        const result =
          await q`insert into idempotency values(${u.id},${uuid(r.body.once)},now()) on conflict do nothing`;
        need(result.count, "Already submitted.", 409);
      }
      return fn(q, r.body, u, r);
    });
    s.redirect(303, target || "/dashboard");
  };
export const back = (s, path = "/dashboard") => s.redirect(303, path);
export function publicText(text) {
  need(
    !/https?:|www\.|@|\+?\d(?:[\s.-]*\d){7,}|(?:send|wire|pay)\s+(?:a\s+)?deposit|(?:passport|national id)\s*(?:number|no\.)/i.test(
      text,
    ),
    "Remove links, personal details or payment instructions.",
    400,
  );
  return text;
}
export function cleanContact(text) {
  need(
    !/[<>]|https?:|www\./i.test(text),
    "Use a business phone or email only.",
    400,
  );
  return text;
}
export const financial = [
  "depositMonths",
  "advanceMonths",
  "serviceUpfront",
  "goodwill",
  "fees",
  "permits",
  "fitOut",
  "other",
  "service",
  "utilities",
];
export function costs(p) {
  const d = p.details || {},
    rent = Number(p.price),
    ok = p.period === "Monthly" && p.price != null;
  const group = (keys, monthly) => {
    let total = monthly && ok ? Math.round(rent * 100) : 0,
      missing = [];
    if (!ok) missing.push("monthly rent");
    for (const key of keys) {
      if (d[key] == null || d[key] === "" || (!ok && key.endsWith("Months")))
        missing.push(key);
      else
        total += Math.round(
          100 * Number(d[key]) * (key.endsWith("Months") ? rent : 1),
        );
    }
    return { total: total / 100, missing };
  };
  return {
    upfront: group(financial.slice(0, 8), true),
    monthly: group(financial.slice(8), true),
  };
}
export const price = (v, c) =>
  v == null
    ? "Unknown"
    : c + " " + Number(v).toLocaleString("en-KE", { maximumFractionDigits: 2 });
