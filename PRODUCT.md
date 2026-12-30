# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

1. **Public Voters & Ticket Buyers (primarily mobile in Ghana):** Fans, students, families, and event attendees voting in pageants, awards, and campus/talent contests or purchasing show tickets via MTN MoMo, Telecel Cash, AT Money, Visa/Mastercard, or offline USSD (`*XXX#`). They need fast mobile checkout, clear pricing in GHS, instant verifiable receipts (`TV-...`, `TT-...`), QR passes, and a way to look up past orders and saved favourites (`/me`).
2. **Event Organisers & Sponsors:** Pageant directors, award show producers, campus committees, and co-admins managing events, categories, contestants, vote packages, ticket tiers, gate check-in scanners, judge panels, and post-close escrow settlements (`/org`, `/organisers/[slug]`, `/apply`).
3. **Judges & Gate Staff:** Adjudicators scoring nominees on `/judge` and venue staff scanning QR passes on `/gate`.
4. **Platform Super Admins:** Operators reviewing organiser applications, approving/pausing events, auditing mutations, processing late-order refunds, and releasing settlements on `/admin`.

## Product Purpose

TekVotes is a multi-tenant digital voting, event ticketing, and awards management platform built for Ghana. Success means voters trust that every cedi and vote is counted accurately with a public audit trail, ticket buyers get scannable passes immediately after MoMo payment, and organisers can run high-volume shows without spreadsheets or reconciliation disputes.

## Positioning

Unlike ad-hoc voting forms or generic ticketing tools, TekVotes combines Paystack Ghana MoMo/card voting, offline USSD (`*XXX#`) voting, cryptographic audit receipts (`TV-...`), scannable QR ticketing (`TT-...`), judge scorecards, and escrowed double-entry settlement ledgers in one multi-tenant platform.

## Operating Context

- **Public discovery & checkout:** `/` (home & quick-code vote), `/competitions`, `/competitions/[slug]`, `/tickets`, `/tickets/[slug]`, `/organisers/[slug]`, `/nominate`, `/verify`, `/me`, `/pricing`, `/apply`, `/contact`, `/terms`, `/privacy`.
- **Operational portals:** `/org` (organiser workspace with RBAC delegation, promo codes, analytics, and audit PDF reports), `/judge` (adjudicator ballot), `/gate` (single-use QR ticket scanner), `/admin` (Super Admin governance, TrustShield & ThreatShield, Analytics & Speed Insights, audit log, backups, settlements, refunds), `/auth/login`, `/invite/[token]`.
- **Payments, notifications & offline:** Paystack Ghana (GHS, 1.95% processing/handling fee transparency, promo codes), Paystack webhook & verification, USSD webhook (`/api/v1/webhooks/ussd`), Web Push notifications (`public/sw.js`), Resend email + SMS + PDF receipts, and Google Maps venue embeds.

## Capabilities and Constraints

- Next.js 16 App Router, React 19, Tailwind CSS v4, Supabase (Auth, Postgres, Storage, RLS), Paystack Ghana, Vercel Analytics & Speed Insights (`lhr1` region).
- Portal-scoped session isolation (`/admin`, `/judge`, `/gate`, and `/org`/public) so multiple roles can operate independently on the same device without overwriting sessions or caching stale HTML.
- All existing routes, API endpoints, Paystack/MoMo/USSD flows, RBAC guards, and live database loaders must remain intact.
- Mobile performance and readability on low-end Android screens and varying daylight/indoor lighting are essential.

## Brand Commitments

- Keep the **TekVotes** brand name and logo mark intact.
- Keep all existing routes, URLs, and functional workflows intact.
- Copy across the platform must read like clear, direct human writing (Humanizer standard): no AI-sounding filler, inflated claims, or staged marketing clichés.

## Evidence on Hand

- Live Supabase-backed competitions, contestants, ticketed events, marquee items, and organiser profiles (`src/lib/public-events.ts`, `src/lib/cms.ts`).
- Real hero photography in `public/images/hero/` and brand logo in `src/components/brand/Logo.tsx`.
- No fabricated customer counts, fake press logos, or invented testimonials.

## Product Principles

1. **Verifiable trust over hype:** Let real live events, transparent GHS pricing, cryptographic `TV-...` receipts, and `TT-...` QR passes prove credibility.
2. **Mobile-first speed:** Voters and ticket buyers on mobile data must reach a contestant, package, or ticket pass in seconds.
3. **Clear separation of public showcase and operational portals:** Public pages persuade and convert; `/org`, `/admin`, `/judge`, and `/gate` prioritize scanability, precision, and zero-error execution.
4. **Plain, direct language:** Every heading, button, and error message states what happens without AI-isms or buzzwords.
