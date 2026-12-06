// Generates infra/supabase/.env with fresh local secrets and prints the values for rently/.env.local.
// Local development only. Never reuse these values in production.
import { createHmac, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, ".env");
const force = process.argv.includes("--force");

if (existsSync(target) && !force) {
  console.log("infra/supabase/.env already exists (use --force to regenerate).");
  process.exit(0);
}

const b64url = (input) => Buffer.from(input).toString("base64url");
const secret = (bytes = 32) => randomBytes(bytes).toString("hex");

function signJwt(payload, jwtSecret) {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac("sha256", jwtSecret).update(`${header}.${body}`).digest("base64url");
  return `${header}.${body}.${sig}`;
}

const jwtSecret = secret(32);
const iat = Math.floor(Date.now() / 1000);
const exp = iat + 60 * 60 * 24 * 365 * 5;
const anonKey = signJwt({ role: "anon", iss: "supabase", iat, exp }, jwtSecret);
const serviceKey = signJwt({ role: "service_role", iss: "supabase", iat, exp }, jwtSecret);
const postgresPassword = secret(16);

const overrides = {
  POSTGRES_PASSWORD: postgresPassword,
  JWT_SECRET: jwtSecret,
  ANON_KEY: anonKey,
  SERVICE_ROLE_KEY: serviceKey,
  DASHBOARD_PASSWORD: secret(12),
  SECRET_KEY_BASE: secret(32),
  VAULT_ENC_KEY: secret(16),
  PG_META_CRYPTO_KEY: secret(16),
  LOGFLARE_PUBLIC_ACCESS_TOKEN: secret(16),
  LOGFLARE_PRIVATE_ACCESS_TOKEN: secret(16),
  S3_PROTOCOL_ACCESS_KEY_ID: secret(16),
  S3_PROTOCOL_ACCESS_KEY_SECRET: secret(32),
  SITE_URL: "http://localhost:3000",
  ADDITIONAL_REDIRECT_URLS: "http://localhost:3000/**",
  ENABLE_PHONE_SIGNUP: "false",
  ENABLE_EMAIL_AUTOCONFIRM: "false",
  SMTP_HOST: "supabase-mail",
  SMTP_PORT: "2500",
  SMTP_ADMIN_EMAIL: "no-reply@rently.local",
  SMTP_SENDER_NAME: "Rently (local)",
  OPENAI_API_KEY: "",
  STUDIO_DEFAULT_ORGANIZATION: "Rently",
  STUDIO_DEFAULT_PROJECT: "Rently Local",
};

const lines = readFileSync(join(here, ".env.example"), "utf8").split(/\r?\n/);
const out = lines.map((line) => {
  const m = /^([A-Z0-9_]+)=/.exec(line);
  if (m && m[1] in overrides) return `${m[1]}=${overrides[m[1]]}`;
  return line;
});
writeFileSync(target, out.join("\n"));

console.log("Wrote infra/supabase/.env\n");
console.log("Add these to rently/.env.local:\n");
console.log(`NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:8000`);
console.log(`NEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}`);
console.log(`SUPABASE_SERVICE_ROLE_KEY=${serviceKey}`);
console.log(`DATABASE_URL=postgresql://postgres:${postgresPassword}@127.0.0.1:15432/postgres`);
