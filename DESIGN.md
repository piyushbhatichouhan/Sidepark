---
name: SidePark — GalliPark Nagpur
description: Civic-tech side-lane parking discovery and governance system for Nagpur.
colors:
  veridian-civic: "#456B55"
  veridian-light: "#9ABCA0"
  limestone-paper: "#F6F7F2"
  pure-surface: "#FFFFFF"
  elevated-sage: "#EFF2EB"
  mint-tint: "#DCE8DC"
  nagpur-sandstone: "#D9A66F"
  deep-canopy: "#26352C"
  slate-moss: "#58645C"
  muted-lichen: "#788279"
  hairline-sage: "#E4E8E0"
  night-asphalt: "#0B0F17"
  emerald-open: "#10B981"
  amber-limited: "#F59E0B"
  congestion-red: "#EF4444"
typography:
  display:
    fontFamily: "Manrope, Inter, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Manrope, Inter, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "0em"
  label:
    fontFamily: "Inter, system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0em"
rounded:
  sm: "6px"
  md: "8px"
  lg: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "40px"
components:
  button-primary:
    backgroundColor: "{colors.veridian-civic}"
    textColor: "{colors.pure-surface}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-secondary:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.slate-moss}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "36px"
  status-badge:
    backgroundColor: "{colors.elevated-sage}"
    textColor: "{colors.deep-canopy}"
    rounded: "{rounded.sm}"
    padding: "4px 10px"
  lane-card:
    backgroundColor: "{colors.pure-surface}"
    textColor: "{colors.deep-canopy}"
    rounded: "{rounded.lg}"
    padding: "20px"
  text-input:
    backgroundColor: "{colors.limestone-paper}"
    textColor: "{colors.deep-canopy}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "40px"
---

# Design System: SidePark — GalliPark Nagpur

## Overview

**Creative North Star: "The Civic Wayfinder"**

SidePark translates the calm authority of municipal street signage into a responsive web interface built for busy Nagpur commercial corridors. Instead of loud transit dashboards or consumer-app chrome, it pairs warm Limestone Paper surfaces with Veridian Civic green and crisp tabular numerals so drivers, shopkeepers, and traffic administrators can read availability and act in seconds.

The aesthetic rejects decorative glassmorphism, nested card clutter, gradient display text, and generic dark-mode neon. Surfaces stay flat and hairline-layered, reserving dark Night Asphalt strictly for the 3D junction digital twin and dedicated dark-theme sessions.

**Key Characteristics:**
- Warm Limestone Paper canvas (`#F6F7F2`) in daylight, shifting to deep forest-slate (`#171D19`) in dark mode
- Crisp 1px Hairline Sage (`#E4E8E0`) borders and subtle tonal elevation (`#FFFFFF` / `#EFF2EB`)
- Manrope display headings paired with Inter body copy and strict `tabular-nums` on every count and distance
- Semantic status badges (`--sp-status-ok-*`, `--sp-status-warn-*`, `--sp-status-bad-*`) with accessible contrast in both themes

## Colors

A restrained, sunlit civic palette anchored by Veridian Civic green on warm limestone surfaces, with high-contrast traffic-signal hues reserved strictly for availability and obstruction states.

### Primary
- **Veridian Civic** (`#456B55` light / `#9ABCA0` dark): Primary actions, active navigation pills, verified trust icons, and capacity meter fills.
- **Deep Canopy** (`#26352C` light / `#E8EDE6` dark): Primary body and display typography.

### Secondary
- **Nagpur Sandstone** (`#D9A66F` light / `#D8B17C` dark): Selected lane highlight rings, delivery-drop accents, and warm secondary emphasis.
- **Mint Tint** (`#DCE8DC` light / `#2B352D` dark): Brand badge framing, active filter toggles, and text selection highlight.

### Neutral
- **Limestone Paper** (`#F6F7F2` light / `#171D19` dark): Root application canvas.
- **Pure Surface** (`#FFFFFF` light / `#222B24` dark): Primary card, header, and modal surfaces.
- **Elevated Sage** (`#EFF2EB` light / `#2B352D` dark): Secondary surfaces, skeleton placeholders, and progress tracks.
- **Hairline Sage** (`#E4E8E0` light / `#39443B` dark): Global 1px structural borders and dividers.
- **Slate Moss & Muted Lichen** (`#58645C`, `#788279` light / `#BAC4BB`, `#A2AEA3` dark): Secondary metadata, timestamps, and muted captions.
- **Night Asphalt** (`#0B0F17`): Dedicated backdrop for the 3D Digital Twin (`Junction3DScene`).

### Named Rules

**The Tokenized Status Rule.** Availability states (`AVAILABLE`, `LIMITED`, `FULL`) must use `--sp-status-ok-*`, `--sp-status-warn-*`, and `--sp-status-bad-*` tokens rather than raw hex literals so light and dark contrast stays ≥4.5:1.

**The Single-Focus Accent Rule.** Spend Veridian Civic (`--sp-primary`) on the single primary action per card (`Get Directions`) and active navigation state; never scatter it across passive labels.

## Typography

**Display / Body Fonts:** Manrope (`--font-manrope`) for headings and numeric counters; Inter (`--font-inter`) for UI controls, metadata, and bilingual/trilingual copy (`en`, `hi`, `mr`). Both load with `display: 'swap'`.

### Hierarchy
- **Display** (600, `1.875rem` / `30px` desktop, `1.2` line-height, `-0.02em` tracking): Page titles and primary cluster headers.
- **Headline** (600, `1.125rem` / `18px`, `1.35` line-height, `-0.015em` tracking): Lane card titles, modal headings, and section headers.
- **Body** (400, `0.875rem` / `14px`, `1.5` line-height): Descriptions, operating hours, and restriction lists (inputs scale to `16px` on mobile to prevent iOS focus-zoom).
- **Label** (500–600, `0.75rem` / `12px`, `1.35` line-height): Filter pills, confidence badges, timestamps, and navigation links.

**The Tabular Numerals Rule.** Apply `.tabular-nums` (`font-variant-numeric: tabular-nums`) to every vacancy count, capacity ratio, walking distance, and confidence percentage so live SSE updates never cause layout jitter.

## Layout

Content sits inside a `1440px` max-width container (`1280px` on the 3D Twin and story sections) with `16px` horizontal padding on mobile and `24px` on `sm:` (`640px+`).

- **Driver Finder (`/find`):** 12-column desktop grid (`lg:grid-cols-12`, `20px` gap) pairing a sticky `6`-column MapLibre map (`lg:sticky lg:top-[76px]`) with a `6`-column vertical stack of lane cards (`16px` gap). On mobile (`<1024px`), a `List / Map` toggle switches cleanly between views.
- **Breakpoints:** `640px` (`sm`), `768px` (`md`), `820px` (public navbar desktop group switch), `1024px` (`lg`), `1280px` (`xl`).

## Elevation & Depth

Surfaces are **flat and hairline-layered**, relying on `1px` `--sp-border` dividers and tonal shifts between `--sp-bg`, `--sp-surface`, and `--sp-elevated` rather than drop shadows.

### Shadow Vocabulary
- **None (default):** Cards, navigation bars, filter groups, and capacity meters use `1px` borders only.
- **Modal & Drawer Overlay** (`0 10px 25px rgba(0, 0, 0, 0.15)` / Tailwind `shadow-lg`, `shadow-xl`): Reserved exclusively for floating dialogs (Feedback modal) and slide-over drawers (NMC Lane Inspector) over a `bg-black/50` scrim.

## Shapes

Consistent, restrained curvature across every surface:
- **Small controls & badges** (`6px` radius): Status pills, inline tags, and compact icon buttons.
- **Interactive buttons, inputs & brand mark** (`8px` radius): Primary CTAs, form inputs, navigation links, and theme toggles.
- **Cards, modals & map containers** (`12px` radius): Lane cards, feedback dialogs, and the MapLibre viewport.
- **Progress tracks & live indicators** (`9999px` pill): Capacity fill bars (`6px` height) and live cluster status dots.

## Components

- **Public Navigation (`Navbar`):** Sticky `60px` header featuring a Mint Tint framed brand lockup (`SidePark NGP`), role-grouped links (`Find Parking`, `3D Twin` | `Steward`, `Volunteer`, `NMC Admin`) with Veridian Civic active pills, and `44×44px` mobile touch targets (`36×36px` desktop). Below `820px`, links reflow into a horizontal scrollable `.sp-nav-mobile-rail`.
- **Operations Navigation (`OpsNavbar`):** Sticky `56px` staff header with role-gated links (`/steward`, `/volunteer`, `/nmc-admin`), database mode badge, user role pill, and `44px` mobile icon controls.
- **Lane Card (`/find`):** Hairline-bordered `--sp-surface` container (`16px` mobile / `20px` desktop padding) with top-match `Recommended` badge, status pill, separated 2W/4W capacity columns with proportional fill bars, freshness/confidence metadata, and `44px` mobile `Get Directions` + `Report` actions. Keyboard-focusable (`focus-visible:ring-2`).
- **Buttons:** Primary CTAs use solid Veridian Civic (`--sp-primary`) with `--sp-primary-fg` text (`44px` mobile, `36px` desktop); secondary actions use `--sp-surface` with `1px` `--sp-border` and `--sp-elevated` hover.
- **Inputs & Textareas:** `40px` height (`--sp-bg` fill, `1px` `--sp-border`), `16px` font size on mobile (`text-base sm:text-sm`) to prevent iOS zoom, and a `2px` `--sp-primary` `focus-visible` ring.

## Do's and Don'ts

### Do:
- **Do** separate 2W and 4W availability counts and capacity bars on every lane card, even when a vehicle filter is active.
- **Do** use `--sp-*` CSS custom properties for all surfaces, borders, text, and semantic status badges so light and dark themes stay synchronized.
- **Do** maintain ≥`44×44px` touch targets on mobile action buttons, header controls, and modal triggers, and provide `focus-visible` rings on all interactive elements.
- **Do** pair `NagpurParkingMap` with its `5000 ms` schematic fallback and `prefers-reduced-motion` alternatives for 3D/scroll motion.

### Don't:
- **Don't** nest bordered cards inside lane cards or repeat prototype disclaimers inside every list item.
- **Don't** expose raw 4-decimal latitude/longitude coordinates in driver-facing card subtitles; show locality and walking distance in metres.
- **Don't** strip focus outlines (`focus:outline-none`) without a replacement `focus-visible:ring-2` indicator.
- **Don't** use gradient text, decorative glass blur on cards, or hard-coded hex colors outside `globals.css`.
