# TekVotes — Verified Voting, QR Ticketing & Awards for Ghana

TekVotes is a multi-tenant digital voting, event ticketing, and awards management platform built for Ghana on Next.js 16 (App Router), React 19, Tailwind CSS v4, Supabase (Auth, Postgres, Storage, RLS), and Paystack Ghana.

## Core Surfaces

- **Public Discovery & Checkout:** `/` (home & quick-code vote), `/competitions`, `/competitions/[slug]`, `/tickets`, `/tickets/[slug]`, `/organisers/[slug]`, `/nominate`, `/verify`, `/me`, `/apply`, `/pricing`, `/contact`, `/terms`, `/privacy`
- **Operational Portals (Session-Isolated):**
  - `/admin` — Super Admin console (approvals, TrustShield & ThreatShield, Analytics & Speed Insights, backups, payouts, refunds, CMS)
  - `/org` — Organiser workspace (events, contestants, nominations, ticket tiers & promo codes, gate PINs, analytics, audit PDF reports, team delegation, payouts)
  - `/judge` — Adjudicator scorecard & rubric portal
  - `/gate` — QR ticket check-in scanner (`USED · INACCESSIBLE` single-use enforcement)

## Local Development & Verification

```powershell
# Start development server
npm run dev

# TypeScript typecheck
node ./node_modules/typescript/bin/tsc --noEmit --incremental false

# Run automated PGlite database tests
npx vitest run
```

## Documentation

- [`PRODUCT.md`](./PRODUCT.md) — Product scope, user roles, positioning, and principles
- [`DESIGN.md`](./DESIGN.md) — Visual design system and UI standards
- [`docs/CONTINUATION_SUMMARY.md`](./docs/CONTINUATION_SUMMARY.md) — Architecture and production status overview
- [`docs/TekVotes_Setup_Instructions.md`](./docs/TekVotes_Setup_Instructions.md) — Supabase, Paystack, and Cloudinary environment setup
- [`docs/TAS_v1.0_Part1_Foundation_and_Schema.md`](./docs/TAS_v1.0_Part1_Foundation_and_Schema.md) — Schema & RBAC specification
- [`docs/TAS_v1.0_Part2_Security_Voting_Finance.md`](./docs/TAS_v1.0_Part2_Security_Voting_Finance.md) — Security, voting state machine, & double-entry ledger
- [`docs/TAS_v1.0_Part3_Workflows_API_Ops.md`](./docs/TAS_v1.0_Part3_Workflows_API_Ops.md) — API contracts & operational workflows
