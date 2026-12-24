import postgres from "postgres";
import fs from "node:fs";
import { createHash } from "node:crypto";
const { STAGE, MIGRATION_URL, APP_PASS } = process.env;
if (!MIGRATION_URL || !/^[A-Za-z0-9_-]{32,128}$/.test(APP_PASS))
  throw Error("Set migration connection and random APP_PASS");
const sql = postgres(MIGRATION_URL, {
  ssl: STAGE === "local" ? false : { rejectUnauthorized: true },
  max: 1,
  onnotice: () => {},
});
try {
  await sql.begin(async (q) => {
    await q`select pg_advisory_xact_lock(220099)`;
    for (const role of ["piik_api", "piik_gate", "piik_runtime"]) {
      if (!(await q`select from pg_roles where rolname=${role}`).length)
        await q.unsafe(
          "create role " +
            role +
            (role === "piik_runtime"
              ? " login noinherit password '" + APP_PASS + "'"
              : " nologin"),
        );
    }
    await q.unsafe("grant piik_api,piik_gate to piik_runtime");
    await q.unsafe(
      "create schema if not exists piik_history;create table if not exists piik_history.migrations(name text primary key,hash text)",
    );
    for (const file of fs
      .readdirSync("market/sql")
      .filter((f) => f.endsWith(".sql"))
      .sort()) {
      const src = fs.readFileSync("market/sql/" + file, "utf8"),
        hash = createHash("sha256").update(src).digest("hex");
      const [prior] =
        await q`select hash from piik_history.migrations where name=${file}`;
      if (prior && prior.hash !== hash)
        throw Error("Immutable migration changed " + file);
      if (!prior) {
        await q.unsafe(src);
        await q`insert into piik_history.migrations values(${file},${hash})`;
        console.log("Applied", file);
      }
    }
    if (STAGE === "local" && MIGRATION_URL.includes("@127.0.0.1:"))
      await q`update piik.markets set active=true,community=true`;
  });
} finally {
  await sql.end();
}
