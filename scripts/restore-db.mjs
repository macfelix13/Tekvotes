// TekVotes restore tool.
//
//   npm run db:restore -- backups/<file>.json.gz                 (dry run: full execute, then ROLLBACK)
//   npm run db:restore -- backups/<file>.json.gz --apply --yes   (commit)
//   add --auth-users to also re-create login accounts (needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY)
//   add --target-url=postgres://... to restore into a different (fresh, already migrated) database
//
// Rows are inserted with ON CONFLICT DO NOTHING, so existing rows are never overwritten.
// Password hashes and 2FA factors are not part of backups: restored users sign in with
// "Forgot password" or a magic link and re-enrol 2FA.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { Client } from "pg";

function loadEnvLocal() {
  const envPath = join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (!m) continue;
    const key = m[1].trim();
    if (!process.env[key]) process.env[key] = m[2].trim().replace(/^["']|["']$/g, "");
  }
}

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const apply = args.includes("--apply");
const confirmed = args.includes("--yes");
const withAuth = args.includes("--auth-users");
const targetArg = args.find((a) => a.startsWith("--target-url="));

async function restoreAuthUsers(users, commit) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("--auth-users needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
    return;
  }
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };

  const existing = new Set();
  for (let page = 1; ; page++) {
    const res = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers });
    if (!res.ok) throw new Error(`listUsers failed (${res.status})`);
    const body = await res.json();
    for (const u of body.users ?? []) existing.add(u.id);
    if ((body.users ?? []).length < 1000) break;
  }

  const missing = users.filter((u) => !existing.has(u.id));
  console.log(`auth.users: ${users.length} in backup, ${missing.length} missing from target.`);
  if (!commit) return;

  let created = 0;
  for (const u of missing) {
    const res = await fetch(`${url}/auth/v1/admin/users`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        id: u.id,
        email: u.email ?? undefined,
        phone: u.phone ?? undefined,
        email_confirm: Boolean(u.email_confirmed_at),
        user_metadata: u.raw_user_meta_data ?? {},
        app_metadata: u.raw_app_meta_data ?? {},
      }),
    });
    if (res.ok) created++;
    else console.warn(`  could not create ${u.email ?? u.id}: ${res.status} ${await res.text().catch(() => "")}`);
  }
  console.log(`auth.users: created ${created} of ${missing.length}.`);
}

async function main() {
  loadEnvLocal();
  if (!file) {
    console.error("Usage: npm run db:restore -- <backup.json.gz> [--apply --yes] [--auth-users] [--target-url=...]");
    process.exit(1);
  }

  const gz = readFileSync(file);
  console.log(`Backup SHA-256: ${createHash("sha256").update(gz).digest("hex")}`);
  const backup = JSON.parse(gunzipSync(gz).toString("utf8"));
  if (!backup?.tables || !backup?.meta) throw new Error("Not a TekVotes backup file.");
  console.log(
    `Backup generated ${backup.meta.generatedAt}: ${backup.meta.totalRows} rows in ${Object.keys(backup.tables).length} tables.`
  );

  const commit = apply && confirmed;
  if (apply && !confirmed) {
    console.error("Refusing to write: add --yes together with --apply.");
    process.exit(1);
  }

  const connectionString = targetArg ? targetArg.split("=").slice(1).join("=") : process.env.SUPABASE_DB_URL;
  if (!connectionString) throw new Error("No database URL (SUPABASE_DB_URL or --target-url=).");
  const host = new URL(connectionString).host;
  console.log(`Target database: ${host}`);
  console.log(commit ? "MODE: APPLY (will commit)" : "MODE: DRY RUN (executes then rolls back)");

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();
  await client.query("begin");

  try {
    await client.query("set local session_replication_role = replica");
    console.log("Foreign-key checks deferred for this restore.");
  } catch {
    console.log("Could not relax FK checks; relying on table order.");
    await client.query("rollback").catch(() => null);
    await client.query("begin");
  }

  const results = [];
  let failed = false;
  for (const [name, rows] of Object.entries(backup.tables)) {
    if (name === "auth.users") continue;
    if (!/^(public|fin)\.[a-z_]+$/.test(name)) {
      console.warn(`Skipping unexpected table name: ${name}`);
      continue;
    }
    if (!Array.isArray(rows) || rows.length === 0) {
      results.push({ name, backup: 0, inserted: 0 });
      continue;
    }
    const [schema, table] = name.split(".");
    await client.query("savepoint t");
    try {
      const res = await client.query(
        `insert into "${schema}"."${table}" overriding system value
         select * from jsonb_populate_recordset(null::"${schema}"."${table}", $1::jsonb)
         on conflict do nothing`,
        [JSON.stringify(rows)]
      );
      await client.query("release savepoint t");
      results.push({ name, backup: rows.length, inserted: res.rowCount ?? 0 });
    } catch (err) {
      await client.query("rollback to savepoint t");
      failed = true;
      results.push({ name, backup: rows.length, inserted: 0, error: err.message });
    }
  }

  if (commit && !failed) {
    await client.query("commit");
    console.log("COMMITTED.");
  } else {
    await client.query("rollback");
    console.log(commit ? "ROLLED BACK (errors above, nothing written)." : "Rolled back (dry run, nothing written).");
  }
  await client.end();

  for (const r of results) {
    console.log(
      `${r.error ? "FAIL" : " ok "}  ${r.name.padEnd(36)} backup=${String(r.backup).padStart(6)} would-insert=${String(r.inserted).padStart(6)}${r.error ? `  ${r.error}` : ""}`
    );
  }

  if (withAuth && Array.isArray(backup.tables["auth.users"])) {
    await restoreAuthUsers(backup.tables["auth.users"], commit && !failed);
  }

  if (failed) process.exit(2);
}

main().catch((err) => {
  console.error("Restore failed:", err.message || err);
  process.exit(1);
});
