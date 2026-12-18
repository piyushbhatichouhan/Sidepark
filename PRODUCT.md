# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Next.js 15 App Router + TypeScript + Tailwind CSS frontend, Fastify + Zod TypeScript REST/SSE backend, Supabase PostgreSQL (with local persistent JSON fallback when credentials are absent), Three.js / React Three Fiber 3D twin, MapLibre GL JS geospatial map, Recharts analytics, qrcode.react signboards.

## Users

1. **Drivers in Nagpur** (Sitabuldi, Dharampeth, Sadar) arriving at congested commercial junctions who need immediate, trustworthy, zero-app discovery of nearby legal side-lane parking by vehicle type (2W/4W).
2. **Shopkeepers and Lane Stewards** (local stall owners, watchmen, attendants) reporting real-time vacancy counts via large tactile controls or WhatsApp-style commands.
3. **Parking Volunteers** monitoring assigned side lanes, submitting higher-reliability baseline counts, obstructions, and closures.
4. **Nagpur Municipal Corporation (NMC) & Nagpur Traffic Police Administrators** governing legal lane authorization, resolving conflicting reports, configuring P1/P2 & residential schedules, verifying demonstration passes, and tracking simulated impact.

## Product Purpose

SidePark (GalliPark Nagpur) — *"Find the space. Free the streets."* — makes hidden side-lane parking visible, certifies availability certainty through weighted human-in-the-loop reporting, and separates legally authorized lanes from unverified or unauthorized pockets to reduce main-road kerbside congestion.

## Positioning

A zero-sensor, zero-app civic parking discovery and governance prototype built on exact Nagpur cluster coordinates, separating 2W and 4W capacities, transparent source confidence, atomic demonstration slot claims, and explicit legal authorization boundaries.

## Operating Context

- Standing at a busy Nagpur junction on a mobile phone (`/find`) with English, Hindi, or Marathi UI and one-tap Google Maps directions.
- Operating a busy shop or lane booth (`/steward`) using large `+1` / `-1` buttons or WhatsApp-style shorthand.
- Reviewing citywide lane authorization, report conflicts, P1/P2 rules, and printable QR junction signboards (`/nmc-admin`).

## Capabilities and Constraints

- No IoT sensors, roadside cameras, ANPR, or live NMC/e-Challan APIs.
- No compulsory driver app installation or driver registration.
- No invented legal authorization; all seed records start as simulated or `PENDING` until explicitly approved by an admin.
- All demonstration passes are clearly labeled as prototype availability claims, never official challan exemptions.
- Preserves exact supplied coordinates, walking distances, 2W/4W capacities, and restrictions across all 3 clusters and 8 lanes, plus the independent `Lane A — Sitabuldi Demonstration Baseline` (8/20 vacant).
- *[Inferred from brief]* Local persistent demonstration store with SSE + BroadcastChannel synchronization is active whenever Supabase credentials are not configured, clearly badged as demonstration mode.

## Brand Commitments

- Name: SidePark — GalliPark Nagpur
- Tagline: Find the space. Free the streets.
- Palette: Forest green (`#456B55` / `#9ABCA0`), warm neutral (`#F6F7F2`), asphalt dark (`#171D19` / `#0B0F17`), signal amber (`#D9A66F` / `#F59E0B`), emerald (`#10B981`), congestion red (`#C96C64` / `#EF4444`).
- Typography: Manrope + Inter with tabular numerals.

## Evidence on Hand

- Exact coordinates, capacities, walking distances, and restrictions for Sitabuldi (4 lanes), Dharampeth (2 lanes), and Sadar (2 lanes), plus the independent Lane A Sitabuldi Demonstration Baseline (20 total, 8 vacant, 12 occupied, 40%).
- All telemetry, traffic reductions, and impact figures are simulated/demonstration estimates unless labeled otherwise.

## Product Principles

1. Visibility without sensors: human stewards and volunteers power live counts.
2. Separate 2W and 4W truth: never collapse two-wheeler and four-wheeler spaces when filtering by vehicle type.
3. Certainty over optimism: stale (>30m) or conflicting reports degrade to `UNKNOWN` or flag verification rather than misleading drivers.
4. Governance before recommendation: only `APPROVED` and currently policy-permitted lanes are recommended on `/find`.
5. Fast discovery on mobile: zero 3D asset payload on `/find`.

## Accessibility & Inclusion

- Multilingual driver experience in English, Hindi (`hi`), and Marathi (`mr`).
- Reduced-motion support (`prefers-reduced-motion`) and SVG/2D fallbacks for WebGL scenes and maps.
- Light and dark themes with accessible contrast across all components, maps, and charts.

