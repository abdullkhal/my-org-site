import { TOTP, Secret } from "otpauth";
import postgres from "postgres";
if (!process.env.MIGRATION_URL) process.loadEnvFile(".env.local");
const sql = postgres(process.env.MIGRATION_URL, {
  ssl: process.env.STAGE === "local" ? false : { rejectUnauthorized: true },
});
const mail = process.argv[2];
if (!mail || !process.stdout.isTTY)
  throw Error("Use a private terminal and supply a confirmed account email");
const secret = new Secret({ size: 32 });
await sql.begin(async (q) => {
  const [a] =
    await q`update piik.accounts set mfa=${secret.base32},last_step=0 where email=${mail} and contact_at is not null and not suspended and mfa is null returning id`;
  if (!a) throw Error("Need a confirmed non-admin account");
  await q`delete from piik.sessions where owner=${a.id}`;
  await q`insert into piik.audit(action,subject) values('MFA operator enrolled',${a.id})`;
});
console.log(new TOTP({ issuer: "PIIK", label: mail, secret }).toString());
await sql.end();
