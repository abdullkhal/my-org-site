// One-off from a trusted operator machine only. Scoped token via environment.
// Never provisions DNS, email routing, zones or billable services.
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
export async function widget(config, send = fetch) {
  const {
    CLOUDFLARE_ACCOUNT_ID: id,
    CLOUDFLARE_API_TOKEN: token,
    ORIGIN: origin,
  } = config;
  if (
    !/^[a-f0-9]{32}$/.test(id) ||
    !token ||
    !/^https:\/\/[a-z0-9.-]+$/.test(origin)
  )
    throw Error("Check the Cloudflare account, token and exact HTTPS origin");
  const host = new URL(origin).hostname;
  const name = "PIIK V6 " + host;
  const base =
    "https://api.cloudflare.com/client/v4/accounts/" +
    id +
    "/challenges/widgets";
  async function request(suffix = "", data) {
    const r = await send(base + suffix, {
      method: data ? "POST" : "GET",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: data && JSON.stringify(data),
    });
    const res = await r.json();
    if (!r.ok || res.success !== true)
      throw Error(
        "Check Turnstile permissions or Free limits. No upgrade attempted.",
      );
    return res;
  }
  const list = await request("?per_page=100");
  if (!Array.isArray(list.result) || list.result_info?.total_pages > 1)
    throw Error("Inspect the widget inventory in the dashboard.");
  const existing = list.result.find((item) => item.name === name);
  const { result: w } = existing
    ? await request("/" + encodeURIComponent(existing.sitekey))
    : await request("", {
        name,
        domains: [host],
        mode: "managed",
        clearance_level: "no_clearance",
      });
  if (
    w.domains?.length !== 1 ||
    w.domains[0] !== host ||
    w.mode !== "managed" ||
    ![w.sitekey, w.secret].every(
      (x) => typeof x === "string" && /^[a-zA-Z0-9_-]{12,256}$/.test(x),
    )
  )
    throw Error("Inspect widget settings privately in Cloudflare");
  return "TURNSTILE_KEY=" + w.sitekey + "\nTURNSTILE_SECRET=" + w.secret + "\n";
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const path = ".private/turnstile.env";
  if (existsSync(path)) throw Error("Protected Turnstile file already exists");
  mkdirSync(".private", { mode: 0o700, recursive: true });
  try {
    const value = await widget(process.env);
    writeFileSync(path, value, { flag: "wx", mode: 0o600 });
    console.log(
      "Managed widget saved in .private/turnstile.env. Store privately and revoke the setup token.",
    );
  } catch {
    console.error(
      "Check account, free widget limits, hostname and Turnstile Edit permission. No credentials printed.",
    );
    process.exitCode = 1;
  }
}
