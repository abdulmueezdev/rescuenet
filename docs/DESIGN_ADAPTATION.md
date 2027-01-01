---
version: alpha
name: RescueNet Command Center Design Adaptation
description: Slush-derived graphic-outline adaptation for RescueNet operational dashboard, WCAG AA semantics, and M05 animation boundary.
colors:
  carbon: "#000000"
  paper-white: "#ffffff"
  sky-wash: "#dceeff"
  concrete-gray: "#cccccc"
  soft-mist: "#e9e9e9"
  electric-blue: "#4da2ff"
  mint-pop: "#55db9c"
  lavender: "#e9ccff"
  ember: "#fb4903"
  sunburst: "#ffd731"
  voltage-violet: "#5c4ade"
  muted-ink: "#474747"
typography:
  sans:
    fontFamily: "Inter, system-ui, sans-serif"
  display:
    fontFamily: "Bowlby, Inter, system-ui, sans-serif"
rounded:
  pill: "1600px"
  card: "20px"
  control: "12px"
---

# RescueNet Design Adaptation (M04+)

## Overview

RescueNet adapts the approved Slush-inspired light surface identity recorded in [DESIGN.md](../DESIGN.md) to an operational classroom emergency command center, analytics view, and link failure console while leaving [DESIGN.md](../DESIGN.md) and [SLUSH-DESIGN-SOURCE.md](reference/SLUSH-DESIGN-SOURCE.md) unmodified.

- **Design Read (`antislop`):** `ENERGY 2 / RHYTHM 2 / MOTION 1` on operational routes (`/command`, `/incidents/:id`, `/network`, `/analytics`), preserving `ENERGY 3` on the `/` hero.
- **Core rule:** Flat solid fills, `1px solid #000000` graphic borders, zero gradients, zero box-shadows, zero glow effects, zero backdrop blur, zero decorative emojis, and zero em dashes in UI copy.

## Colors & WCAG AA Contrast Audit

All operational pairings satisfy WCAG 2.2 AA (`>= 4.5:1` normal text, `>= 3.0:1` large text and non-text UI boundaries):

| Semantic Role | Fill | Ink | Measured Ratio | Usage |
|---|---|---|---:|---|
| Primary CTA & active nav | `{colors.carbon}` (`#000000`) | `{colors.paper-white}` (`#ffffff`) | 21.00:1 | Primary buttons, active navigation, top notice strip |
| Canvas & secondary surfaces | `{colors.sky-wash}` / `{colors.paper-white}` | `{colors.carbon}` | 17.72:1 / 21.00:1 | Page canvas and operational paper sections |
| Hover & focus ring | `{colors.lavender}` hover / `{colors.voltage-violet}` outline | `{colors.carbon}` text / `#ffffff` on violet | 14.55:1 / 6.02:1 | Hover fill and 3px keyboard `:focus-visible` ring (`5.08:1` on Sky Wash) |
| Hospital / ok / delivered / permitted | `{colors.lavender}` / `{colors.mint-pop}` | `{colors.carbon}` | 14.55:1 / 12.00:1 | Never pair white text on `#55db9c` |
| Medium / backup / warning | `{colors.sunburst}` (`#ffd731`) | `{colors.carbon}` | 15.02:1 | Backup path `link-33`/`link-34`, caution notices |
| Critical / unreachable / disabled link | `{colors.ember}` (`#fb4903`) | `{colors.carbon}` | 6.06:1 | Never use white text on `#fb4903` (`3.47:1` fails AA) |
| Muted labels & disabled controls | `{colors.soft-mist}` (`#e9e9e9`) | `{colors.muted-ink}` (`#474747`) | 7.65:1 | Secondary text and disabled controls paired with dashed borders |

Every status and severity indicator combines fill color, visible text, and a small geometric inline SVG mark so no status is conveyed by color alone.

## Typography

- `Bowlby` (`{typography.display.fontFamily}`) is reserved strictly for the `/` landing hero `RescueNet` wordmark.
- `Inter` (`{typography.sans.fontFamily}`) drives all operational headings, tables, forms, buttons, and metadata with `font-variant-numeric: tabular-nums` (`tabular-nums`) on resource counts, route costs, timestamps, and analytics metrics.

## Layout & Responsive States

- **Wide (`> 1080px`):** `min(92%, 1440px)` container; 2-column command center (`1.45fr` incident queue, `1fr` departments + recent events); full inline nav and masthead.
- **Tablet (`681px–1080px`):** Single-column operational stack with 2-column sub-grids for forms and charts; nav wraps cleanly on row 2.
- **Mobile (`<= 680px`, tested at `360px`):** Single stacked column, condensed padding, table scroll wrapper (`.table-scroll` with `min-width: 0`), `min-height: 44px` interactive controls with `>= 6px` gap, full content parity (no hidden operational buttons), and zero horizontal page overflow.

## Elevation, Shapes & Components

- **Elevation:** Flat hierarchy using `#dceeff` sky wash bands alternating with `#ffffff` paper bands and `#000000` `1px` borders; modal/alert dialogs use native `<dialog>` with a flat `rgba(0, 0, 0, 0.45)` backdrop and `1px solid #000000` frame.
- **Shapes:** `{rounded.pill}` (`1600px`) on buttons, nav links, and compact status pills; `{rounded.card}` (`20px`) on structural cards and dialogs; `{rounded.control}` (`12px`) on form inputs and nested inspection blocks.
- **Written Visual Decisions (`antislop` R-31):**
  - Status badges pair solid Slush fills with geometric SVGs and `#000` ink so accessibility passes WCAG 2.2 AA without diluting the black-outline brand.
  - Incident detail uses a horizontal stage stepper (`Reported -> Classified -> Dispatching -> Responding -> Resolved`) and explicit "What changed" confirmations inspired by Well-Kept Secrets (`https://well-kept-secrets.vercel.app/#/what-runs-on-crypto/2`) instead of collapsing commands into fake animations.
  - Command center uses an asymmetric queue-first layout plus 4 department capacity rows rather than uniform KPI bento cards.
  - Analytics pairs native flat SVG/CSS horizontal bars with semantic `<table>` summaries; Tinycharts (`/home/alucard/.claude/skills/tinycharts/SKILL.md`) is intentionally excluded from M04 runtime charts because its personal-use license prohibits commercial/product redistribution and its scope excludes technical systems.

## Do's and Don'ts

- **Do** disable non-eligible commands (such as acknowledging pending notifications) and print the exact reason beside or inside the card.
- **Do** distinguish modeled simulated seconds (`sim_time_s`) from UTC audit timestamps (`created_at`, `as_of`), and display `"Unavailable"` when backend rates/averages are `null`.
- **Don't** compute severity classification, Dijkstra paths, or resource availability in TypeScript, or fabricate deltas/metrics while loading.
- **Don't** imply `/network` link toggles alter `cnproject.pkt` or represent live Cisco IOS telemetry.

## M05 explorer and playback

Keep the existing outline, type and sticker palette. Original SVG faces distinguish devices. Group access networks by department, keep auxiliary power isolated and show logical routes in text, separately from physical cables. A dashed backup, failure cross, node label and ordered traversal list supplement colour. The device selector and pan buttons provide keyboard alternatives. Department filtering and fit reduce the need to pan on phones.

The reference lesson informed the step count, replay and change explanation. Keep the active diagram, decision, packet fields, assumptions and change together. Focus view isolates the player and Escape exits. Left and right step, R replays and Space on the playback region toggles play. Standard controls keep native keyboard behavior. No automatic start.

The browser runs a 1550 ms instructional transform over the current ordered path inside a 2400 ms teaching step. React advances once per step. Manual navigation shows a stable state. Reduced motion removes travel while retaining explicit timed stepping. Hiding the tab or scrolling the stage away pauses playback. Disabled and denied routes do not show a delivery. Visual review led to repositioning the ISP and separating the local router from the access cable. [Final renders](M05.md) include phone and tablet states.

## M05-D desktop refinements

- **Command center & Incident detail (`>= 1081px`):** 2×2 department status cards beside the queue, recent activity under the queue, side-by-side incident summary and operator controls within `768px` height, and 2-column timelines.
- **Network explorer & Protocol player:** Route trace and link controls sit side-by-side below the topology; lab step selection, progress, and transport sit above the diagram with `overflow-wrap` packet-field sizing.
- **OSPF & Dijkstra (`>= 1181px`):** Scenario-prioritized primary and backup `LinkControls` sit beside `Player` while keeping all 7 controls accessible via collapsible boundary details; `Diagram.tsx` reduces >11-character node labels (`CentralRouter`, `CentralSwitch`) to `11.5px` inside `.node-ring`.
- **NAT/PAT & ACL:** `Player.tsx` renders `Synthetic PAT table` with the shared `.data-table.data-table-responsive` pattern, Sunburst `#ffd731` active-row highlight (`15.02:1` with `#000` ink), and explicit `Flow` states (`Overload added`, `Matched reply`, `Reversed to client`); desktop `Internet` node shifts to `[466, 200]` so `link-32` clears `ISP` and `Internet`.
- **Analytics (`>= 1081px`):** `.analytics-intro`, `.analytics-workspace`, and horizontal `.analytics-filter-form` place all four `summary-strip` cards above the fold at `1366×768`; `.chart-row` widens labels to `minmax(90px, 170px)` on desktop and `Notifications` lists all five status counts. See [M05-DESKTOP-REVIEW.md](M05-DESKTOP-REVIEW.md).

## V2-M01 guided studio upgrades (Slush palette + WKS structure)

Approved hybrid direction from [V2_M00_CREATIVE_AUDIT.md](V2_M00_CREATIVE_AUDIT.md), preserving root [DESIGN.md](../DESIGN.md) intact with zero new dependencies:

- **One-action top band (`NextActionCard`):** Warm `#fff8d7` card with `2px solid #000` border, lifecycle phase `StatusBadge` (`responding` uses Voltage Violet `#5c4ade` / `#fff` at `6.02:1`), one-sentence status summary, and one black primary pill CTA named after the real next backend step (`Next: ... →`), kept above `768px` at `1366×768`.
- **Distinct button tiers (OF-02):** Primary (`#000` fill, `#fff` ink, violet hover), Secondary (`#fff` fill, `#000` `1.5px` border, lavender hover), Ghost (transparent, `#595959` `1px` border), Danger outline (`#b73000` `1.5px` border, Ember hover), Danger confirm (`#fb4903` fill, `#000` ink), white clickable scenario cards, and dashed `#e9e9e9`/`#474747` disabled buttons.
- **Feedback & disclosures:** `StateNotice` gains `kind="success"` (Mint Pop `#55db9c`) + `items` list + uppercase `WHAT CHANGED` eyebrow; revision, VLAN, router, route-cost, and trace evidence default to collapsed `<details className="fact-disclosure">`; `TermChip` / `TermChipRow` explain `ICMP proxy`, `OSPF`, `DORA`, `NAT/PAT`, `Route cost`, and `VLAN` on hover, focus, tap, and `Escape`.
- **Home & onboarding:** Dismissible 3-step `FirstRunWalkthrough` (client-only `localStorage`) + 3 guided paths (`Report an emergency`, `Explore the network`, `Learn a lab`) with honest pills (`steps · minutes · level`) and 1 primary CTA each.
- **Static reduced motion:** `@media (prefers-reduced-motion: reduce)` sets `animation: none; transition: none; scroll-behavior: auto;` (`0` active animations verified).
