# Aegistic — Design System (`DESIGN.md`)

> **Visual Direction:** Linear-inspired Precision B2B Craft (`linear.app`)
> **Governing Filter:** `antislop-ui` (restrained palette, zero hard brutalist shadows, zero decorative pills/pulses, typography & 1px hairlines drive hierarchy)

---

## 1. Color System (Strict Token Lock)

| Role | Token | Hex / Value | Usage |
|---|---|---|---|
| **Canvas Background** | `--bg-canvas` | `#08090A` | Primary page & workspace background |
| **Elevated Surface** | `--bg-surface` | `#0F1012` | Sidebar, cards, drawers, panels |
| **Subtle / Input Surface** | `--bg-subtle` | `#141518` | Inputs, SQL/YAML code blocks, table headers |
| **Hover Surface** | `--bg-hover` | `#1A1B1F` | Interactive row/button hover |
| **Hairline Border** | `--border-subtle` | `rgba(255, 255, 255, 0.08)` | All structural 1px dividers & card frames |
| **Strong / Focus Border** | `--border-strong` | `rgba(255, 255, 255, 0.16)` | Active inputs, focused cards, segmented controls |
| **Primary Ink** | `--text-primary` | `#F7F8F8` | Headings, KPI values, active nav, primary body |
| **Secondary Ink** | `--text-secondary` | `#8A8F98` | Descriptions, labels, inactive nav, axis ticks |
| **Muted Ink** | `--text-muted` | `#5F646D` | Timestamps, metadata, placeholders |
| **Primary Brand Accent** | `--accent-primary` | `#5E6AD2` (hover `#6E7BF2`) | Primary CTA buttons, active focus states |
| **Data Viz & Verified** | `--accent-data` | `#4EA7FC` | Primary chart series, verified indicators |
| **Guardrail / Warning** | `--accent-danger` | `#E5484D` | AST guardrail blocks, caveats, error states |

### Multi-Series Chart Scale
`['#4EA7FC', '#5E6AD2', '#26B5CE', '#E5484D', '#8A8F98']`

---

## 2. Typography & Geometry

- **UI Sans:** `Inter` (`font-feature-settings: "cv02", "cv03", "cv04", "cv11"`) with tight heading tracking (`-0.025em` to `-0.035em`).
- **Code / SQL / YAML:** `JetBrains Mono` strictly inside `<pre><code>` and YAML editor `<textarea>`.
- **Numeric Alignment:** `font-variant-numeric: tabular-nums` on all KPIs, tables, latencies, and chart axes.
- **Radii:** `6px` (`rounded-md`) for buttons/inputs/controls, `8px` (`rounded-lg`) for cards/panels.
- **Elevation:** Flat `1px` hairlines (`border-white/[0.08]`) — **zero** hard brutalist offset shadows, **zero** neon glows, **zero** endless pulse loops.
