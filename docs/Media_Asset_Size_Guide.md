# TekVotes Media & Asset Size Guide

Use these exact dimensions so flyers, hero slides, contestant portraits, and organiser logos look sharp on both desktop and mobile screens without awkward cropping.

## Quick Reference Table

| Asset Type | Where It Appears | Recommended Size | Minimum Size | Aspect Ratio | Max File Size & Format |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Homepage Hero Slides** | `/` Hero Slider (`HeroShowcase.tsx`) | **`1600 × 900 px`** | `1280 × 720 px` | **16:9 (Landscape)** | Under 300 KB (WebP / JPG, 80–85% quality) |
| **Competition Event Flyers** | `/`, `/competitions`, `/organisers/[slug]` | **`1080 × 1350 px`** | `800 × 1000 px` | **4:5 (Portrait)** | Under 350 KB (WebP / JPG) |
| **Ticketed Show Flyers** | `/`, `/tickets`, `/tickets/[slug]`, `/organisers/[slug]` | **`1080 × 1350 px`** | `800 × 1000 px` | **4:5 (Portrait)** | Under 350 KB (WebP / JPG) |
| **Contestant Portraits** | `/competitions/[slug]` nominee cards & tracker | **`900 × 1200 px`** | `600 × 800 px` | **3:4 (Portrait)** | Under 250 KB (WebP / JPG) |
| **Organiser Logos** | `/organisers/[slug]` header & `/org` profile | **`512 × 512 px`** | `256 × 256 px` | **1:1 (Square)** | Under 150 KB (PNG / WebP) |
| **Event Gallery Photos** | `/competitions/[slug]` → Gallery tab | **`1600 × 1067 px`** (or `1080 × 1350 px`) | `800 px` wide | **3:2** or **4:5** | Under 400 KB (WebP / JPG) |

---

## Safe Zones & Framing Rules

### 1. Homepage Hero Slides (`1600 × 900 px` — 16:9)
- **Container behavior:** Rendered in an `aspect-[16/9]` frame on both desktop (`~590 × 332 px`) and mobile (`~358 × 201 px`) with `object-cover object-[center_20%]`.
- **Safe zone:** Keep faces, crowns, logos, and headline text inside the **center 80%** of the canvas (leave at least 10% margin on all four sides) so left/right navigation arrows never cover important content.
- **Avoid uploading square (`1:1`) or portrait (`4:5`) posters** to the hero slider — `object-cover` will crop the top and bottom edges to fit `16:9`.
- **No watermarked stock photos:** Export final clean artwork before uploading in `/admin → CMS`.

### 2. Competition & Ticket Event Flyers (`1080 × 1350 px` — 4:5 Portrait)
- Matches the standard **Instagram Portrait** preset (`1080 × 1350 px`), so cards scale consistently across desktop and mobile with zero distortion.
- **Top 12% (`~160 px`):** Keep top-left and top-right corners clear of critical text — Category (`Pageant`, `Awards`, `Talent`) and Status (`Voting Open`, `Closed`, `4 Ticket Tiers`) badges sit there.
- **Bottom 20% (`~270 px`):** Avoid tiny phone numbers or small dates right against the bottom edge — cards overlay the event title over a dark bottom gradient.
- **Center 68%:** Place the main artwork, title, and subject faces here.

### 3. Contestant Portraits (`900 × 1200 px` — 3:4 Portrait)
- Rendered with `object-cover object-top` so faces and crowns stay framed cleanly at the top.
- Leave slight headroom above the contestant's head/crown (~8–10% from the top edge) and avoid placing text in the bottom 18% where the category badge and contestant name appear.

### 4. Organiser Logos (`512 × 512 px` — 1:1 Square)
- Center the logo with ~12% padding around the edges so rounded card corners (`rounded-2xl`) never clip the emblem.
- Use a high-contrast background or transparent PNG that reads cleanly inside a light `#FFFFFF` container.

---

## Mobile Performance Tips (Ghana Networks)
- Export in **WebP** whenever possible (or progressive **JPG** at 80–85% quality).
- Keep individual flyers under **350 KB** so pages load quickly on 3G/4G mobile data.
- Never upload raw 4–10 MB print-resolution PNGs directly from Photoshop/Canva; resize to the pixel dimensions above before uploading.
