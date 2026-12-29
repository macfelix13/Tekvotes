import { PGlite } from "@electric-sql/pglite";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { resolveGoogleMapsConfig, isValidMapInput } from "../../src/lib/maps";
import { calculateProcessingFeeMinor, calculatePromoDiscountMinor } from "../../src/lib/pricing";
import { sanitizeRelativeRedirect, isAllowedMediaFetchUrl } from "../../src/lib/security";

const U = {
  superAdmin: "00000000-0000-0000-0000-0000000000a1",
  aliceOwner: "00000000-0000-0000-0000-0000000000b1",
  bobAttacker: "00000000-0000-0000-0000-0000000000c1",
};

let db: PGlite;
let orgId: string;
let eventId: string;
let draftEventId: string;
let categoryId: string;
let categoryEntryId: string;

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
    [U.bobAttacker, "bob@tekvotes.test"],
  ]) {
    await q(`insert into auth.users (id, email) values ($1, $2)`, [id, email]);
  }
  await q(`select public.app_bootstrap_super_admin('sa@tekvotes.test')`);

  const appRows = await q<{ id: string }>(
    `insert into public.organization_applications (applicant_user_id, applicant_name, applicant_email, org_name)
     values ($1, 'Alice', 'alice@tekvotes.test', 'Royal Events GH') returning id`,
    [U.aliceOwner]
  );
  const orgRows = await q<{ id: string }>(
    `select public.app_approve_org_application($1, $2, 'royal-events-gh') as id`,
    [appRows[0].id, U.superAdmin]
  );
  orgId = orgRows[0].id;

  const evRows = await q<{ id: string }>(
    `insert into public.events (organization_id, slug, public_code, name, publication_status, created_by)
     values ($1, 'peak-finale-26', 'PEAK26', 'Peak Finale 2026', 'published', $2) returning id`,
    [orgId, U.aliceOwner]
  );
  eventId = evRows[0].id;

  const draftEvRows = await q<{ id: string }>(
    `insert into public.events (organization_id, slug, public_code, name, publication_status, created_by)
     values ($1, 'secret-draft-ev', 'SECR26', 'Secret Draft Event', 'unpublished', $2) returning id`,
    [orgId, U.aliceOwner]
  );
  draftEventId = draftEvRows[0].id;

  const catRows = await q<{ id: string }>(
    `insert into public.event_categories (event_id, organization_id, name, slug, unit_price_minor)
     values ($1, $2, 'Artiste of the Year', 'artiste-of-the-year', 100) returning id`,
    [eventId, orgId]
  );
  categoryId = catRows[0].id;

  const conRows = await q<{ id: string }>(
    `insert into public.contestants (organization_id, display_name, created_by)
     values ($1, 'Kwame Star', $2) returning id`,
    [orgId, U.aliceOwner]
  );
  const entRows = await q<{ id: string }>(
    `insert into public.contestant_entries (event_id, organization_id, contestant_id, contestant_number, public_code, registered_by)
     values ($1, $2, $3, 1, 'PK-01', $4) returning id`,
    [eventId, orgId, conRows[0].id, U.aliceOwner]
  );
  const ceRows = await q<{ id: string }>(
    `insert into public.category_entries (event_id, organization_id, category_id, entry_id)
     values ($1, $2, $3, $4) returning id`,
    [eventId, orgId, categoryId, entRows[0].id]
  );
  categoryEntryId = ceRows[0].id;

  await q(`select public.app_submit_event_for_approval($1, $2, $3)`, [U.aliceOwner, eventId, orgId]);
  await q(`select public.app_review_event_approval($1, $2, 'approved')`, [U.superAdmin, eventId]);
  await q(`update public.events set voting_status = 'active' where id = $1`, [eventId]);
});

describe("Phase 41: Adversarial QA, Privilege Lockdown & Late/Peak-Hour Surge Stress Tests", () => {
  it("blocks anon and authenticated users from executing service-only SECURITY DEFINER RPCs", async () => {
    const [privs] = await q<{
      anon_ticket: boolean;
      auth_ticket: boolean;
      anon_delete: boolean;
      auth_delete: boolean;
      anon_fin_acc: boolean;
      auth_fin_acc: boolean;
      anon_calc: boolean;
      anon_judge: boolean;
    }>(`
      select
        has_function_privilege('anon', 'public.app_process_ticket_payment_success(uuid, text, bigint, text, jsonb)', 'EXECUTE') as anon_ticket,
        has_function_privilege('authenticated', 'public.app_process_ticket_payment_success(uuid, text, bigint, text, jsonb)', 'EXECUTE') as auth_ticket,
        has_function_privilege('anon', 'public.app_super_admin_delete_event(uuid, uuid, text)', 'EXECUTE') as anon_delete,
        has_function_privilege('authenticated', 'public.app_super_admin_delete_event(uuid, uuid, text)', 'EXECUTE') as auth_delete,
        has_function_privilege('anon', 'fin.get_or_create_account(text, fin.account_type, text, text, uuid, character)', 'EXECUTE') as anon_fin_acc,
        has_function_privilege('authenticated', 'fin.get_or_create_account(text, fin.account_type, text, text, uuid, character)', 'EXECUTE') as auth_fin_acc,
        has_function_privilege('anon', 'public.app_calculate_category_results(uuid, uuid)', 'EXECUTE') as anon_calc,
        has_function_privilege('anon', 'public.app_submit_judging_scores(uuid, uuid, jsonb)', 'EXECUTE') as anon_judge
    `);

    expect(privs.anon_ticket).toBe(false);
    expect(privs.auth_ticket).toBe(false);
    expect(privs.anon_delete).toBe(false);
    expect(privs.auth_delete).toBe(false);
    expect(privs.anon_fin_acc).toBe(false);
    expect(privs.auth_fin_acc).toBe(false);
    expect(privs.anon_calc).toBe(false);
    expect(privs.anon_judge).toBe(false);
  });

  it("prevents anon users from reading unpublished/draft event ticket tiers, gallery media, or branding", async () => {
    await q(
      `insert into public.event_ticket_tiers (event_id, organization_id, name, price_minor, currency, capacity, created_by)
       values ($1, $2, 'Secret Draft VIP', 50000, 'GHS', 50, $3)`,
      [draftEventId, orgId, U.aliceOwner]
    );
    await q(
      `insert into public.event_gallery_media (event_id, organization_id, image_url, caption)
       values ($1, $2, 'https://example.com/secret.jpg', 'Secret')`,
      [draftEventId, orgId]
    );

    await db.exec(`begin; set local role anon;`);
    let leakedTiers: unknown[] = [];
    let leakedGallery: unknown[] = [];
    try {
      leakedTiers = await q(`select id from public.event_ticket_tiers where event_id = $1`, [draftEventId]);
      leakedGallery = await q(`select id from public.event_gallery_media where event_id = $1`, [draftEventId]);
    } finally {
      await db.exec(`rollback;`);
    }

    expect(leakedTiers).toHaveLength(0);
    expect(leakedGallery).toHaveLength(0);

    // category_entry_tallies has zero table privilege for anon (hard permission denied)
    await db.exec(`begin; set local role anon;`);
    try {
      await expect(q(`select category_entry_id from public.category_entry_tallies`)).rejects.toThrow(
        /permission denied/i
      );
    } finally {
      await db.exec(`rollback;`);
    }
  });

  it("survives a late peak-hour 80-voter stampede + exact 180s grace-window cliff without lost votes or post-close corruption", async () => {
    // 1. Peak-hour burst: 80 concurrent vote orders (varying vote bundles) hitting the SAME hot contestant
    const voters = await Promise.all(
      Array.from({ length: 80 }, (_, idx) =>
        q<{ id: string }>(
          `insert into public.voters (phone_e164) values ($1) returning id`,
          [`+2332499${String(idx).padStart(5, "0")}`]
        ).then((r) => r[0].id)
      )
    );

    const voteCounts = voters.map((_, i) => (i % 5) + 1); // 1..5 votes each -> sum = 80 * 3 = 240 votes
    const expectedOpenVotes = voteCounts.reduce((a, b) => a + b, 0);

    const orderIds = await Promise.all(
      voters.map((vid, idx) => {
        const baseMinor = voteCounts[idx] * 100;
        const surcharge = calculateProcessingFeeMinor(baseMinor);
        return q<{ id: string }>(
          `select public.app_create_voting_order($1, $2, 'custom', null, $3, $4) as id`,
          [vid, categoryEntryId, baseMinor, surcharge]
        ).then((r) => r[0].id);
      })
    );

    // Fire concurrent settlements INCLUDING intentional duplicate replay on the first 10 orders
    const settlementCalls = [
      ...orderIds.map((oid, idx) =>
        q<{ ok: boolean }>(
          `select public.app_process_payment_success($1, $2, 4, 'mobile_money', '{}'::jsonb) as ok`,
          [oid, `ps_peak_${idx}`]
        )
      ),
      ...orderIds.slice(0, 10).map((oid, idx) =>
        q<{ ok: boolean }>(
          `select public.app_process_payment_success($1, $2, 4, 'mobile_money', '{}'::jsonb) as ok`,
          [oid, `ps_peak_${idx}`]
        )
      ),
    ];

    const results = await Promise.all(settlementCalls);
    expect(results.every((r) => r[0].ok === true)).toBe(true);

    // Verify 100% ledger-to-tally integrity (zero lost updates, zero double credits!)
    const [ledgerSum] = await q<{ sum_votes: string; cnt: string }>(
      `select coalesce(sum(votes), 0)::text as sum_votes, count(*)::text as cnt
       from public.vote_ledger where category_entry_id = $1`,
      [categoryEntryId]
    );
    const [tallyRow] = await q<{ total_votes: string }>(
      `select total_votes::text from public.category_entry_tallies where category_entry_id = $1`,
      [categoryEntryId]
    );

    expect(Number(ledgerSum.cnt)).toBe(80);
    expect(Number(ledgerSum.sum_votes)).toBe(expectedOpenVotes);
    expect(Number(tallyRow.total_votes)).toBe(expectedOpenVotes);

    // 2. Late-night deadline cliff:
    // Create 2 last-second orders BEFORE voting_closes_at:
    // - graceOrder settles 120s AFTER close (inside 180s ND-01 grace window -> MUST CREDIT)
    // - tooLateOrder settles 185s AFTER close (outside 180s ND-01 grace window -> MUST BE paid_uncredited, NOT CREDITED)
    const [graceOrd] = await q<{ id: string }>(
      `select public.app_create_voting_order($1, $2, 'custom', null, 1000, 20) as id`,
      [voters[0], categoryEntryId]
    );
    const [tooLateOrd] = await q<{ id: string }>(
      `select public.app_create_voting_order($1, $2, 'custom', null, 2500, 49) as id`,
      [voters[1], categoryEntryId]
    );

    // Simulate close at T = now() - 120s (and orders created at T - 5s = now() - 125s)
    await q(
      `update public.events
       set voting_status = 'closed',
           voting_closes_at = now() - interval '120 seconds'
       where id = $1`,
      [eventId]
    );
    await q(
      `update public.voting_orders
       set created_at = now() - interval '125 seconds'
       where id = any($1::uuid[])`,
      [[graceOrd.id, tooLateOrd.id]]
    );

    // Order arriving at T+120s (within 180s grace) -> credits +10 votes
    const [graceRes] = await q<{ ok: boolean }>(
      `select public.app_process_payment_success($1, 'ps_grace_120s', 15, 'mobile_money', '{}'::jsonb) as ok`,
      [graceOrd.id]
    );
    expect(graceRes.ok).toBe(true);

    // Now advance close timestamp to T = now() - 185s (order created at now() - 190s -> 185s past close, outside 180s grace!)
    await q(
      `update public.events
       set voting_closes_at = now() - interval '185 seconds'
       where id = $1`,
      [eventId]
    );
    await q(
      `update public.voting_orders
       set created_at = now() - interval '190 seconds'
       where id = $1`,
      [tooLateOrd.id]
    );

    const [lateRes] = await q<{ ok: boolean }>(
      `select public.app_process_payment_success($1, 'ps_late_185s', 30, 'mobile_money', '{}'::jsonb) as ok`,
      [tooLateOrd.id]
    );
    expect(lateRes.ok).toBe(false);

    const [lateOrdRow] = await q<{ status: string }>(
      `select status::text from public.voting_orders where id = $1`,
      [tooLateOrd.id]
    );
    expect(lateOrdRow.status).toBe("paid_uncredited");

    // New vote attempt after close must immediately reject
    await expect(
      q(`select public.app_create_voting_order($1, $2, 'custom', null, 500, 10)`, [
        voters[2],
        categoryEntryId,
      ])
    ).rejects.toThrow();

    // Final tally must equal expectedOpenVotes + 10 (grace), NEVER including the +25 tooLateOrder!
    const [finalTally] = await q<{ total_votes: string }>(
      `select total_votes::text from public.category_entry_tallies where category_entry_id = $1`,
      [categoryEntryId]
    );
    expect(Number(finalTally.total_votes)).toBe(expectedOpenVotes + 10);
  });

  it("enforces strict capacity & promo max_uses caps under a 25-buyer flash-sale stampede and survives high provider fees", async () => {
    const [tier] = await q<{ id: string }>(
      `insert into public.event_ticket_tiers (event_id, organization_id, name, price_minor, currency, capacity, max_per_order, created_by)
       values ($1, $2, 'Flash VIP Table', 5000, 'GHS', 5, 2, $3) returning id`,
      [eventId, orgId, U.aliceOwner]
    );

    const [promo] = await q<{ id: string }>(
      `insert into public.event_promo_codes (organization_id, event_id, code, discount_type, discount_value, max_uses, active)
       values ($1, $2, 'VIPCOMP100', 'percent', 100, 3, true) returning id`,
      [orgId, eventId]
    );

    // 25 concurrent buyers all trying to claim a 100%-OFF complimentary ticket on a max_uses=3 promo & capacity=5 tier!
    const compOrders = await Promise.all(
      Array.from({ length: 25 }, (_, i) =>
        q<{ id: string }>(
          `insert into public.ticket_orders (
             reference, organization_id, event_id, tier_id, buyer_name, buyer_email,
             quantity, unit_price_minor, base_amount_minor, surcharge_minor, total_amount_minor,
             promo_code_id, promo_code, discount_minor, currency, commission_bps, status
           ) values (
             $1, $2, $3, $4, $5, $6,
             1, 5000, 0, 0, 0,
             $7, 'VIPCOMP100', 5000, 'GHS', 1000, 'payment_initiated'
           ) returning id`,
          [
            `TT-261229-FLSH${String(i).padStart(2, "0")}`,
            orgId,
            eventId,
            tier.id,
            `Buyer ${i}`,
            `buyer${i}@tekvotes.test`,
            promo.id,
          ]
        ).then((r) => r[0].id)
      )
    );

    const outcomes = await Promise.allSettled(
      compOrders.map((oid, i) =>
        q(`select public.app_process_ticket_payment_success($1, $2, 0, 'promo_comp', '{}'::jsonb)`, [
          oid,
          `PROMO-FLSH-${i}`,
        ])
      )
    );

    const succeeded = outcomes.filter((o) => o.status === "fulfilled").length;
    const rejected = outcomes.filter((o) => o.status === "rejected").length;
    expect(succeeded).toBe(3); // Strictly capped at promo.max_uses = 3!
    expect(rejected).toBe(22);

    const [promoAfter] = await q<{ used_count: number }>(
      `select used_count from public.event_promo_codes where id = $1`,
      [promo.id]
    );
    const [tierAfterPromo] = await q<{ sold_count: number }>(
      `select sold_count from public.event_ticket_tiers where id = $1`,
      [tier.id]
    );
    expect(Number(promoAfter.used_count)).toBe(3);
    expect(Number(tierAfterPromo.sold_count)).toBe(3);

    // Also test a paid ticket where provider_fee_minor == total_amount_minor (edge case that previously risked amount_minor > 0 crash)
    const [paidTiny] = await q<{ id: string }>(
      `insert into public.ticket_orders (
         reference, organization_id, event_id, tier_id, buyer_name, buyer_email,
         quantity, unit_price_minor, base_amount_minor, surcharge_minor, total_amount_minor,
         currency, commission_bps, status
       ) values (
         'TT-261229-TINYFEE', $1, $2, $3, 'Paid Buyer', 'paid@tekvotes.test',
         1, 100, 100, 2, 102, 'GHS', 1000, 'payment_initiated'
       ) returning id`,
      [orgId, eventId, tier.id]
    );

    const [paidOk] = await q<{ ok: boolean }>(
      `select public.app_process_ticket_payment_success($1, 'ps_tiny_102', 102, 'card', '{}'::jsonb) as ok`,
      [paidTiny.id]
    );
    expect(paidOk.ok).toBe(true);

    const [issuedCount] = await q<{ cnt: string }>(
      `select count(*)::text as cnt from public.issued_tickets where event_id = $1`,
      [eventId]
    );
    expect(Number(issuedCount.cnt)).toBe(4); // 3 comp + 1 paid
  });

  it("enforces atomic single-use gate check-in and atomic scanner counter increments under concurrent scans", async () => {
    const [scanner] = await q<{ id: string }>(
      `insert into public.event_gate_scanners (organization_id, event_id, label, pin_code, access_token, active, created_by)
       values ($1, $2, 'Main Gate A', '••••12', 'tok_test_gate_scanner_123456', true, $3) returning id`,
      [orgId, eventId, U.aliceOwner]
    );

    // Dual simultaneous scan of the SAME ticket pass: exactly 1 must succeed!
    const dualScan = await Promise.all([
      q<{ id: string }>(
        `update public.issued_tickets
         set status = 'checked_in', checked_in_at = now(), checked_in_scanner_id = $1
         where ticket_code = 'TT-261229-TINYFEE-01' and status = 'valid'
         returning id`,
        [scanner.id]
      ),
      q<{ id: string }>(
        `update public.issued_tickets
         set status = 'checked_in', checked_in_at = now(), checked_in_scanner_id = $1
         where ticket_code = 'TT-261229-TINYFEE-01' and status = 'valid'
         returning id`,
        [scanner.id]
      ),
    ]);

    const totalUpdated = dualScan[0].length + dualScan[1].length;
    expect(totalUpdated).toBe(1);

    // 20 concurrent scanner counter increments must sum to exact 20 (zero lost updates)
    await Promise.all(
      Array.from({ length: 20 }, () =>
        q(`select public.app_increment_gate_scanner_count($1, 1)`, [scanner.id])
      )
    );
    const [scanRow] = await q<{ scans_count: number }>(
      `select scans_count from public.event_gate_scanners where id = $1`,
      [scanner.id]
    );
    expect(Number(scanRow.scans_count)).toBe(20);
  });

  it("blocks XSS, open-redirects, SSRF private hosts, and arithmetic tampering in shared security/pricing helpers", () => {
    // 1. Stored XSS / javascript: injection in venue_map_url with @lat,lng payload
    const xssMap = resolveGoogleMapsConfig({
      venue: "National Theatre, Accra",
      venueMapUrl: "javascript:alert(document.cookie)//@5.5560,-0.2012",
    });
    expect(xssMap).not.toBeNull();
    expect(xssMap!.directionsUrl.startsWith("https://www.google.com/maps/")).toBe(true);
    expect(xssMap!.directionsUrl.toLowerCase()).not.toContain("javascript:");
    expect(isValidMapInput("javascript:alert(1)")).toBe(false);
    expect(isValidMapInput("https://evil.example.com/@5.55,-0.20")).toBe(false);

    // 2. Open redirect sanitization
    expect(sanitizeRelativeRedirect("https://evil.com", "/org")).toBe("/org");
    expect(sanitizeRelativeRedirect("//evil.com/phish", "/org")).toBe("/org");
    expect(sanitizeRelativeRedirect("/\\evil.com", "/org")).toBe("/org");
    expect(sanitizeRelativeRedirect("/org?tab=nominations", "/org")).toBe("/org?tab=nominations");

    // 3. SSRF protection for poster media fetches
    expect(isAllowedMediaFetchUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isAllowedMediaFetchUrl("https://127.0.0.1/secret.png")).toBe(false);
    expect(isAllowedMediaFetchUrl("https://localhost:3000/icon.png")).toBe(false);

    // 4. Promo & processing fee boundaries (never negative, never exceeds base)
    expect(
      calculatePromoDiscountMinor({
        baseAmountMinor: 5000,
        discountType: "fixed_minor",
        discountValue: 999999,
      })
    ).toBe(5000);
    expect(
      calculatePromoDiscountMinor({
        baseAmountMinor: 5000,
        discountType: "percent",
        discountValue: 100,
      })
    ).toBe(5000);
    expect(calculateProcessingFeeMinor(0)).toBe(0);
  });
});
