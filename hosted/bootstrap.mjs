import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
// Install in the empty dedicated project. No login passwords embedded in migrations.
let sql = `create role piik_api nologin;
create role piik_gate nologin;
create role piik_runtime nologin noinherit;
grant piik_api,piik_gate to piik_runtime;
grant piik_runtime to postgres;
create schema piik_history;
revoke all on schema piik_history from public, anon, authenticated;
create table piik_history.migrations(name text primary key,hash text);`;
for (const file of readdirSync("market/sql")
  .filter((f) => /^00[1-5]\.sql$/.test(f))
  .sort()) {
  const src = readFileSync("market/sql/" + file, "utf8");
  sql +=
    "\n" +
    src +
    "\ninsert into piik_history.migrations values('" +
    file +
    "','" +
    createHash("sha256").update(src).digest("hex") +
    "');";
}
console.log(sql);
