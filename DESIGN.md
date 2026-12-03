---
name: TekVotes — Civic Ledger & Official Event Dossier
description: Warm archival stone, deep carbon ink, Royal Indigo actions, and Burnished Gold honours for Ghana's voting and event ticketing platform.
colors:
  ground: "#F7F6F2"
  surface: "#FFFFFF"
  surface-muted: "#EFECE4"
  ink-900: "#11131C"
  ink-700: "#272A3A"
  ink-500: "#575B70"
  border: "#E2E0D8"
  brand-600: "#2E269E"
  brand-700: "#221B7A"
  brand-100: "#ECEBFF"
  gold-600: "#A36E0A"
  gold-500: "#C68A12"
  gold-400: "#EAB338"
  gold-100: "#FDF5E2"
  success-600: "#0D8A5B"
  success-100: "#E6F6EF"
  danger-600: "#C43232"
typography:
  display:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "3.375rem"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  mono:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0em"
  label:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0em"
  micro:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "10px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "0.04em"
rounded:
  sm: "8px"
  md: "12px"
  lg: "16px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.brand-600}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    padding: "10px 20px"
  button-primary-hover:
    backgroundColor: "{colors.brand-700}"
  sheet-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink-900}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

## Overview

TekVotes uses the **Civic Ledger & Official Event Dossier** visual system across public voting/ticketing routes (`/`, `/competitions`, `/tickets`, `/organisers/[slug]`, `/verify`, `/me`, `/pricing`, `/apply`, `/contact`) and operational portals (`/org`, `/admin`, `/judge`, `/gate`, `/auth/login`). Public surfaces pair full-bleed event photography on deep carbon bands with warm archival stone grounds; operational portals use hairline-ruled white sheets and tabular numerals for scanability.

## Colors

- **Ground & Surfaces:** `#F7F6F2` (warm archival stone) is the page canvas, `#FFFFFF` is the primary card/sheet surface, and `#EFECE4` marks active nav pills and subtle dividers.
- **Ink:** `#11131C` (deep carbon) for headings, primary labels, and dark architectural headers; `#272A3A` for body copy; `#575B70` for secondary metadata on light surfaces; `#C9CBD6` and `#B5B8C8` for readable secondary copy on dark `#11131C` bands.
- **Actions & Semantic States:** `#2E269E` (Royal Indigo) for primary CTAs (`#221B7A` hover, `#ECEBFF` tint); `#EAB338` / `#C68A12` (Burnished Gold) for verified badges, active indicators on dark surfaces, and highlights (`#A36E0A` on `#FDF5E2` light tints); `#0D8A5B` (`#E6F6EF` tint) for credited/live/paid states; `#C43232` for errors and destructive controls.

## Typography

- **Display (`Archivo` 600–800):** Headings with `-0.025em` tracking and `text-wrap: balance`.
- **Body (`Hanken Grotesk` 400–700):** High-legibility UI and prose face across mobile Android and desktop screens.
- **Monospace (`JetBrains Mono` 500–700):** Strictly reserved for `TV-...` vote references, `TT-...` ticket codes, contestant short codes (`AA01`), USSD short codes, audit hashes, and tabular GHS figures (`.tabular`).

## Layout

- Max container width `max-w-7xl` (`1280px`) for discovery grids and portals, `max-w-5xl` for pricing/wallet/contact flows, and `max-w-3xl` for focused verification and forms.
- Spacing separates sections generously (`py-16 sm:py-20`) while keeping related ledger rows tight (`divide-y divide-[#E2E0D8]`).

## Elevation & Depth

- Declare elevation once: `1px solid #E2E0D8` hairline borders on flat white sheets, reserving soft shadow (`0 12px 32px rgba(17,19,28,0.08)`) only for floating overlays such as the homepage search bar and modals/dropdowns.

## Shapes

- Card and sheet radii stay crisp at `12px–16px` (`rounded-xl` / `rounded-2xl`); buttons and inputs use `8px–12px` (`rounded-lg` / `rounded-xl`); badges use `6px` (`rounded-md`).

## Components

- **Navbar:** Sticky `#F7F6F2/95` bar with `1px` `#E2E0D8` bottom border, clean primary links, single Portals dropdown (`/org`, `/judge`, `/gate`, `/admin`), and clear Sign In / Host an Event actions.
- **Ledger Cards & Receipt Sheets:** Hairline-divided rows (`divide-y`) with tabular numerals and explicit status badges (`Credited`, `Voting Open`, `Checked In`).

## Do's and Don'ts

- **Do** let headings speak directly without uppercase eyebrow kickers above them.
- **Do** keep copy plain, factual, and direct (Humanizer standard) — never expose internal database table/view names or spec codes in public UI.
- **Don't** invent placeholder customer counts or testimonials; link to real live events and verifiable receipts.
- **Don't** combine heavy blurred shadows with `1px` borders on routine grid cards or reintroduce purple-on-navy decorative gradients.

## Media & Asset Dimensions

- **Homepage Hero Slides:** `1600 × 900 px` (`16:9` landscape, min `1280 × 720 px`, under 300 KB WebP/JPG), center 80% safe zone.
- **Competition & Ticket Event Flyers:** `1080 × 1350 px` (`4:5` portrait, min `800 × 1000 px`, under 350 KB), keep top 12% corners clear for badges and bottom 20% clear for the title gradient.
- **Contestant Portraits:** `900 × 1200 px` (`3:4` portrait, under 250 KB), framed for `object-top` with headroom.
- **Organiser Logos:** `512 × 512 px` (`1:1` square, under 150 KB PNG/WebP).
- Full designer & organiser reference: `docs/Media_Asset_Size_Guide.md`.
