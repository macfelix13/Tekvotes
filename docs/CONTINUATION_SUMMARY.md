# TekVotes — Continuation Summary & Architecture Overview

**Last Updated:** 2026-12-30  
**Workspace Root:** `F:\TekVotes`  
**Production Domain:** `https://tekvotes.com` (Vercel `lhr1` region)  
**Dev Server URL:** `http://localhost:3000` (`npm run dev`)

---

## 1. Current Repository & Production State

- **Framework & Runtime:** Next.js 16 App Router (Turbopack), React 19, TypeScript, Tailwind CSS v4, Supabase (Auth, Postgres, Storage, RLS), Paystack Ghana, Resend email, Web Push (`web-push` + `public/sw.js`), Vercel Analytics, and Vercel Speed Insights.
- **Database Schema (`F:\TekVotes\supabase\migrations\`):**
  - **44 SQL Migrations** (`20261118000001` through `20261230000044`), covering:
    - Multi-tenant organizations, RBAC role templates, scoped delegation, and immutable audit logs
    - Competitions, categories, contestants, nominations, and judge weighted scorecards
    - Idempotent vote crediting, double-entry accounting ledger (`fin.*`), escrow holds, and post-close settlements
    - QR event ticketing, promo codes, single-use gate check-in (`USED · INACCESSIBLE`), and Google Maps venue coordinates
    - Web Push subscriptions, TrustShield & ThreatShield security events/IP/email blocklists, backup snapshots, and in-app Web Vitals / Speed Insights storage
- **Automated Database Tests (`F:\TekVotes\supabase\tests\`):**
  - Run with `npx vitest run` (PGlite WASM; `vitest.config.ts` configured with `60000ms` hook timeout).

---

## 2. Implemented Platform Capabilities

### A. Public Discovery, Voting & Ticketing
- **Home & Quick Vote (`/`):** Hero showcase with direct nominee-code quick vote, organized competition sections (Active Events, Past/Closed Events, Ticketed Events), marquee, and live receipt verification guide.
- **Competitions & Contestants (`/competitions`, `/competitions/[slug]`):** Category/status filtering, live leaderboards, rich social/WhatsApp Open Graph share cards (`/api/v1/public/og`), and Paystack MoMo/Card checkout with transparent processing fee recovery.
- **Ticketing & Venue Maps (`/tickets`, `/tickets/[slug]`):** Multi-quantity QR pass issuance (`TT-...`), organiser promo codes, and Google Maps venue embeds.
- **Self-Service & Legal (`/verify`, `/me`, `/nominate`, `/apply`, `/pricing`, `/contact`, `/terms`, `/privacy`):** Public receipt verifier (`TV-...` / `TT-...`), phone-based order history, public nomination links, and organiser onboarding.

### B. Operational Portals & Security Isolation
- **Portal-Scoped Session Isolation (`src/lib/supabase/portal-scope.ts`):**
  - `/admin` & `/api/v1/admin/*` use the `sb-tv-admin-auth` cookie namespace.
  - `/judge` & `/api/v1/judge/*` use `sb-tv-judge-auth`.
  - `/org`, `/api/v1/org/*`, and public pages use the default Supabase cookie namespace.
  - `/gate` uses its dedicated `tv_gate_session` PIN cookie.
  - `src/lib/supabase/middleware.ts` enforces `Cache-Control: no-store, no-cache, must-revalidate, private` on all portal, auth, gate, and API routes, and `public/sw.js` (`tekvotes-pwa-v4`) uses network-only navigation so Desktop PWA and Browser sessions never overwrite or serve cached HTML across users.
- **Query & Input Hardening (`src/lib/security.ts`):**
  - `escapeIlikePattern()` is applied to all `.ilike()` lookups (including nominee lookup, invitation acceptance, and push identity resolution).
- **Super Admin (`/admin`):**
  - Organiser approvals, event governance, TrustShield & ThreatShield threat monitoring/blocklists, full in-app Analytics + Speed Insights (with date-range filtering), database backup snapshots, 2FA/MFA enforcement, late-order refunds, settlement payouts, and CMS management.
- **Organiser Portal (`/org`):**
  - Event/category/contestant management, nomination review, ticket tiers & promo codes, gate PIN management, date-filtered Analytics, Post-Event Audit PDF reports, team delegation, and payout requests.

---

## 3. Performance & Deployment Notes

- **TTFB & Caching (`vercel.json`, `src/lib/supabase/middleware.ts`):**
  - Vercel Functions are pinned to `"regions": ["lhr1"]` (London, Europe West) to stay close to EU Supabase and Ghana traffic.
  - Middleware skips live `supabase.auth.getUser()` calls on public routes so ISR pages (`/`, `/competitions`, `/tickets`, event pages) serve directly from Vercel Edge CDN.
  - Public event and CMS loaders use `React.cache()` + `unstable_cache()`.

---

## 4. Local Commands

```powershell
# Development server
npm run dev

# TypeScript check
node ./node_modules/typescript/bin/tsc --noEmit --incremental false

# PGlite database test suite
npx vitest run
```
