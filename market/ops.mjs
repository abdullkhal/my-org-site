import { parse } from "csv-parse/sync";
import { randomUUID } from "node:crypto";
import {
  one,
  access,
  data,
  gate,
  action,
  need,
  audit,
  uuid,
  str,
  amount,
  publicText,
  curr,
  categories,
  hash,
  back,
  env,
  local,
} from "./core.mjs";
import { publish } from "./posts.mjs";
const allowed = local
  ? ["inventory.example.test"]
  : (env.LICENSED_HOSTS || "").split(",").filter(Boolean);
export function checkGrant(row, grants = env.INVENTORY_GRANTS) {
  const host = new URL(row.url).hostname;
  if (local && host === "inventory.example.test" && grants === undefined)
    return;
  let registry;
  try {
    registry = JSON.parse(grants || "[]");
  } catch {}
  need(
    Array.isArray(registry) &&
      registry.some(
        (g) =>
          g?.host === host &&
          g.publisher === row.publisher &&
          g.market === row.market &&
          g.evidence === row.evidence &&
          g.rights === row.rights &&
          /^\d{4}-\d{2}-\d{2}$/.test(g.through) &&
          Number.isFinite(Date.parse(g.through)) &&
          new Date(g.through).toISOString().slice(0, 10) === g.through &&
          g.through >= row.expires,
      ),
    "No matching permission for this source and period.",
    403,
  );
}
const keys =
  "publisher,url,ref,market,rights,evidence,observed,checked,expires,available,city,category,deal,price,currency,period,title".split(
    ",",
  );
export function validate(raw) {
  const input = str(raw, 58000);
  const rows = input.startsWith("[")
    ? JSON.parse(input)
    : parse(input, { columns: true, skip_empty_lines: true, bom: true });
  need(rows.length && rows.length <= 50, "Use 1–50 rows.", 400);
  const seen = new Set();
  return rows.map((row) => {
    need(
      row &&
        typeof row === "object" &&
        Object.keys(row).sort().join() === keys.slice().sort().join(),
      "Check the field names.",
      400,
    );
    for (const v of Object.values(row)) str(v, 250);
    const {
      market,
      city,
      category,
      price,
      currency,
      period,
      deal,
      title,
      publisher,
      ref,
      rights,
      observed,
      checked,
      expires,
    } = row;
    need(
      row.url === row.url.trim() &&
        !/[\s\\]/.test(row.url) &&
        !/%(?:2f|5c|00)/i.test(row.url),
      "Check the source URL.",
      400,
    );
    const url = new URL(row.url);
    need(
      url.protocol === "https:" &&
        allowed.includes(url.hostname) &&
        !url.username &&
        !url.password &&
        !url.port &&
        !url.hash &&
        !url.search &&
        url.pathname !== "/" &&
        !url.pathname.startsWith("//"),
      "Only authorised original advertiser links are accepted.",
      400,
    );
    need(
      rights === "facts-link-only" &&
        row.available === "yes" &&
        /^PERM-[A-Za-z0-9-]{6,60}$/.test(row.evidence),
      "Evidence and availability required.",
      400,
    );
    const day = 86400000,
      today = new Date().toISOString().slice(0, 10);
    for (const d of [observed, checked, expires])
      need(
        Number.isFinite(Date.parse(d)) &&
          new Date(d).toISOString().slice(0, 10) === d,
        "Expected ISO date.",
        400,
      );
    need(
      observed <= checked &&
        checked <= today &&
        +new Date(today) - new Date(observed) <= 14 * day &&
        expires >= today &&
        new Date(expires) - new Date(checked) <= 30 * day,
      "Review dates and availability.",
      400,
    );
    checkGrant(row);
    one(market, Object.keys(curr));
    one(category, categories);
    one(deal, ["Sale", "Rent"]);
    one(currency, [curr[market], "USD"]);
    one(period, deal === "Rent" ? ["Monthly", "Yearly", "Weekly"] : ["Once"]);
    amount(price, true);
    publicText(str(title, 90) + str(city, 60) + str(publisher, 80));
    const duplicate_key = hash(
      (publisher.trim() + "|" + ref.trim()).normalize("NFKC").toLowerCase(),
    );
    need(
      !seen.has(duplicate_key) && !seen.has(url.href),
      "Duplicate reference.",
      409,
    );
    seen.add(duplicate_key);
    seen.add(url.href);
    return {
      source: {
        publisher,
        url: url.href,
        ref,
        market,
        rights,
        evidence: row.evidence,
        observed,
        checked,
        expires,
        available: true,
        duplicate_key,
      },
      post: {
        market,
        city,
        category,
        deal,
        price,
        currency,
        period,
        title,
        kind: "external",
        description:
          "See the original advertiser for details and availability.",
        status: "pending",
      },
    };
  });
}
export async function review(q, raw) {
  const rows = validate(raw);
  for (const { source } of rows)
    need(
      !(
        await q`select from sources where duplicate_key=${source.duplicate_key} or url=${source.url}`
      ).length,
      "A reference is already recorded.",
      409,
    );
  return rows;
}
export function opsRoutes(app) {
  const admin = (fn) => action(fn, { verified: true, staff: true });
  app.post(
    "/import",
    admin(async (q, b, u, r) => {
      need(b.confirm === hash(b.raw), "Preview the batch before confirming.");
      const batch = randomUUID();
      for (const { source, post } of await review(q, b.raw)) {
        access(r, true, source.market);
        const [item] =
          await q`insert into sources ${q({ ...source, batch })} returning id`;
        await q`insert into observations(source,outcome) values(${item.id},'manual rights review')`;
        await q`insert into posts ${q({ ...post, source: item.id })}`;
      }
      await audit(q, u, "Import", batch);
      return "/admin";
    }),
  );
  app.post(
    "/rollback",
    admin(async (q, b, u) => {
      const id = uuid(b.batch);
      await q`update sources set available=false where batch=${id}`;
      await q`update posts set status='archived' where source in(select id from sources where batch=${id})`;
      await audit(q, u, "Withdraw batch", id);
      return "/admin";
    }),
  );
  app.post(
    "/moderate",
    admin(async (q, b, u, r) => {
      const id = uuid(b.id),
        reason = str(b.reason, 220),
        a = one(b.action, [
          "Approve",
          "Reject",
          "Remove",
          "Reopen",
          "Resolve report",
          "Reopen report",
          "Checked",
          "Unable to confirm",
          "Rejected",
        ]);
      if (a.endsWith("report")) {
        need(
          (
            await q`update reports set state=${a.startsWith("Resolve") ? "Resolved" : "Open"},reason=${reason} where id=${id}`
          ).count,
        );
      } else if (["Checked", "Unable to confirm", "Rejected"].includes(a)) {
        const date = new Date(b.expires);
        need(
          date > Date.now() && date - Date.now() < 366 * 86400000,
          "Use an expiry within one year.",
          400,
        );
        need(
          (
            await q`update checks c set decision=${a},reason=${reason},reviewer=me(),decided=now(),expires=${b.expires} from posts p where c.id=${id} and c.post=p.id and c.revision=p.revision and not controls(p.owner,p.org) and c.decision='pending'`
          ).count,
        );
      } else {
        const [p] = await q`select * from posts where id=${id} for update`;
        need(
          p && +b.revision === p.revision,
          "Reload to review the current revision.",
          409,
        );
        access(r, true, p.market);
        if (a === "Approve") {
          need(
            p.status === "pending" &&
              !(await q`select controls(${p.owner},${p.org}) own`)[0].own,
          );
          if (p.source) {
            const [entry] =
              await q`select *,expires::text as valid_until from sources where id=${p.source} and available and expires>=current_date for update`;
            need(
              entry && allowed.includes(new URL(entry.url).hostname),
              "Source permission unavailable.",
            );
            checkGrant({ ...entry, expires: entry.valid_until });
          }
          need(p.source || p.confirmed);
          await q`update posts set reviewed=true where id=${id}`;
          await publish(q, p);
        } else {
          need(
            a === "Remove" ||
              (a === "Reject" && p.status === "pending") ||
              (a === "Reopen" && ["removed", "rejected"].includes(p.status)),
          );
          await q`update posts set status=${a === "Remove" ? "removed" : a === "Reject" ? "rejected" : "pending"} where id=${id}`;
        }
      }
      await audit(q, u, a, id, reason);
      return "/admin";
    }),
  );
  app.post("/suspension", async (r, s) => {
    const u = access(r, true);
    need(u.staff);
    const id = uuid(r.body.id);
    await gate(async (q) => {
      need(
        (
          await q`update accounts set suspended=not suspended where id=${id} and mfa is null`
        ).count,
      );
      await q`delete from sessions where owner=${id}`;
      await audit(q, u, "Toggle suspension", id, str(r.body.reason, 150));
    });
    back(s, "/admin");
  });
}
