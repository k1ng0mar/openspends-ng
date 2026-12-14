# Design system: OpenSpends NG, Civic green

Public records for Nigerian budget and procurement data. The interface should
read like a working government ledger, not a startup landing page. One accent
colour, one type family, tabular figures, soft edges.

## Direction

- Ground is a cool off-white, never warm paper. No cream, no newsprint texture.
- One accent: Nigerian green (#007A54). It carries the brand, the verified
  state, and the key money figures. Status red (#B3372B) is reserved for
  over-utilization and warnings. Nothing else gets colour.
- The dark bands (page hero, section headers) use the ink ground #15201C.
  They are designed accents, not inverted greys.

## Colour

| Role | Token | Hex |
|---|---|---|
| Page ground | cream-page (legacy name) | #F7F8F7 |
| Card ground | ivory-surface | #FFFFFF |
| Hover, active | parchment / selection | #F1F5F2 / #EAF0ED |
| Headings, dark bands | ink-deep | #15201C |
| Body text | ink-body | #222E2A |
| Secondary text | ink-muted | #5A6B64 |
| Disabled, placeholder | ink-faint | #9AA8A2 |
| Default border | edge | #DCE3DF |
| Accent, verified | forest | #007A54 |
| Over-utilization, warning | oxblood (legacy name) | #B3372B |

Contrast: body text 7:1+ on white, muted 4.9:1, accent green 4.5:1 on white.
Table headers keep a 2px ink underline. One surface level: cards are white on
the off-white ground with a 1px edge border and a 6px radius. No box-in-box
nesting, no hairline brutalist rules.

## Type

One family: Archivo (400, 500, 600, 700, 800), loaded from Google Fonts.

- Display (font-masthead): 800 weight, -0.02em tracking, line-height 1.1.
- Body: 15px, 400/500, line-height 1.5, 45-75 character measure.
- Labels are sentence case, 13px, weight 500. No uppercase tracking, no
  all-caps metadata lines.
- Every figure that aligns uses tabular numerals (font-variant-numeric on
  table cells and the text-data classes).

## Layout and motion

- 1200px max width, 8px spacing base. Sections separate with space, not rules.
- Motion: hover transitions only, 150ms. No perpetual animation. Content is
  never hidden behind JavaScript: missing data shows a labelled placeholder.

## Rules that are not negotiable

- No serif display faces, no monospace labels, no italic accent words.
- No purple, no gradients, no emoji in the UI. The naira mark in figures is
  data, not decoration.
- Map popups follow the same system: white card, Archivo, sentence case,
  tabular figures.
