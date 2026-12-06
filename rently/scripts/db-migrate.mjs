// Applies supabase/migrations/*.sql in order and records them in supabase_migrations.schema_migrations
// (the same table the Supabase CLI uses, so `supabase db push` stays compatible later).
import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { config } from "dotenv";

config({ path: ".env.local" });

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set (see .env.example).");
  process.exit(1);
}

const dir = join(process.cwd(), "supabase", "migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

const client = new pg.Client({ connectionString: url });
await client.connect();
await client.query(`
  create schema if not exists supabase_migrations;
  create table if not exists supabase_migrations.schema_migrations (
    version text primary key, name text, statements text[]
  );
`);
const { rows } = await client.query("select version from supabase_migrations.schema_migrations");
const applied = new Set(rows.map((r) => r.version));

for (const file of files) {
  const [version, ...rest] = file.replace(/\.sql$/, "").split("_");
  if (applied.has(version)) continue;
  const sql = readFileSync(join(dir, file), "utf8");
  process.stdout.write(`Applying ${file} ... `);
  try {
    await client.query("begin");
    await client.query(sql);
    await client.query(
      "insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3)",
      [version, rest.join("_"), [sql]],
    );
    await client.query("commit");
    console.log("ok");
  } catch (err) {
    await client.query("rollback");
    console.log("FAILED");
    console.error(err.message);
    if (err.position) {
      const pos = Number(err.position);
      console.error("Near:", sql.slice(Math.max(0, pos - 160), pos + 80));
    }
    await client.end();
    process.exit(1);
  }
}

// PostgREST caches the schema; ask it to reload after migrations.
await client.query("notify pgrst, 'reload schema'");
await client.end();
console.log("Migrations up to date.");
