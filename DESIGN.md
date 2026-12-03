---
name: Agent Observatory
version: 1.0.0
scope: web dashboard, TUI, MCP intelligent UI documents
theme:
  mode: dark
  defaultMode: light
  modes: [light, dark]
  palette:
    canvas: "#0e0e10"
    surface: "#17171a"
    surfaceSunken: "#212126"
    borderSubtle: "#2a2a30"
    borderStrong: "#3a3a42"
    primaryAccent: "#f2f2f3"
    accentInk: "#0e0e10"
    textMain: "#f2f2f3"
    textMuted: "#a1a1aa"
    textFaint: "#71717a"
    success: "#4ade80"
    warning: "#fbbf24"
    danger: "#f87171"
    dangerSurface: "#2a1515"
    info: "#8ab4ff"
    documentAccent: "#6cc9bd"
  lightPalette:
    canvas: "#ffffff"
    surface: "#ffffff"
    surfaceSunken: "#f4f4f5"
    borderSubtle: "#e5e7eb"
    borderStrong: "#d4d4d8"
    primaryAccent: "#111113"
    accentInk: "#ffffff"
    textMain: "#111113"
    textMuted: "#6b7280"
    textFaint: "#9ca3af"
    success: "#15803d"
    warning: "#b45309"
    danger: "#b91c1c"
    info: "#1d4ed8"
    documentAccent: "#187978"
typography:
  family: 'system-ui, "Segoe UI", sans-serif'
  mono: 'ui-monospace, SFMono-Regular, Consolas, monospace'
  base: 15px
  lineHeight: 1.6
  sizes:
    xs: 11px
    sm: 12px
    md: 13px
    base: 15px
    lg: 18px
    xl: 26px
  numbers: tabular-nums
spacing:
  unit: 4px
  scale: [4, 8, 12, 16, 20, 24, 28, 32, 48]
radii:
  sm: 4px
  md: 8px
  lg: 12px
  pill: 999px
elevation:
  surface: '0 6px 30px rgba(0, 0, 0, .5)'
---

# Design Specification — AgentObservatory

## 1. Visual Atmosphere & Philosophy

Agent Observatory is an instrument panel, not a landing page. The interface
exists to make many concurrent agents legible at a glance: who is running,
what they touched, what failed, and what it cost. Every pixel either carries
telemetry or gets removed.

**Ink-first, colour-last.** The product accent is monochrome — near-black on
light, near-white on dark (`--accent`). Saturated colour is a *signal*, never
decoration: green means verified success, amber means waiting or degraded,
red means failure or destructive action. A screen with no colour should still
read correctly.

**Two surfaces, one system.** The shell (`web/app.css`) and generated
intelligent-UI documents (`web/intelligent-ui.css`) share structure but not
palette. Documents use a calm teal accent (`#187978` light / `#6cc9bd` dark)
so agent-authored reports never impersonate product chrome.

**Density over breathing room.** This is a dashboard used for hours. Row
height, 11–13px metadata, and hairline borders beat oversized cards. Space is
spent on grouping, not padding.

**Quiet motion.** Transitions are 120–200ms ease, used only for state change
(sidebar collapse, drawer, live dot). `prefers-reduced-motion` disables all
animation in documents and must be honoured in the shell.

**Dual theme, light default.** `data-theme` on `<html>` is the only switch;
`theme.js` applies the saved value before first paint to avoid flashing. Dark
is the design target of this document; light is the shipped default and must
stay at parity. Never hardcode a hex in a component — read the CSS variable.

## 2. Component Guidelines

**Layout shell.** `268px` sidebar + fluid content, collapsing to `0` with
`grid-template-columns`. Sidebar background is `--side` (one step off canvas),
separated by a single `1px --border` line. No card-on-card nesting.

**Buttons.**
- Primary: `--accent` fill, `--accent-text` label, `md` radius, `8px 12px`,
  weight 600.
- Secondary/ghost: transparent fill, `1px --border`, `--muted` label.
- Icon: `32×32`, `md` radius, no border, `--muted`; hover raises to `--text`.
- Destructive: `--danger` text on `--dangerSurface`, always paired with a
  confirm step. Never a solid red primary button.

**Pills and status.** `999px` radius, `11px` uppercase-ish label with
`letter-spacing: .06em`. State is carried by a dot *and* a word — never colour
alone. Mapping: `idle → --faint`, `active → --success`, `queued → --warning`,
`failed → --danger`.

**Cards.** `--surface`, `1px --borderSubtle`, `lg` radius, `10–12px` padding.
Elevation is optional and reserved for overlays; flat cards are the default.
Agent cards use a `3px` top border in the state colour instead of a filled
header.

**Tables and metrics.** Right-align or tabular-align numeric columns with
`font-variant-numeric: tabular-nums`. Headers are `11px`, uppercase,
`--textMuted`. Row separators are `1px --borderSubtle`; no zebra striping.
Unknown values render as `—`, never `0`.

**Forms.** Label above input, `12px --textMuted`. Inputs use `--surfaceSunken`
fill, `1px --border`, `md` radius, `8px` padding, `15px` text. Focus is a
`2px` solid `--text` outline with `2px` offset — visible in both themes.
Validation messages sit under the field in `--danger` and are never the only
indicator of an error.

**Intelligent UI blocks.** Documents are a `18px`-radius container, `28px`
padding, two-column grid collapsing to one at `650px`. Cards use the document
palette; `success` and `warning` tones get a tinted background, not a coloured
border. Bar charts use `<progress>` with a `10px` track and a distinct colour
for negative values. Diagrams are inline SVG with `<title>` text alternatives
and a plain "Bağlantılar" list beneath.

**TUI parity.** The terminal dashboard mirrors the same semantics: one accent,
state glyphs plus words, box-drawing separators instead of filled panels,
`TrueColor` only where the terminal reports support.

## 3. Do's & Don'ts

**Do**
- Read tokens from CSS variables; extend the token set before adding a hex.
- Verify contrast at 4.5:1 for body text and 3:1 for large text in both themes.
- Use `tabular-nums` for any number that can change in place.
- Keep one primary action per view; demote the rest to ghost or icon.
- Label empty states with the next action ("Yeni sohbet"), not an illustration.
- Test at `650px` and with `prefers-reduced-motion` enabled.

**Don't**
- Don't introduce a second accent hue for emphasis; use weight and space.
- Don't use gradients, glows, glass blur, or drop shadows as decoration.
- Don't encode state in colour alone (colour-blind and monochrome terminals).
- Don't animate layout on data arrival; only the live dot may pulse.
- Don't restyle MCP document blocks to look like product chrome.
- Don't let a component define its own radius or spacing value; use `sm/md/lg`
  and the 4px scale.
- Don't add a new font family. System UI and the mono stack are the whole set.
