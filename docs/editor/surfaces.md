# Surfaces: cards, prices and the footer (R34–R36)

One rule draws every box that has a surface (SPEC 2.5 "Surfaces"): `card` and `price` blocks and the site footer.
The solver (`packages/layout/src/composite.ts`, `runs.ts`) and the verifier (`packages/layout-verify/src/checks/
surface.ts`, `runs.ts`) compute it separately; they share no code.

## Padding and parts

- **Equal padding.** A card or price panel fills its box. Its first and last `space(1)` parts are the top and
  bottom padding, and the text is inset 3 em and drawn from 1.5 em, so all four sides get 24 px (`L = 1.5 em`, a
  step of every spacing scale). Text never touches the edge.
- **List markers** of a price's features sit inside the padding: the marker in the em after it, the text from 2.5 em.
- **Hierarchy.** A price reads plan, then amount (display font, 2 s), then the sub-label (`period`, muted), then a
  divider and the features. Each gap is one line or a `space(1)`, so the steps are even.
- **Centred rows (G3).** In a row that centres its boxes (SPEC 5.1), the panel still fills the row's height and
  the content sits in the middle, so the top and bottom padding are alike (at least 24 px) and the sides stay at
  24 px. That is the case for a card beside a taller picture.
- **Height.** Matching surfaces in one row share a height; the verifier's `dead.slack` allows up to two empty
  lines under a surface's content in such a row, and judges anything more as dead space.

- **Band and banner insets (R49).** Section bands and the moving banner follow the tier's inset (SPEC 3.8,
  `docs/editor/spacing.md` "Insets"): bands bleed half a floored section gap, and the banner track is inset by
  16, 20 or 24 px on each side, so no content sits flush at a surface edge.

## The accent edge

The coloured edge is the panel's own top border (`--lp-edge`, `--lp-edge-width`, `apps/editor/src/theme/css.ts`),
so it follows the border radius and never overhangs the corners. The pack decides it (`edge` in
`docs/editor/themes.json`): six packs draw a 3 px accent edge; Letter (`edge: false`) keeps the border's 1 px line. No separate bar is drawn (the theme check forbids box shadows, so a border is the
clipped option).

## Matching widths (runs, `run.span`)

Two or more consecutive `card`, `price` or `number` blocks without a span of their own form a **run**. At every
width all members share one span: the solver tries each span that splits a lane into one to four equal boxes,
solves the run alone at it and keeps the cheapest (ties go wider). So rows are balanced (three across, or two and
two). A row that holds the whole run only needs its members to share a span, so "Try another layout" can still
set a run beside other blocks (Home's two numbers beside the quote). A member left alone on a wrapped row keeps the run's span and sits in the `text` lane, where the page's
text sits; it is not stretched. This is a documented choice: the request offered "left-aligned or balanced", and a
lone member only happens when no balanced split fits, so the text lane's position is used instead of the page's
left edge. A block with its own span (G3's gift cards use span 3) is not in a run, and keeps it.

## Card icon (R36)

- A card has **no icon by default**: no square is drawn and no room is kept for it.
- The card's Block tab has an **Icon** picker: None, cup, bean, leaf, truck, gift, clock, heart, star, map pin,
  mail. They are bundled line drawings (`apps/editor/src/theme/icons.ts`), drawn in the pack's `accent`.
- With an icon, the title starts after an `L` square at its first line, and its line budget allows for it
  (`lines(title, 5)`); the verifier computes the same.
- The starter's cards have no icons: its cards sit beside product pictures, which already say what they are.
- **Migration.** Saved cards load with no icon, so they lose the empty square, and a card whose title wrapped
  because of it may get shorter. Nothing else about a saved card changes.

## Footer (R34)

See `site.md` "Footer". In short: one surface (the footer's section colour, no inner box), a brand column
(site name and info text), a "Shop" column (the menu links), a "Help" column (page links), and a "© year name"
line under a divider. The padding above and below is 48 px each (`space(2)`), with no band below. The columns
start at the content's left edge. R45 adds an optional brand mark, tagline, contact lines, social icons and three
arrangements (columns, centred, compact row); see `site.md` "Footer branding and social links".

## Checks

`yarn test` covers both packages' rules, with red cases. `e2e/builder-07-surfaces.cjs` measures the drawn
canvas at 1440, 820 and 390 px in the Classic and Letter Looks: equal padding, markers inside, no separate accent
bar, rounded panels, no empty icon, equal run widths, the footer's padding, columns and links, and 0 violations.
It also covers the icon picker with undo, Help links with undo, footer links in Preview and the R26 migration.
Screenshots: `docs/layout/e2e-screenshots/builder-07-surfaces/` (`before-*` from the old live site, `after-*`).
`e2e/builder-07-footer-brand.cjs` covers R45 at 1440, 820 and 390 px: the starter's branding, a social link added
(icon drawn, undo and redo), a bad email flagged, the tagline edited, each arrangement picked with 0 violations
and nothing overflowing or overlapping (also at 320 and 2560 px), undo and reload, the icons' hrefs and targets in
Preview, and the one-step branding of a version 4 starter footer. Its shots are `before-brand-*` and `after-brand-*`,
`after-footer-columns|centred|row-1440|390.png` and `after-footer-panel.png` in the same folder.
