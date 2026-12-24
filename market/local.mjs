import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { randomBytes, createHmac } from "node:crypto";
const token = () => randomBytes(32).toString("hex");
const test = process.argv.includes("--test");
const offset = test ? 100 : 0;
const file = test ? ".env.test" : ".env.local";
if (!fs.existsSync(file)) {
  const JWT_SECRET = token(),
    DB_PASS = token(),
    APP_PASS = token();
  const enc = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
  const payload =
    enc({ alg: "HS256", typ: "JWT" }) +
    "." +
    enc({
      role: "service_role",
      exp: Math.floor(Date.now() / 1000) + 31536000,
    });
  const key =
    payload +
    "." +
    createHmac("sha256", JWT_SECRET).update(payload).digest("base64url");
  const DB_PORT = 5440 + offset,
    AUTH_PORT = 9999 + offset,
    PORT = 3000 + offset;
  const config = {
    STAGE: "local",
    ORIGIN: "http://127.0.0.1:" + PORT,
    PORT,
    JWT_SECRET,
    DB_PASS,
    APP_PASS,
    DB_PORT,
    AUTH_PORT,
    SMTP_PORT: 1025 + offset,
    MAIL_PORT: 8025 + offset,
    AUTH_URL: "http://127.0.0.1:" + AUTH_PORT,
    AUTH_KEY: key,
    DATABASE_URL:
      "postgres://piik_runtime:" +
      APP_PASS +
      "@127.0.0.1:" +
      DB_PORT +
      "/postgres",
    MIGRATION_URL:
      "postgres://postgres:" + DB_PASS + "@127.0.0.1:" + DB_PORT + "/postgres",
  };
  fs.writeFileSync(
    file,
    Object.entries(config)
      .map(([k, v]) => k + "=" + v)
      .join("\n") + "\n",
    { mode: 0o600 },
  );
}
process.loadEnvFile(file);
const env = { ...process.env };
if (env.STAGE !== "local" || !env.MIGRATION_URL.includes("@127.0.0.1:"))
  throw Error("Local setup only");
const args = fs.existsSync("/var/run/docker.sock")
  ? ["--host=unix:///var/run/docker.sock"]
  : [];
for (const k of [
  "DOCKER_HOST",
  "DOCKER_CONTEXT",
  "DOCKER_TLS",
  "DOCKER_TLS_VERIFY",
  "DOCKER_CERT_PATH",
])
  delete env[k];
const docker = (...cmd) =>
  execFileSync(
    "docker",
    [
      ...args,
      "compose",
      "--env-file",
      file,
      "-p",
      test ? "piik_test" : "piik_local",
      ...cmd,
    ],
    { env, stdio: "inherit" },
  );
docker("up", "-d", "--wait", "db", "mail");
docker(
  "exec",
  "-T",
  "db",
  "psql",
  "-U",
  "postgres",
  "-c",
  "create schema if not exists auth; alter role postgres set search_path to auth, public",
);
docker("up", "-d", "--wait", "auth");
for (let i = 0; i < 40; i++) {
  if (
    await fetch(env.AUTH_URL + "/health")
      .then((r) => r.ok)
      .catch(() => false)
  )
    break;
  if (i === 39) throw Error("Auth unhealthy");
  await new Promise((r) => setTimeout(r, 500));
}
await import("./migrate.mjs");
if (!process.argv.includes("--setup")) await import("./server.mjs");
