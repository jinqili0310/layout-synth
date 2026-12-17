# Themes: colour packs, section colours and placeholder pictures

User request: "provide theme color packs, and only let user use the colors in the theme they pick, generate some
pictures for placeholder, they also need to follow theme color rules and all other rules". A follow-up: "the
images generated should also follow the theme color that's picked for the section".

A pack's **colours** are paint only: they never reach the solver. A pack's **fonts** do (G4, "each pack gets a font
pairing ... handle text measurement so the solver and the verifier stay correct per font"): text is measured in
the pack's fonts, so switching between packs with different fonts changes line breaks and can reflow the page.
`derivePage` reads only `pack.fonts` from the theme. Two packs with the same fonts give byte-identical layouts,
and Classic (Inter/Inter) writes no `fonts` field, so older pages keep their bytes. No AI and no network is
involved: packs are a committed data file, fonts are bundled files, and pictures are seeded procedural SVG drawn
with deterministic maths.

## Fonts (SPEC 2.7, 4.1)

Each pack names a **display** font (headings) and a **body** font (text, lists, cards, buttons and every other
text part). Both come from a fixed list of six bundled fonts, each with its advance-width table in
`docs/layout/data/font-metrics.json` (format 2, all fonts on one unit grid, U = 256000 per em):

| Pack | Display | Body |
|---|---|---|
| Classic | Inter | Inter |
| Harbour | DM Serif Display | DM Sans |
| Orchard | Fraunces | DM Sans |
| Nightshade | Space Grotesk | Inter |
| Signal | Space Grotesk | Space Grotesk |
| Blueprint | Space Grotesk | DM Sans |
| Letter | DM Serif Display | Lora |

- **Bundled fonts only, no system stacks.** A system stack (`Georgia, serif`) measures differently on every
  machine, so the solver could not promise that no text clips. Each bundled font is a Latin woff file with its
  SIL OFL licence next to it, loaded with `@font-face` as "*Name* Layout"; the Download export inlines only the
  pack's two fonts.
- **The solver and the verifier measure in the same fonts, independently.** The solver reads its font tables in
  `packages/layout/src/fonts.ts`; the verifier keeps its own reading in `packages/layout-verify/src/data.ts`.
  The page names its fonts (`page.fonts`), and both measure headings in the display font and everything else in
  the body font. The verifier's red cases (`test/fonts.test.ts`) lay out in one font and verify in another and
  expect a clipped line.
- **Width limits hold in every font.** A word, label or heading limit (SPEC 2.4) is checked in all six fonts, so
  changing the Look never makes a page invalid. The starter's three labels that only fitted in Inter were
  shortened (`model/starterFixes.ts`, migrated once per browser, keeping any user edit).
- **The Look cards** show "Aa" in the display font, a "Text" sample in the body font and the pairing's names.

## Packs (`docs/editor/themes.json`)

A pack is a named set of **roles**, each one hex colour, plus `edge`: whether cards and prices show a 3 px accent
edge as their top border (`false` keeps the 1 px line; `docs/editor/surfaces.md`). The roles are:

| Role | Used for |
|---|---|
| `background` | the page |
| `surface` | cards, fields and buttons |
| `soft` | footers; the "soft" section |
| `line` | hairlines: card and pill outlines, footer rule (decorative, no contrast rule) |
| `field` | things that must be seen: control borders, dividers, chart axis, rating stars |
| `ink`, `muted`, `title` | body text, secondary text, headings |
| `accent`, `onAccent` | numerals, bullets, rules, the accent section; text on the accent |
| `accentSoft` | a light tint of the accent: icon fills, picture highlights |
| `inverse`, `inverseSoft`, `inverseLine`, `onInverse`, `inverseMuted`, `inverseAccent` | the inverted section (dark on a light pack, light on a dark one) |

The packs are:
- Classic: today's colours, so older docs look the same apart from the contrast fixes below.
- Harbour, Orchard, Nightshade (dark), Signal, Blueprint, Letter.

Classic keeps the current colours except where they broke the rules. `field` moves from `#d1d5db` (1.5:1 on
white) to a grey of at least 3:1, so dividers and field borders can be seen.

**Section colours** are role names too. A section is `background` (the default, not stored), `soft`, `accent` or
`inverse`. A shared **scheme** in the data file says, for each section colour, which role fills each paint slot:
`bg`, `surface`, `soft`, `line`, `field`, `ink`, `muted`, `title`, `accent`, `onAccent`, `tint` and the picture
slots `sky`, `far`, `near` and `sun`. For example, in an `inverse` section, `ink` is `onInverse` and `surface` is
`inverseSoft`. So every colour a section shows is one of its pack's roles.

**Contrast rules** live in the same file as pairs of slots. Every pack is checked against every rule, in every
section colour, by a unit test (`apps/editor/test/themes.test.ts`). The rules:
- At least 4.5:1, for text:
  - `ink`, `muted`, `title` and `accent` on `bg` and on `surface`;
  - `ink`, `muted` and `title` on `soft` (footer text, links and brand);
  - `surface` on `title` (primary buttons, the moving banner);
  - `onAccent` on `accent` (step numbers).
- At least 3:1 (WCAG 1.4.11, non-text):
  - `field` on `bg` and on `surface` (controls, dividers);
  - `accent` on `surface` (icon borders, quote rules);
  - the picture's `sky` on the section's `bg`.

## Only theme colours

- The page CSS (`ui/page.css`) and the exported page name no colour at all. They use `var(--lp-…)` slots.
  `theme/css.ts` writes one rule per pack (`.lp-page` plus a `.lp-tone-<role>` rule per section colour); the
  editor injects it, and Download embeds it.
- Editor chrome (panels, cues, selection) keeps its own colours.
- The Style tab's **Look** cards show each pack's swatches and choose the pack.
- The section bar's swatches are the current pack's section roles, drawn in the pack's colours.
- The only colour input is **Your colour** (below). It seeds a whole pack and never paints one element; there is
  no per-element colour anywhere.
- **Docs store names only:**
  - `theme` holds a pack id (or a Your colour id); it is absent for Classic, so older docs' bytes don't change.
  - `tones` holds section role names.
  - `readDoc`, the one place a doc enters the editor, maps the old tone names: `white` becomes `background`, `grey`
    becomes `soft`, `dark` becomes `inverse`, and `accent` stays `accent`.
  - A raw colour (`#rgb`, `#rrggbb`, `rgb()`) maps to the nearest section role of the doc's pack, by distance in
    RGB; any other value is dropped.
  - Old sample pictures (inline SVG with `hsl()` colours) become generated pictures with a seed taken from their
    bytes.

## Your colour (R38)

The last Look card, **Your colour**, lets the user pick one colour. The editor derives a full pack from it
(`theme/customPack.ts`), and from then on it is used exactly like the built-in packs.

- **Input:** a native colour input or a typed hex value (`#rgb` or `#rrggbb`, applied on Enter or blur), a
  Light / Dark base, and a font pairing chosen from the bundled pairings. By default the card starts from the
  current Look's accent, base and pairing. No new fonts are added and no system stacks are used.
- **Stored as an id:** `custom-<rrggbb>-<light|dark>-<pack>`, for example `custom-1d4ed8-light-letter`. `<pack>`
  is the built-in pack whose fonts are used. The id is the doc's `theme`, the same per-page scope as any Look. A
  pick is one undo step and survives a reload. `readDoc` drops a malformed id, and a doc that never had a pick is
  byte-identical to before.
- **Derivation:** deterministic, with no AI and no randomness; the same id always gives the same 17 roles.
  - The pick is converted to OKLCH. The neutrals (bg, surface, soft, line, field, ink, muted, title and the
    inverse roles) take the pick's hue at fixed lightness, with a small, capped share of its chroma, from one table
    per base.
  - `accent` is the pick itself if every contrast rule naming `accent` holds. Otherwise its OKLCH lightness is
    moved, by bisection with the hue and chroma kept, to the nearest value at which they all hold (darker on a
    light base, lighter on a dark one). The same applies to `inverseAccent`. `onAccent` and `accentSoft` follow
    from the accent.
  - Colours outside sRGB are brought in by reducing chroma.
  - When the accent had to move, the card says so, for example "Adjusted for readability: #b58900 → #8e6a00".
- **Everywhere:** because the result is an ordinary pack, the CSS rules, section colours, footer tone, buttons,
  generated pictures, Preview and Download use it unchanged.
- **Checked:**
  - `customPack.test.ts` sweeps hues every 15° × 6 OKLCH lightness × 4 chroma values (586 picks with the edge
    cases `#ffffff`, `#000000`, `#ffff00`, `#b58900` and the sRGB primaries) on both bases. Every contrast rule holds in every section colour, with 0 failures. The test also
    checks determinism, an exact keep, nearest nudges (one step back fails), the id round trip and the storage
    bytes.
  - The independent checker (`e2e/theme-check/custom.cjs`) does not import the derivation. For a `custom-…`
    page it reads the pack back from the page's CSS variables in each section colour, and checks every
    `themes.json` rule against it before the usual colour and contrast walk.
  - `e2e/builder-07-colour.cjs` covers the card, adjusted and kept picks with theme-check and Verify at 390, 820
    and 1440 px, base and pairing switches, undo, determinism, reload, Download and Preview, and byte identity.

## Placeholder pictures (`theme/pictures.ts`)

- `src: "picture:<scene>:<seed>"` is a picture made on demand. Scenes:
  - `landscape`;
  - `sun` (sun and hills);
  - `geometric`;
  - `waves`;
  - `blobs`;
  - `plinth` (product on a plinth);
  - `portrait` (silhouette).
- The generator takes the scene, the seed, the block's aspect and a palette of four hex colours. It returns flat
  shapes: no gradients, no opacity and no filters, so every painted colour is a palette colour. The same input
  always gives the same bytes.
- The palette is the picture slots of the block's section, in the current pack. A picture in an accent section and
  one in a soft section therefore look clearly different, while both stay inside the pack.
- The first shape is a full-size `sky` rectangle, which the rules keep at 3:1 or more against the section, so the
  picture's edge is always visible.
- Pictures are drawn inline as SVG at the block's own aspect, which is already one of the SPEC 2.4 aspects
  (portrait 2:3 to panorama 4:1), with `xMidYMid slice` like `object-fit: cover`. The solver's crop rules are
  unchanged.
- No network: the same code runs in the editor and in the downloaded page's runtime.
- Used for:
  - the samples and random pages, which were striped or `hsl()` pictures before;
  - every new image block;
  - the "Placeholder picture" tile in the Add palette, which has a Shuffle button for another seed;
  - the image Block tab, which also has a Shuffle button.
- Changing the pack or a section's colour redraws the pictures with the same seed.

## Enforcement

- **Build time:** `themes.test.ts` checks:
  - every role is a valid hex in every pack;
  - every scheme slot names a known role;
  - every contrast rule holds in every pack × section colour.
  It also covers role mapping, generator determinism, aspects and palette use, and that `derivePage` ignores the
  theme over fuzzed docs.
- **Independent check** (`e2e/theme-check/check.cjs`): it shares no code with the editor and reads `themes.json`
  itself. On the rendered page and the Download export, at several widths and under each pack, it walks the page
  and asserts:
  - every computed `color`, `background-color`, border colour, SVG `fill` and `stroke` is a colour of the pack
    (or transparent);
  - every SVG fill of a picture is a colour of that picture's own section scheme, and its sky contrasts at least
    3:1 with the section;
  - every text element's colour against the background actually behind it meets 4.5:1, or 3:1 for text of 24 px
    and up. "Behind it" is the first opaque ancestor; else an opaque shape drawn under the visible (clipped) centre
    of the text, such as the moving banner's plate; else the section band; else the page.
- **Red-case self-tests** (`e2e/theme-check/selftest.cjs`): an off-pack colour, a low-contrast pair, low-contrast
  text over a plate and a picture with a foreign fill must each fail; clean pages in a light and a dark pack pass.
- The layout verifier reports 0 violations under every pack, in that pack's fonts, and the design proof stays at
  0 failed.

## Tests

- **Unit:** pack data and contrast, scheme resolution, role mapping in `readDoc`, generator determinism, aspects
  and palette, colour-independent geometry (only `fonts` differs between packs), and every starter page verifying
  in every pack's fonts.
- **e2e `builder-07-fonts.cjs`:** the Look cards name each pairing; the canvas draws headings in the display font
  and text in the body font; each pack verifies with 0 violations at 390, 820 and 1440 px; the browser's line
  widths match the solver's measure per font; Download embeds only the pack's two fonts.
- **e2e `builder-06-theme.cjs`** (in `yarn editor:e2e`, after the checker's self-tests):
  - Look cards switch the pack; the page recolours live.
  - The independent check passes on the canvas and on the Download export under every pack at 390, 820 and
    1440 px.
  - Changing one section's colour changes only that section's pictures; the others are byte-identical.
  - Shuffle changes the seed.
  - The website sample (banner, buttons, cards, footer) passes under every pack at 390 and 1440 px.
  - One fuzz page per pack (Tools > Random page in developer mode, from `@layout-synth/layout/fuzz`, the packs rotated in) passes the
    check at 390 and 1440 px and gives `Verified: 0 violations`.
  - Block rectangles are identical under every pack at every width checked.
