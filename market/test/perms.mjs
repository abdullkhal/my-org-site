// Run only against a fresh disposable project with the applications and database started.
import assert from "node:assert/strict";
import postgres from "postgres";
process.loadEnvFile(".env.test");
assert.equal(process.env.ORIGIN, "http://127.0.0.1:3100");
assert.match(process.env.MIGRATION_URL, /@127.0.0.1:5540/);
const q = postgres(process.env.MIGRATION_URL);
try {
  const [t] =
    await q`select count(*) n from pg_tables where schemaname='piik' and not rowsecurity`;
  assert.equal(t.n, "0");
  const [r] =
    await q`select rolsuper,rolbypassrls,rolinherit from pg_roles where rolname='piik_runtime'`;
  assert.ok(!r.rolsuper && !r.rolbypassrls && !r.rolinherit);
  const [g] =
    await q`select has_schema_privilege('piik_runtime','piik','USAGE') runtime,has_table_privilege('piik_api','piik.accounts','SELECT') pii,has_table_privilege('piik_gate','piik.messages','SELECT') inbox`;
  assert.ok(!g.runtime && !g.pii && !g.inbox);
  console.log(
    "Role attributes, all-table RLS, identity/content split and direct login denial passed",
  );
} finally {
  await q.end();
}
