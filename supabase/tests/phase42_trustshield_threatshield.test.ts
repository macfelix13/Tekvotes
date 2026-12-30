import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";

const U = {
  superAdmin: "00000000-0000-0000-0000-0000000000a1",
  aliceOwner: "00000000-0000-0000-0000-0000000000b1",
};

let db: PGlite;
let orgId: string;
let eventId: string;
let categoryEntryId: string;
let voterId: string;

const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []): Promise<T[]> =>
  (await db.query<T>(sql, p)).rows;

beforeAll(async () => {
  db = new PGlite({ extensions: { citext } });
  await db.exec(`create extension if not exists citext;`);
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key,
      email text,
      raw_user_meta_data jsonb default '{}'::jsonb
    );
    create or replace function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    grant execute on function auth.uid() to anon, authenticated, service_role;
  `);

  const dir = join(__dirname, "..", "migrations");
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }

  for (const [id, email] of [
    [U.superAdmin, "sa@tekvotes.test"],
    [U.aliceOwner, "alice@tekvotes.test"],
  ]) {
    await q(`insert into auth.users (id, email) values ($1, $2)`, [id, email]);
  }
  await q(`select public.app_bootstrap_super_admin('sa@tekvotes.test')`);

  const appRows = await q<{ id: string }>(
    `insert into public.organization_applications (applicant_user_id, applicant_name, applicant_email, org_name)
     values ($1, 'Alice', 'alice@tekvotes.test', 'Shield Test Org') returning id`,
    [U.aliceOwner]
  );
  const orgRows = await q<{ id: string }>(
    `select public.app_approve_org_application($1, $2, 'shield-test-org') as id`,
    [appRows[0].id, U.superAdmin]
  );
  orgId = orgRows[0].id;

  const evRows = await q<{ id: string }>(
    `insert into public.events (organization_id, slug, public_code, name, publication_status, created_by)
     values ($1, 'shield-ev', 'SHLD26', 'Shield Event', 'published', $2) returning id`,
    [orgId, U.aliceOwner]
  );
  eventId = evRows[0].id;

  const catRows = await q<{ id: string }>(
    `insert into public.event_categories (event_id, organization_id, name, slug, unit_price_minor)
     values ($1, $2, 'Main', 'main', 100) returning id`,
    [eventId, orgId]
  );
  const conRows = await q<{ id: string }>(
    `insert into public.contestants (organization_id, display_name, created_by)
     values ($1, 'Ama Shield', $2) returning id`,
    [orgId, U.aliceOwner]
  );
  const entRows = await q<{ id: string }>(
    `insert into public.contestant_entries (event_id, organization_id, contestant_id, contestant_number, public_code, registered_by)
     values ($1, $2, $3, 1, 'SH-01', $4) returning id`,
    [eventId, orgId, conRows[0].id, U.aliceOwner]
  );
  const ceRows = await q<{ id: string }>(
    `insert into public.category_entries (event_id, organization_id, category_id, entry_id)
     values ($1, $2, $3, $4) returning id`,
    [eventId, orgId, catRows[0].id, entRows[0].id]
  );
  categoryEntryId = ceRows[0].id;

  await q(`select public.app_submit_event_for_approval($1, $2, $3)`, [U.aliceOwner, eventId, orgId]);
  await q(`select public.app_review_event_approval($1, $2, 'approved')`, [U.superAdmin, eventId]);
  await q(`update public.events set voting_status = 'active' where id = $1`, [eventId]);

  const vRows = await q<{ id: string }>(
    `insert into public.voters (phone_e164) values ('+233240009999') returning id`
  );
  voterId = vRows[0].id;
});

describe("Phase 42: TrustShield & ThreatShield Security Suite", () => {
  it("revokes all anon/authenticated access from TrustShield & ThreatShield tables and RPCs", async () => {
    const [privs] = await q<{
      anon_block: boolean;
      auth_block: boolean;
      anon_verify: boolean;
      auth_verify: boolean;
      anon_tbl: boolean;
      auth_tbl: boolean;
    }>(`
      select
        has_function_privilege('anon', 'public.app_is_target_blocked(text, text, text)', 'EXECUTE') as anon_block,
        has_function_privilege('authenticated', 'public.app_is_target_blocked(text, text, text)', 'EXECUTE') as auth_block,
        has_function_privilege('anon', 'public.app_verify_trustshield_integrity()', 'EXECUTE') as anon_verify,
        has_function_privilege('authenticated', 'public.app_verify_trustshield_integrity()', 'EXECUTE') as auth_verify,
        has_table_privilege('anon', 'public.security_threat_events', 'SELECT') as anon_tbl,
        has_table_privilege('authenticated', 'public.security_blocklist', 'SELECT') as auth_tbl
    `);

    expect(privs.anon_block).toBe(false);
    expect(privs.auth_block).toBe(false);
    expect(privs.anon_verify).toBe(false);
    expect(privs.auth_verify).toBe(false);
    expect(privs.anon_tbl).toBe(false);
    expect(privs.auth_tbl).toBe(false);
  });

  it("enforces ThreatShield blocklist matches and automatically ignores expired blocks", async () => {
    await q(
      `insert into public.security_blocklist (target_type, target_value, reason, source, expires_at, active)
       values
         ('ip', '198.51.100.77', 'Honeypot bot flood', 'auto', now() + interval '2 hours', true),
         ('email', 'expired-bot@example.com', 'Old block', 'auto', now() - interval '1 minute', true)`
    );

    const [activeHit] = await q<{ res: { blocked: boolean; targetType: string } }>(
      `select public.app_is_target_blocked('198.51.100.77', null, null) as res`
    );
    expect(activeHit.res.blocked).toBe(true);
    expect(activeHit.res.targetType).toBe("ip");

    const [expiredHit] = await q<{ res: { blocked: boolean } }>(
      `select public.app_is_target_blocked(null, null, 'EXPIRED-BOT@example.com') as res`
    );
    expect(expiredHit.res.blocked).toBe(false);
  });

  it("passes TrustShield verification on clean ledger data and detects vote-tally tampering immediately", async () => {
    const [o] = await q<{ id: string }>(
      `select public.app_create_voting_order($1, $2, 'custom', null, 500, 10) as id`,
      [voterId, categoryEntryId]
    );
    await q(
      `select public.app_process_payment_success($1, 'ps_shield_ok', 10, 'mobile_money', '{}'::jsonb)`,
      [o.id]
    );

    const [cleanRes] = await q<{ rep: { checkedAt: string; allPassed: boolean; metrics: { totalLedgerVotes: number }; checks: unknown[] } }>(
      `select public.app_verify_trustshield_integrity() as rep`
    );
    expect(cleanRes.rep.allPassed).toBe(true);
    expect(cleanRes.rep.metrics.totalLedgerVotes).toBe(5);

    const digest = `sha256:${createHash("sha256").update(JSON.stringify(cleanRes.rep)).digest("hex")}`;
    expect(digest.startsWith("sha256:")).toBe(true);

    // Simulate direct DB vote tampering (altering tally without a matching vote_ledger entry)
    await q(
      `update public.category_entry_tallies set total_votes = total_votes + 999 where category_entry_id = $1`,
      [categoryEntryId]
    );

    const [tamperedRes] = await q<{ rep: { allPassed: boolean; checks: Array<{ id: string; passed: boolean; anomalies: number }> } }>(
      `select public.app_verify_trustshield_integrity() as rep`
    );
    expect(tamperedRes.rep.allPassed).toBe(false);
    const parityCheck = tamperedRes.rep.checks.find((c) => c.id === "vote_ledger_tally_parity");
    expect(parityCheck?.passed).toBe(false);
    expect(parityCheck?.anomalies).toBe(1);
  });
});
