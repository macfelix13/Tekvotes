import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { Client } from "pg";

const TABLES = [
  "public.profiles",
  "public.platform_staff",
  "public.platform_settings",
  "public.platform_cms_settings",
  "public.platform_marquee_items",
  "public.organization_applications",
  "public.organizations",
  "public.organization_members",
  "public.role_assignments",
  "public.events",
  "public.branding_settings",
  "public.event_categories",
  "public.vote_packages",
  "public.contestants",
  "public.contestant_media",
  "public.contestant_social_links",
  "public.contestant_entries",
  "public.category_entries",
  "public.category_entry_tallies",
  "public.voters",
  "public.voting_orders",
  "public.vote_ledger",
  "public.event_ticket_tiers",
  "public.ticket_orders",
  "public.issued_tickets",
  "public.event_nominations",
  "public.event_gallery_media",
  "public.judges",
  "public.judging_criteria",
  "public.judging_assignments",
  "public.judging_submissions",
  "public.judging_scores",
  "public.result_calculations",
  "public.results",
  "public.result_publications",
  "public.audit_logs",
  "fin.financial_accounts",
  "fin.commission_rules",
  "fin.commission_entries",
  "fin.payment_transactions",
  "fin.ledger_journals",
  "fin.ledger_entries",
  "fin.settlement_destinations",
  "fin.settlement_requests",
  "fin.settlement_request_items",
  "fin.settlement_approvals",
  "fin.settlements",
  "fin.refunds",
];

function loadEnvLocalIfNeeded() {
  if (process.env.SUPABASE_DB_URL) return;
  const envPath = join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (!m) continue;
    const key = m[1].trim();
    const val = m[2].trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function run() {
  loadEnvLocalIfNeeded();
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) {
    console.error("ERROR: SUPABASE_DB_URL is not set in environment or .env.local.");
    process.exit(1);
  }

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  console.log("Connecting to TekVotes Supabase PostgreSQL database...");
  await client.connect();

  const generatedAt = new Date().toISOString();
  const stamp = generatedAt.replace(/[:.]/g, "-").slice(0, 19);
  const tables = {};
  const rowCountsByTable = {};
  let totalRows = 0;

  for (const tbl of TABLES) {
    const res = await client.query(
      "select public.app_export_backup_table($1, 0, 10000) as rows",
      [tbl]
    );
    const rows = Array.isArray(res.rows[0]?.rows) ? res.rows[0].rows : [];
    tables[tbl] = rows;
    rowCountsByTable[tbl] = rows.length;
    totalRows += rows.length;
  }

  // Login accounts only (no password hashes)
  const authRes = await client.query(
    "select id, email, phone, created_at, email_confirmed_at, last_sign_in_at, raw_user_meta_data, raw_app_meta_data from auth.users order by created_at"
  );
  tables["auth.users"] = authRes.rows;
  rowCountsByTable["auth.users"] = authRes.rows.length;
  totalRows += authRes.rows.length;

  await client.end();

  const jsonBuffer = Buffer.from(
    JSON.stringify({
      meta: {
        platform: "TekVotes Ghana",
        formatVersion: "1.0",
        generatedAt,
        tableCount: TABLES.length + 1,
        totalRows,
        rowCountsByTable,
      },
      tables,
    }),
    "utf8"
  );

  const gzipBuffer = gzipSync(jsonBuffer, { level: 9 });
  const sha256 = createHash("sha256").update(gzipBuffer).digest("hex");

  const backupsDir = join(process.cwd(), "backups");
  mkdirSync(backupsDir, { recursive: true });

  const filename = `tekvotes-backup-${stamp}Z.json.gz`;
  const outPath = join(backupsDir, filename);
  writeFileSync(outPath, gzipBuffer);

  console.log(`[BACKUP COMPLETE] ${outPath}`);
  console.log(
    `Tables: ${TABLES.length + 1} (incl. auth.users) | Rows: ${totalRows.toLocaleString()} | Size: ${(
      gzipBuffer.byteLength / 1024
    ).toFixed(1)} KB | SHA-256: ${sha256}`
  );
}

run().catch((err) => {
  console.error("Backup failed:", err.message || err);
  process.exit(1);
});
