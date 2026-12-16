# Layout synthesizer: specification

Status: version 2 (session 4 of 5 replaced the output format of section 5, `layout/1`, with `layout/2`; see
section 10; the builder added composite blocks, hints, per-role spacing and, last, page fonts, 2.7 and 4.1).
Version 1 was written in session 1. This is the contract that the solver (`packages/layout`), the
verifier (`packages/layout-verify`) and the editor (`apps/editor`) are built against. Two people implementing
it independently must produce identical numbers; where this text and a data file disagree, the data file wins
and this text has a bug. The one exception is the scale tables of `presets.json`: section 3.5 is normative, so a
preset that disagrees with it is a data bug, and a verifier rejects it.

Files that are part of the contract:

| File | What it is |
| --- | --- |
| `docs/layout/SPEC.md` | This document. |
| `docs/layout/schema/page.schema.json` | Shape of the page input (section 2). |
| `docs/layout/schema/layout.schema.json` | Shape of the layout output (section 5). |
| `docs/layout/schema/report.schema.json` | Shape of the verifier's report (section 9). |
| `docs/layout/data/presets.json` | Normative frame tables per heuristic (section 3). |
| `docs/layout/data/devices.json` | Device table for the image height cap (section 7). |
| `docs/layout/data/limits.json` | Input limits (section 2.4). |
| `docs/layout/data/font-metrics.json` | Advance widths of the bundled fonts (section 4). |
| `docs/layout/data/fonts/` | The bundled font files and their licences (SIL OFL 1.1). |

`scripts/layout/build-data.ts` regenerates `presets.json` and `font-metrics.json` (`yarn layout:data`). It
documents how the numbers were chosen; the JSON it writes is what counts.

## 1. Conventions

- All lengths are integer CSS pixels. All arithmetic in this spec is exact integer arithmetic; where a ratio
  appears it is a pair of integers `[num, den]` and inequalities are cross-multiplied. No floating point is
  needed anywhere to verify a layout.
- `floor(a / b)` and `ceil(a / b)` are on exact rationals (for positive `b`). `ceilTo(x, u) = u * ceil(x / u)`.
- A viewport width `w` is an integer in `[320, 2560]` (`limits.json` `widths`). Layout depends on `w` only.
- Intervals of widths `[a, b]` are inclusive at both ends.
- Columns, rows, boxes and steps are indexed from 0.

## 2. Page input

A page (`page.schema.json`, `"format": "layout-page/1"`) is a heuristic, an optional spacing `density` and
optional per-role `spacing` offsets (2.1), an optional `variant` (2.6), optional `fonts` (2.7), an optional
`composition` (2.8) and an ordered list of blocks.

### 2.1 Heuristic

`{"kind": "golden"}` or `{"kind": "modular", "ratio": R}` with `R` one of `minor-third`, `major-third`,
`perfect-fourth`, `augmented-fourth`, `perfect-fifth`. The **preset key** is `golden` for the first form and
`R` for the second. It selects one entry of `presets.json`.

`density` is `"tight"`, `"normal"` or `"roomy"`; absent means `"normal"`. It moves the margin, gutter and gaps
one step down or up the preset's spacing scale (3.5) and changes nothing else: type, line heights, lanes and
`Cmax` are the same at every density. A page without `density` and the same page with `"normal"` give the
same layout.

`spacing` is an object with optional integer fields `margin`, `gutter`, `rowGap` and `sectionGap` (the
**spacing roles**), each in `[-8, 8]`, and no other fields; an absent field is 0, and `{}` is the same as no
`spacing`. It moves each role that many further steps along the spacing scale, on top of the density: the
**step** of role `f` is `o(density) + spacing[f]`, with `o` = -1 for `tight`, 0 for `normal` and +1 for `roomy`
(3.5). Like the density it changes nothing else. A density `d` is therefore exactly a `spacing` with all four
fields equal to `o(d)`, and a page without `spacing` gives the same layout as before `spacing` existed. A page
whose steps break a spacing rule of 3.5 is invalid (2.4).

### 2.2 Blocks

Every block has an `id` (unique within the page) and a `kind`:

| Kind | Fields | Meaning |
| --- | --- | --- |
| `text` | `text`, optional `minWidth`, `maxWidth` | A paragraph. |
| `heading` | `level` (1 to 3), `text` | A heading. Headings have no width bounds: they always take the full lane. |
| `image` | `src`, optional `alt`, `caption`, `aspect` `[an, ad]`, optional `cropTolerance`, `minWidth`, `maxWidth`, `bleed`, `slant` | An image with intrinsic aspect `an / ad` (width / height). `bleed` and `slant` are booleans (2.8). `caption` is words (below) drawn under the picture, inside the image box (3.4, 5.1). |
| composite | see 2.5 | A list, quote, question and answer, divider, buttons, menu bar, card, big number, price, chart, rating, step-by-step form, form, footer, moving banner or hero. |

Defaults: `minWidth` = 0, `maxWidth` = unbounded, `cropTolerance` = 15 (percent). An image without `caption` has
no caption; a page without captions lays out exactly as before captions existed.

`text` is a sequence of words separated by single spaces (U+0020), with no leading or trailing space. A word
is a non-empty run of supported characters: U+0021 to U+007E and U+00A1 to U+00FF except U+00AD. Line breaks,
tabs, non-breaking spaces and soft hyphens are not allowed; the editor (session 5) normalises input to this
form.

### 2.3 Order

The blocks' array order is the reading order. Every layout places every block exactly once, in this order
(section 6, `coverage.blocks`).

### 2.4 Input limits

A page is **valid** when it satisfies `page.schema.json` and all of the following. The solver rejects an
invalid page with a message naming the block and the rule; the verifier reports `input.schema` or
`input.limit` and checks nothing else.

| Rule | Limit (`limits.json`) |
| --- | --- |
| Number of blocks | at most 1000 |
| Block ids | unique; `^[A-Za-z0-9_-]{1,64}$` |
| Text length | at most 5000 characters (text), 200 (heading) |
| Word width, text | `advance_f(word) <= 14 * U` in every font `f` (14 em; 224 px at 16 px) |
| Word width, heading | `2 * advance_f(word) <= 15 * U` in every font `f` (7.5 em) |
| Image aspect terms | `an`, `ad` integers in `[1, 10000]` |
| Image aspect range | `2/3 <= an/ad <= 4`, i.e. `3 * an >= 2 * ad` and `an <= 4 * ad` |
| Crop tolerance `t` | integer percent in `[10, 50]` |
| Croppable to square or wider | `an * (100 + t) >= 100 * ad` |
| Caption | at most 200 characters; every word `advance_f(word) <= 8 * U` (8 em; `captionChars`, `captionWordEm`) |
| `minWidth` | integer in `[0, 224]` |
| `maxWidth` | integer `>= 720` (or absent) |
| `spacing` | each field an integer in `[-8, 8]`; the tiers at the page's density and spacing obey the spacing rules of 3.5 |

`advance_f(word)` and `U` are defined in section 4. Every width limit, here and for composite blocks below, is
checked in **every** font of 4.1, not only in the fonts the page names, so a page's validity does not depend
on its `fonts` (2.7): changing them never makes a valid page invalid. The last image rule means a portrait image is accepted only when its
crop tolerance lets it be shown in a square box (a 3:4 photo needs `t >= 34`). Section 8 shows why each limit
is needed.

Composite blocks (2.5) have their own limits, in `limits.json` under `composite`, each in every font `f`: every
word of their text is at most 8 em (`advance_f(word) <= 8 * U`); a **label** is words with
`advance_f(label) <= 9 * U` (spaces included) and at most 40 characters; a **display word** is a single word
with `2 * advance_f(word) <= 9 * U` (4.5 em) and at most 12 characters; a **title word** is a word with
`2 * advance_f(word) <= 13 * U` (6.5 em, so at most 13 em at the title's `2s`), and every word of a hero's
`title` is one; the lengths and counts of the table in 2.5.

### 2.5 Composite blocks

A composite block is drawn as a stack of **parts**, top to bottom, all at the tier's `textSize` `s` and
`textLineHeight` `L` (3.4), in a box of width `W`, measured in the page's body font (2.7, 3.4): `advance` below
is that font's. `U` is `unitsPerEm` (4.1). A part is one of:

| Part | Height | Overflow |
| --- | --- | --- |
| `lines(x, i)` | The words of `x` broken as in 4.3 at size `s` with measure `W - i*s - 1` (inset `i` em): `lines * L`. | A word overflows that measure. |
| `chips(X, p)` | The labels `X` broken as in 4.3 at size `s` and measure `W - 1`, where each label is one unit of advance `advance(label) + 2*p*U` and the space between units is `U` (one em): `lines * (p + 1) * L`; 0 when `X` is empty. | A unit overflows the measure. |
| `chips(X, 0, K)` | As `chips(X, 0)`, the labels followed by one unit of advance `3U/2` for each entry of `K` (an icon: `1.5 s` wide, `L` in every tier, so it is drawn `L` square); `lines * L`, 0 when both are empty. `icons(K)` is `chips([], 0, K)`. | A unit overflows the measure. |
| `display(x, i)` | One line of the word `x` at size `2s`: `2L`. | `2 * advance(x) * s > (W - i*s - 1) * U`. |
| `title(x, i)` | The words of `x`, measured in the page's **display** font, broken as in 4.3 at size `2s` and measure `W - i*s - 1`: `lines * 2L`. | A word overflows that measure. |
| `bar(F)` | A menu bar's brand and links placed by the arrangement `F` (Menu bar arrangements, below): `2L` when it draws `centred`, else `L`. | Its compact form does not fit. |
| `space(k)` | `k * L`. | Never. |
| `plot` | `k * L` with `k = min(12, max(4, floor(W / (3L))))`. | Never. |
| `columns(C1, C2, C3)` | Three lists of parts, laid side by side on the grid when they fit, else stacked; see below. | Only when stacked and a part overflows. |

**Columns.** Only the footer has a `columns` part, and a footer always fills the `full` lane (3.3), so its box
is the whole grid. In a tier of `n >= 8` columns with gutter `g`, write `sh = W - (n - 1) * g` and, for grid
column `i`, `S(i) = i*g + floor(i * sh / n)` and `E(i) = i*g + floor((i + 1) * sh / n)`: its left and exclusive
right edge from the box's left (3.2). Column `C1` takes grid columns `0 .. n/2 - 1`, `C2` takes `n/2 .. 3n/4 - 1`
and `C3` takes `3n/4 .. n - 1` (6, 3 and 3 of 12; 4, 2 and 2 of 8), each of width `E(last) - S(first)`. Side by
side, the height is the largest of the three columns' heights, each the sum of its parts' heights at its own
width. When `n = 4`, or a part of any column overflows its column, the columns are **stacked** instead: the
non-empty ones in order, each at the box width `W`, with `space(1)` between consecutive ones; the height is the
sum. An empty column (no parts) keeps its grid columns side by side and takes no room stacked.

A part listed with `?` is present only when its optional field is. The **need** of the box is the sum of its
parts' heights; it is a multiple of `L`. Fields and parts (counts and lengths are inclusive; "words" are 2.2
words of at most 8 em; "label" and "display word" are defined in 2.4):

| Kind | Fields | Parts |
| --- | --- | --- |
| `list` | `style` (`bulleted` or `numbered`), `items`: 1 to 12 words of at most 300 characters | `lines(item, 2)` for each item |
| `quote` | `text`: words, at most 1000; optional `cite`: words, at most 100 | `lines(text, 2)`, `lines(cite, 2)?` |
| `qa` | `question`: words, at most 200; `answer`: words, at most 2000 | `lines(question, 0)`, `lines(answer, 0)` |
| `divider` | none | `space(1)` |
| `buttons` | `labels`: 1 to 3 labels | `chips(labels, 1)` |
| `menu` | `brand`: label; `links`: 0 to 6 labels; optional `arrangement`: `split`, `middle`, `centred`, `button` or `compact`; optional `logo`: an integer from 3 to 12 | `chips([brand, ...links], 0)`, `space(1)`, the brand's unit `(logo + 1) U / 2` wider when there is a `logo`; with an `arrangement`, `bar(arrangement)`, `space(1)` (Menu bar arrangements, below the table) |
| `card` | `title`: words, at most 100; `text`: words, at most 500; optional `icon`: one of `cup`, `bean`, `leaf`, `truck`, `gift`, `clock`, `heart`, `star`, `pin`, `mail` | `space(1)`, `lines(title, 3)` (`lines(title, 5)` with an `icon`), `lines(text, 3)`, `space(1)` |
| `number` | `value`: display word; `label`: words, at most 200 | `lines(label, 0)`, `display(value, 0)` |
| `price` | `plan`: words, at most 60; `amount`: display word; optional `period`: words, at most 30; `features`: 0 to 8 words of at most 120 | `space(1)`, `lines(plan, 3)`, `display(amount, 3)`, `lines(period, 3)?`, `space(1)` when there is a feature, `lines(feature, 4)` for each feature, `space(1)` |
| `chart` | `title`: words, at most 100; `bars`: 1 to 12 of `{label, value}`, `label` a label, `value` an integer in `[0, 10^9]` | `lines(title, 0)`, `plot`, `space(1)` |
| `rating` | `question`: words, at most 200 | `lines(question, 0)`, `space(2)` |
| `steps` | optional `title`: words, at most 100; `steps`: 2 to 6 labels | `lines(title, 0)?`, `chips(steps, 1)`, `space(6)` |
| `form` | `title`: words, at most 100; `fields`: 1 to 16 entries (Forms, below); `submit`: label | `lines(title, 0)`, the parts of each entry (Forms, below), `chips([submit], 1)` |
| `footer` | optional `brand`: label; optional `mark`: `true`; optional `tagline`: words, at most 80; `text`: words, at most 500; optional `contact`: 0 to 4 words of at most 80 characters; `links`: 0 to 6 labels; optional `linksTitle`: label; optional `help`: 0 to 6 labels; optional `helpTitle`: label; optional `social`: 0 to 8 distinct of `instagram`, `facebook`, `tiktok`, `x`, `youtube`, `pinterest`, `linkedin`, `email`; optional `note`: words, at most 100; optional `arrangement`: `columns` (the default), `centred` or `row` | By `arrangement`, below the table |
| `banner` | `items`: 1 to 8 labels | `space(2)` (the items scroll sideways and are clipped, so they never overflow) |
| `hero` | `title`: title words, at most 120; optional `text`: words, at most 600; `labels`: 0 to 3 labels | `title(title, 0)`, `lines(text, 0)?`, `space(1)`, `chips(labels, 1)` |

**Footer arrangements.** `B` is the brand part: `lines(brand, 2)` when there is a `mark`, else `lines(brand, 0)`,
and nothing without a `brand` (a `mark` without a `brand` draws nothing). `N` is `space(1)` and `lines(note, 0)`
when there is a `note`, else nothing. `I` is `space(1)` and `icons(social)` when there is a social entry, else
nothing. `T` is `lines(tagline, 0)?`, `lines(text, 0)` and `lines(contact, 0)` for each contact line.

| `arrangement` | Parts |
| --- | --- |
| `columns` | `space(2)`, `columns(C1, C2, C3)`, `N`, `space(2)`; `C1` is `B`, `T`, `I`; `C2` is `lines(linksTitle, 0)?` and `lines(link, 0)` for each link, and is empty when there are no links; `C3` is the same for `helpTitle` and `help` |
| `centred` | `space(2)`, `space(2)` when there are a `mark` and a `brand`, `lines(brand, 0)?`, `T`, `space(1)` and `chips([...links, ...help], 0)` when there is a link, `I`, `N`, `space(2)` |
| `row` | `space(2)`, `chips([brand?, ...links, ...help], 0, social)`, `N`, `space(2)`, the brand's unit `2U` wider when there is a `mark` |

A `centred` footer draws each line and each row of chips centred in the box, and no column titles; a `row`
footer draws no tagline, text or contact lines (they stay in the block, for the other arrangements). A mark is
the brand's initial on a shape in the accent role, `L` square at the start of the brand's line (its unit's start
in a `row`), or `2L` square centred in its `space(2)` in a `centred` footer. An icon is a bundled line drawing of
its platform; what it links to is the renderer's (a link a merchant gives), not the block's.

**Menu bar arrangements.** A menu bar without an `arrangement` is one run of chips that wraps (the table). With
one, its first part is `bar(F)`: one line, or two when it draws `centred`, in which the brand and the links are
placed by `F` and never wrap. With `U` units to the em, `b` is the brand's advance (with a `logo` `m`, plus
`(m + 1) U / 2`), `l_i` the links' advances,
`R(x...)` a run (the advances plus `U` between neighbours), `Λ = R(l_0 ... l_n-1)`, `Λ' = R(l_1 ... l_n-1)`, the
button `β = l_0 + 2U` and the menu button `K = 3U/2`. `fits(x)` is `x * s <= (W - 1) * U`, the measure of 4.3.

| `F` | Drawn as | It fits when |
| --- | --- | --- |
| `split` | the brand at the left, the links' run ending at the right edge | `fits(b + 2U + Λ)` |
| `middle` | the brand at the left, the links' run centred in the box | `fits(2 * (b + 2U) + Λ)` |
| `centred` | the brand centred on the first line, the links' run centred on the second | `fits(b)` and `fits(Λ)` |
| `button` | the links after the first at the left, the brand centred, the first link as a button `β` wide ending at the right edge | `fits(2 * max(Λ', β) + b + 4U)` |
| `compact` | the brand at the left, a menu button `K` wide ending at the right edge; the links are in the list it opens | always |

A bar draws `F` when it has a link and `F` fits at `W`; otherwise it **collapses** to `compact`, one line, and
without links it draws no menu button. `bar(F)` overflows when the compact form does not fit: `fits(b + U + K)`
with links, `fits(b)` without. So every arrangement keeps at least an em between its brand, links and buttons at
every width, nothing wraps or overlaps, and a narrow box gets the compact form by rule. `beta` is 0 for every
menu bar: its brand sits on its first line.

**Logo.** A menu bar's `logo` `m` is a box `m/2` em wide and at most `L` tall at the start of the brand's chip, then
half an em before the brand's text; the brand's advance grows by `(m + 1) U / 2` wherever it is measured (its chip,
and `b` above), so a logo never overlaps the links and collapses the bar by the same rule. A renderer draws the
logo's picture inside that box keeping its aspect ratio (scaled down to fit, never past the box).

Composite blocks have no width bounds. How a renderer draws the parts inside their heights (bullets, rules,
icons, inputs, bars, stars) is free, provided nothing leaves the part: text and chips are drawn on the lines
computed above, as in 4.4.

**Surfaces.** `card` and `price` boxes are drawn as *surfaces*: a panel filling the box. Their `space(1)` first
and last parts are the top and bottom padding, and their text parts are inset 3 em and drawn from 1.5 em, so all
four sides are padded alike (`L = 24` and `1.5 * s = 24` px in every tier, a step of every spacing scale). A
price's features are inset 4 em: a marker in the em after the padding, the text from 2.5 em. A card's `icon`
sits at the start of the title's first line, `L` square, and the title is drawn from 3.5 em. The footer's
surface is its section: its first and last `space(2)` parts pad the top and the bottom alike (48 px), the
`space(1)` of `N` holds the divider above the `note`, and its columns start at the box's left edge, the content's.

**First baseline.** Every box that draws text has a *first baseline*: where the first line of text sits,
measured from the box's top. All text in a row is set at `textSize` on `textLineHeight` `L` (3.4; headings are
alone in their rows), so a first baseline is fixed by how far down the box its first line starts, in half
lines. That offset `beta` (an integer number of half lines) is:

- a text box: 0;
- a composite box: walk its parts from the top, adding `2k` for each `space(k)` and skipping a `chips` part with
  no units (no labels and no icons); at the first `lines`, `columns` or `bar` part add 0, at the first non-empty `chips(X, p)` part add `p` (a chip's label
  is centred in its `(p + 1) * L` line). No kind's first text-bearing part is a `display` or a `plot`. Kinds
  without text (`divider`, `banner`) have no first baseline, and neither has `hero`, whose first part is a
  `title` at twice the text size: it reads as a heading, not along its siblings' line;
- an image box: none.

So `beta` is 0 for `list`, `quote`, `qa`, `menu`, `number`, `chart`, `rating`, `form` and `steps` with
a title; 1 for `buttons` and `steps` without a title; 2 for `card` and `price`; 4 for `footer`, and 8 for a
`centred` footer with a `mark` and a `brand`. Two boxes of a row that
both have a first baseline must have equal `beta` (6.4, `align.firstBaseline`): siblings read along one line.
This is why `number` puts its label above its value (a `2s` display line cannot share a baseline with body
text) and draws its accent rule inside the label's line, and why cards and prices share a row with each other
but not with text.

#### Forms

A form's `fields` are 1 to 16 **entries**, at least one of them a field. An entry is one of:

- a **label** (the original form): a field with that label and a one-line text control;
- a **field** `{id, type, label, help?, placeholder?, required?, options?, when?}`: `id` matches
  `^[a-z][a-z0-9-]{0,31}$`; `type` is one of `short`, `long`, `email`, `phone`, `number`, `date` (text types),
  `radio`, `dropdown`, `checkboxes` (choice types, which need `options`: 2 to 8 labels, no two equal ignoring
  case, and only they may have options) or `yesno` (whose options are `Yes` and `No`); `help` is words, at most
  200; `placeholder` is a label; `required` is a boolean;
- a **section** `{id, section, when?}`: `section` is its title, words, at most 100. The entries after a section,
  up to the next section, are its fields; a section must have at least one.

The ids of a form's fields and sections are unique within it. Parts, by entry:

| Entry | Parts |
| --- | --- |
| label | `space(3)` |
| field | `lines(label, 0)` (with ` *` appended to the label when `required` is true), `lines(help, 0)?`, then by `type`: `space(4)` for `long`; `lines(option, 2)` for each option of `radio` and `checkboxes`; `chips(["Yes", "No"], 1)` for `yesno`; `space(2)` for every other type |
| section | `space(1)`, `lines(section, 0)` |

A form's first part is still `lines(title, 0)`, so its `beta` stays 0.

**Conditions.** `when` is `{match?, rules}`: `match` is `all` (the default) or `any`, and `rules` is 1 to 4
rules `{field, op, value?}`. `field` is the id of a field (not a section) that comes **before** the entry that
carries the rule, so a form's conditions can never form a cycle; a rule may name a field that has a condition
of its own, so conditions chain. `op` and `value` must agree with the named field's type:

| `op` | `value` | Allowed on |
| --- | --- | --- |
| `answered`, `empty` | none | every type |
| `is`, `is-not` | a label; for a choice type or `yesno`, one of its options | every type except `checkboxes` and `number` |
| `is`, `is-not` | a number | `number` |
| `any-of` | 1 to 8 of its options | `radio`, `dropdown`, `checkboxes`, `yesno` |
| `contains` | a label; for `checkboxes`, one of its options | text types except `number`, and `checkboxes` |
| `more-than`, `less-than` | a number | `number` |

Numbers are finite with absolute value at most `10^9`. A rule's value is checked against the field's type,
never against an answer, so a valid page stays valid whatever a visitor types.

**Answers and visibility.** An answer is a string for every type except `checkboxes`, whose answer is the set of
checked options. It is **empty** when it is the empty string after trimming spaces, or the empty set. Entries
are decided in order. A section is **on** when its `when` holds (or it has none). A field is **shown** when it is
not in a section that is off and its `when` holds (or it has none). A section is **shown** when it is on and at
least one of its fields is shown. A field that is not shown counts as empty in every later rule, and it is not
validated or submitted. A rule holds as follows, comparing strings after trimming and ignoring case:
`answered` when the answer is not empty, `empty` when it is; `is` when the answer equals `value` (numerically for
`number`, where an answer that is not a number equals nothing) and `is-not` when `is` does not hold; `any-of`
when the answer, or for `checkboxes` one of its checked options, is one of the values; `contains` when the answer
contains `value` as a substring, or for `checkboxes` when `value` is checked; `more-than` and `less-than` when the
answer is a number greater or less than `value`. `when` holds when all its rules hold (`all`) or at least one does
(`any`).

**Layout of a visibility state.** The solver never evaluates conditions: it lays out every entry it is given,
so the layout of a page is its **all-shown** state. A renderer that shows a form with some entries hidden draws
the **projection** of the page for that state: each form keeps only its shown entries, and every `when` is
dropped. The projection is itself a valid page (the first field of a form has no earlier field to name, so it
is always shown), and the renderer draws the solver's layout of the projection, which the invariants of
section 6 hold for like any other.

**The states the verifier checks.** For each form, the verifier enumerates **candidate answers** for every field
that a rule names, and takes every combination of them:

- `radio`, `dropdown`, `yesno`: empty, and each option;
- `checkboxes`: every subset of the options that rules on it mention, and one unmentioned option alone when
  there is one;
- `number`: empty; each distinct number its rules mention, the midpoint of each two neighbours, the least minus
  1 and the greatest plus 1 (`0` when they mention none);
- other text types: empty; each value its rules mention; all its `contains` values joined by spaces; and the
  first character from U+0021 to U+00FF that occurs in none of its rules' values, ignoring case.

The form's states are the distinct sets of shown entries those combinations produce, plus the all-shown state.
When a form's combinations exceed **4096** (`composite.kinds.form.states`), the verifier checks instead: all
conditional entries hidden, all shown, and each conditional entry shown alone (with its section). A page's states
are every combination of its forms' states, up to the same bound; past it, each form's states are checked with
every other form in its all-shown state. The verifier asks the caller for the layout of each state's projection
(`verifyFormStates`), so it checks the solver's layouts without importing the solver.

**Rendering a state.** A renderer starts a form in the state of empty answers. When an answer changes the set
of shown entries, it draws the solver's layout of the new state's projection; it may move boxes to their new
places over at most 180 ms, and moves nothing when the reader prefers reduced motion. Only shown fields are
validated: a hidden required field never holds a submission back. A submission holds the shown fields' non-empty
answers only. Whatever motion it uses, the page it rests on is the solver's layout of a valid page (the
projection), so the invariants of section 6 hold whenever the page is still.

### 2.6 Hints

Hints say what the author would like; they are terms of the cost (`docs/layout/COST.md` 1.3), never
constraints, so they change which feasible layout is cheapest and nothing else. Feasibility (8) and the
invariants (6) do not mention their values, and the verifier only checks that those are in range. One fact about
a hint is a rule: a block with a `span` of its own has been resized, so the default-lane rule (3.7,
`default.lane`) does not bind it.

| Field | On | Value | Meaning |
| --- | --- | --- | --- |
| `beside` | every block except headings (no effect on menu bars and footers, 3.3) | `true` or `false` (default `false`) | The block would rather not start a row: it sits beside the block before it when that is not too costly. |
| `span` | every block except headings (no effect on menu bars and footers, 3.3) | integer 1 to `hints.spanColumns` (12) | Preferred width, in twelfths of the content width. When unset, the kind's default span (3.7) is the preference, if it has one. |
| `variant` | the page | integer 0 to `hints.variants - 1` (0 to 3, default 0) | Which cost profile the page uses: the editor's "try another layout". |
| `variant` | every block | integer 0 to 3 (default: the page's `variant`) | Which cost profile the rows this block starts use: the editor's "try another" for one section, which sets it on each block of the section. A row's profile is its first block's. |

Hints count only in tiers of 8 or more columns; on phones blocks stack as the other costs decide. A span hint
of `s` twelfths prefers `max(1, floor((2 s n + 12) / 24))` columns in a tier of `n` columns (`s n / 12`
rounded half up). Since a row fills its lane (3.3, `fill.lane`), a lone box can only take a lane's width: a span
hint is met inside rows of several boxes, or by choosing a wider lane. In a ratio row (3.6) the hint is
compared with the box's nominal `span`.

### 2.7 Fonts

`fonts` is an object with optional fields `display` and `body`, each the `id` of a font in
`font-metrics.json` (4.1), and no other fields; an absent field is `"inter"`, and `{}` is the same as no
`fonts`. Headings are measured and drawn in the **display** font; text and composite blocks in the **body**
font (3.4). Unlike hints, fonts are part of the geometry: a heading or a paragraph may need a different number
of lines in another font, so boxes may change height and the solver may choose other rows. A page without
`fonts` lays out exactly as before fonts existed. The width limits of 2.4 hold in every font, so any `fonts` is
valid for any valid page.

### 2.8 Composition

`composition` is one of `"calm"`, `"lively"` and `"daring"`; absent is `"calm"`. It changes no cost and no size
rule. It decides three things, and only in tiers of 8 or more columns (on phones blocks stack as before):

1. **Which rows may be centred.** A row of two or more boxes is **centrable** when
   - `calm`: a box other than the first is a block with `beside: true` (2.6);
   - `lively`: as `calm`, or a box is an image;
   - `daring`: always.

   A centrable row may be **centred** (`align: "centre"`, 5): each text, heading or composite box draws its
   content in the middle of the row's height instead of at its top, and images fill the height as always. A
   row is centred only when it has to be: at its height `H` its boxes would break `align.firstBaseline` or
   `dead.slack` drawn from the top (6.4, 6.5). A centred row with no image is at most one text line taller
   than its tallest content (`dead.centre`); with an image its height is bounded by the image rules as usual.
   This is how a picture and a short text, or two composites of different heights, sit side by side as the
   author asked, without empty space under the shorter one.
2. **Whether pictures bleed.** An image's `bleed`, when absent, is `true` in `daring` and `false` otherwise.
   An image box that bleeds and touches the first or last column of the tier is drawn one margin `m` wider on
   that side (5.1): at `w <= Cmax + 2m` that is exactly to the edge of the viewport; above it, where the
   content is centred in wider space, it reaches `m` into the space beside the content.
3. **Whether pictures are slanted.** An image's `slant`, when absent, is `true` in `daring` and `false`
   otherwise. A slanted image box has one edge cut on a slant (5.1): the edge facing its neighbour in the row,
   or its bottom edge when it is alone.

Bleed and slant are drawing only: the row's heights and the image rules are evaluated on the drawn width (6.5),
so the picture is never cropped or capped more than the rules allow, and nothing else moves.

## 3. Frame

The frame is everything that depends only on the preset and `w`. All values come from `presets.json`
(`presets[key]`). Each preset has:

- `baseline` `b`: the vertical grid unit (4 or 8).
- `maxContentWidth` `Cmax`.
- `typeScale`: five font sizes; `typeScale[0]` = 16 is body text.
- `spacingScale`: the allowed gaps and margins, every member a multiple of `b`.
- `ratio` `r`: the heuristic's ratio. The integer tables below are derived from it by 3.5, which is normative.
- `split`: the preferred two-way span ratio (for the cost function, session 2). Not checked by the verifier.
- `ratioPowers`: `[P1, P2, P3, P4]`, `Pk = roundHalfUp(10^6 * r^k)`: the powers of the ratio as exact
  integers, for ratio rows (3.6) and sibling ratios (6.5, `ratio.siblings`). Write `P0 = 10^6`.
- `tiers`: three entries, one per column count, each with `columns` `n`, the width range `[minWidth, maxWidth]`
  it applies to, `margin`, `gutter`, `rowGap`, `sectionGap`, `textSize`, `textLineHeight`, `headingSizes`
  (index `level - 1`), `headingLineHeights` (same index) and `lanes`.
- `densities`: `tight` and `roomy`, each three entries (same order as `tiers`) of `margin`, `gutter`, `rowGap`
  and `sectionGap`. The tier at a density is the entry of `tiers` with those four fields replaced; `normal` is
  `tiers` itself. They are the steps of 3.5 at one step down and up; a page's `spacing` (2.1) moves the same
  fields by per-role steps computed from `tiers` and `spacingScale` the same way.

### 3.1 Tier

The tier at `w` is the tier whose `[minWidth, maxWidth]` contains `w`: 4 columns for 320 to 559, 8 columns for
560 to 1023, 12 columns for 1024 to 2560 (the same in every preset), at the page's density and spacing (2.1,
3.5). Write `n`,
`m` (margin), `g` (gutter) for its values.

### 3.2 Content width and columns

```
C(w)  = min(w - 2*m, Cmax)            content width
x0(w) = floor((w - C) / 2)            left edge of column 0
A(w)  = C - (n - 1) * g               width shared by the n columns
L(i)  = x0 + i*g + floor(i * A / n)        left edge of column i
R(i)  = x0 + i*g + floor((i + 1) * A / n)  right edge of column i (exclusive)
```

`R(i) + g = L(i + 1)` for every `i`, so boxes on adjacent spans are separated by exactly one gutter. The space
left and right of the content (`x0` and `w - x0 - C`) is margin, not dead space.

### 3.3 Lanes

A lane is a centred, contiguous range of columns `[first, last]` (`tiers[].lanes`):

| Columns | `text` | `wide` | `full` |
| --- | --- | --- | --- |
| 4 | 0 to 3 | 0 to 3 | 0 to 3 |
| 8 | 2 to 5 | 1 to 6 | 0 to 7 |
| 12 | 3 to 8 | 2 to 9 | 0 to 11 |

Every row is in exactly one lane and fills it (section 6, `fill.lane`). Space beside a narrower lane is margin.

A heading, a menu bar (`menu`) or a footer (`footer`) **stands alone**: its box is the only box of its row and
the row is in the `full` lane (section 6, `heading.row` and `alone.row`). A menu bar or footer is the bar across
the top or bottom of a site page, so it never shares a row with content. A divider or a moving banner (`banner`)
with no `span` of its own also stands alone (`alone.row`): it is a band across the page until the author resizes
it, after which its `span` places it like any other block (2.6, 3.7).

### 3.4 Type, line heights and gaps

- A text box's font size is `textSize` (16) and its line height `textLineHeight`, in the body font (2.7).
- A heading of level `l` has font size `headingSizes[l-1]` and line height `headingLineHeights[l-1]`, in the
  display font.
- A composite box (2.5) has font size `textSize` and line height `textLineHeight`, in the body font.
- An image's **caption** (2.2) is set at `textSize` on `textLineHeight` `L` in the body font, broken as in 4.3 in
  the box's width `W` (not the drawn width of 5.1, so a bleeding picture's caption stays on the box's columns).
  Its height is `c = lines * L`, and `c = 0` for an image without a caption. The box's top `P = H - c` is the
  **picture**; every image rule (`clip.crop`, `cap.image`, the slant of 5.1) is judged on `P`, not `H`, so a
  caption never crops or caps the picture more than the rules allow. `textSize` is the smallest step of the type
  scale, so a caption is the page's small text; the box's `fontSize` is still absent (5).
- Font sizes and line heights are the same in every font: a font changes only advances (4.2).
- Rows are separated vertically by `rowGap`, except that a row that opens a section is preceded by
  `sectionGap` (the first row of a page has no gap above it). A row opens a section when its first box is a
  heading, a menu bar or a footer, or when the row before it holds a menu bar (3.8: a section's band edge sits
  halfway across that gap).
- `margin`, `gutter`, `rowGap` and `sectionGap` are those of the page's density and spacing (3.5); every one
  is a `spacingScale` member, so a multiple of `b`, at every density and every valid spacing.

### 3.5 How the tables are derived (normative)

These formulas are normative: the tables of every preset must equal them, and a verifier recomputes them from
`r` and rejects presets that differ when it loads them (it does not take a scale's membership from the data
file on trust). With `r` the preset ratio and `roundHalfUp(x) = floor(x + 1/2)`:

- `b = 4` if `r < 1.4`, else 8. `Cmax = 1280` if `r < 1.4`, else 1440 (larger ratios have larger headings).
- `typeScale[k] = roundHalfUp(16 * r^k)`, `k = 0..4`.
- `spacingScale` = distinct values of `b * max(1, roundHalfUp(8 * r^k / b))` for `k = 0, 1, ...` until a value
  reaches 128.
- `margin` = smallest spacing member `>=` 16, 32, 48 (4, 8, 12 columns). `gutter` = largest member `<=` 16,
  24, 32. `rowGap` = largest member `<=` 24. `sectionGap` = smallest member `>=` 48.
- Heading cap per tier: 36, 48, 72 px. `headingSizes[l-1] = typeScale[k]` for the largest `k <= 4 - l`,
  `k >= 1`, with `typeScale[k] <=` cap; `typeScale[1]` if none.
- `textLineHeight = ceilTo(3 * 16 / 2, b)`; `headingLineHeights[i] = ceilTo(6 * headingSizes[i] / 5, b)`.
- `ratioPowers[k-1] = roundHalfUp(10^6 * r^k)`, `k = 1..4`, with `r` exact (`(1 + sqrt 5) / 2`, `sqrt 2`, ...).
- Densities and spacing steps: with `step(f) = o(density) + spacing[f]` (2.1; `o = -1` for `tight`, 0 for
  `normal`, `+1` for `roomy`), a spacing field `f` of a tier is `spacingScale[index(f) + step(f)]`, where
  `index(f)` is the position of the normal value in `spacingScale`. In the 4- and 12-column tiers `f` is each of
  `margin`, `gutter`, `rowGap` and `sectionGap`. In the 8-column tier only `rowGap` and `sectionGap` move;
  `margin` and `gutter` keep their normal values whatever their step. A stepped `margin` or `sectionGap` below
  its inset floor (3.8) is the floor instead: `max(spacingScale[index(f) + step(f)], floor(f))`. The
  `densities` tables are the steps with all four `spacing` fields 0. Every normal value is at least 16 and below the last member, so a density
  alone keeps the index inside the scale.
- Spacing rules. A page's density and spacing must give tiers that satisfy all of the following, each checked
  in every tier with the formulas of 3.2 and the lanes of 3.3 (`wmin` and `wmax` are the tier's `minWidth` and
  `maxWidth`). Lane widths `R(last) - L(first)` never decrease as `w` grows, so checking a tier's two ends
  covers every width in it. Every preset satisfies them at every density with no `spacing`.
  - `spacing.scale`: for every field that moves in the tier, `0 <= index(f) + step(f) <= len(spacingScale) - 1`.
  - `spacing.full`: the full lane at `wmin` is at least 272, 480 and 848 px (4, 8, 12 columns).
  - `spacing.text`: the text lane is at least 228 px at `wmin` (`clip.word`) and at most 712 px at `wmax`
    (`clip.width`; 2560 px in the 12-column tier).
  - `spacing.columns`: at `wmin`, `A >= n * b`: every column is at least one baseline wide.
  - `spacing.order`: `rowGap <= sectionGap`.

  The rules depend only on the steps, not on how they split between density and `spacing`. Since the
  8-column margin and gutter never move, the 8-column lanes are those of the normal tier at every density and
  spacing.

Margins round up, not down, because the image height cap on landscape phones (section 8) needs the
8-column text lane to be at most about 424 px wide. The same window pins the 8-column margin and gutter at every
density: the 8-column text lane must be at least 228 px at 560 px (`clip.word`) and at most the cap up to
932 px (`cap.image`), roughly `43 <= m + g/2 <= 52` for `b = 8`. One spacing step of the margin breaks it in
every preset (tight overflows the cap, roomy drops below 228 px), and one step of the gutter alone breaks it
in three of the twelve preset-density pairs.

### 3.6 Ratio rows and sibling ratios

In a tier of 8 or more columns the heuristic governs how a row's width is shared: any two adjacent boxes of a
row have widths in the ratio `r^k` for some `k` in `0..4`, within 2% (6.5, `ratio.siblings`). Equal spans give
1:1 (`r^0`); a 2:1 split of 12 columns does not. Columns alone rarely give `r^k` (`W(s) = s * (c + g) - g`, and
`c / g` changes with `w`), so a two-box row may instead be a **ratio row**: it divides its lane at a *ratio
guide* rather than at a column edge.

A ratio row has `split = k` with `k` in `{1, -1, 2, -2}`, exactly two boxes, and is allowed only in tiers of 8
or more columns. Its lane is columns `first..last`, `nl = last - first + 1` of them, and with
`Q = P0 + P|k|` (3, `ratioPowers`):

```
U      = R(last) - L(first) - g                  the lane's width less the one gutter between the boxes
a      = floor((2 * U * P0 + Q) / (2 * Q))       the narrow box: U / (1 + r^|k|) rounded half up
k > 0:   W0 = U - a,  W1 = a                     the wide box first
k < 0:   W0 = a,      W1 = U - a                 the narrow box first
box 0:   x = L(first),           width W0
box 1:   x = L(first) + W0 + g,  width W1        so its right edge is R(last)
```

`W0 : W1` is `r^|k|` (or its inverse) up to the rounding of `a`. The inner edges `L(first) + W0` and
`L(first) + W0 + g` are the lane's **guides** for `k`; they depend only on the lane, `k` and the frame, so every
ratio row with the same lane and `k` shares them, as rows on columns share column edges.

So that a ratio row is a width-independent description (5), its boxes also carry **nominal** columns: with
`s = max(1, min(nl - 1, floor((2 * nl * P0 + Q) / (2 * Q))))` (the narrow share of the lane's columns rounded
half up), box 0 has `col = first` and `span = nl - s` when `k > 0`, `s` when `k < 0`; box 1 has
`col = first + span0` and `span = nl - span0`. Nominal spans make `overlap`, `fill.lane` and the span hint
(2.6) work unchanged; geometry (5.1) uses the guide.

In tiers of 4 columns no ratio is governed: lanes are 4 columns of a phone screen and rows there are chosen by
fit alone.

### 3.7 Default widths

Each block kind has a **default lane**, the width it takes when it has a row of its own, and some kinds have a
**default span**, the share of the width they prefer when they sit beside others. Both come from the grid: a
lane of 3.3 or a span hint of 2.6; there are no free sizes. The editor's reasons are in
`docs/editor/block-widths.md`.

| Default lane | Kinds |
| --- | --- |
| `full` | heading, menu bar, footer, and divider and moving banner until resized (they stand alone, 3.3) |
| `wide` | image, chart, form, step-by-step form, buttons |
| `text` | text, bulleted and numbered list, quote, question and answer, rating question, card, price, big number |
| `wide` | hero |

| Default span (twelfths) | Kinds |
| --- | --- |
| 6 (a half) | hero |
| 4 (a third) | card, price |
| 3 (a quarter) | big number |

**Rule (`default.lane`).** In a tier of 8 or more columns, a row whose only box is a block with no `span` of its
own, other than a block that stands alone (3.3), is in the default lane of the block's kind; except that an image
whose default lane is `wide` is in the `text` lane at the widths where it cannot fit the `wide` lane alone: where
a box as wide as the whole `wide` lane has no height `H`, a multiple of `b`, that passes `clip.crop`, `cap.image`
and `clip.width` (6.5). A caption moves that band by its height `c`, a multiple of `b` (3.4), so it never changes
the lane an image takes. In tiers of 4 columns blocks stack as the costs decide.

A default span is a cost only, exactly like a `span` hint the author set (2.6), and it is not a size: it does not
make the block resized. Rows of several boxes are not bound by a default lane; the costs decide their lane. A
block with a `span` of its own (resized in the editor) keeps the lane and span its hint prefers. Pages saved
before this rule keep every stored `span`; their blocks without one take the new defaults.

**Runs (`run.span`).** A *run* is a sequence of two or more consecutive blocks (2.3) of the same kind, `card`,
`price` or `number`, none with a `span` of its own. At every width, every member of a run has the same box
`span`, and none sits in a ratio row (3.6): a set of matching cards keeps one width, including a member alone on
a wrapped row. A lone member is in the `text` lane (`default.lane`), so a run that wraps a lone member has the
`text` lane's span; otherwise its rows are balanced on one span (three across, or two and two). The solver picks
each run's span before the row search: for each span that splits some lane's columns evenly into one to four
boxes, it solves the run alone with every member held to that span, and keeps the cheapest (ties go to the
wider span). That span binds the rows that hold part of a run; a row that holds a whole run only needs its
members to share one span, any span, so the run can sit in one row with other blocks (a section's variant, 2.6,
may set two numbers beside a quote). Runs are a structural rule, not a cost.

### 3.8 Insets

Content keeps at least an **inset** from the edge of its own surface: the page, a section's band, a card or price
panel, the footer, a moving banner's strip, and a chip (button, menu link, choice). The inset comes from the
spacing scale by tier, never from a block: `inset(n)` is the smallest spacing member `>=` 16, 20 and 24 px for 4,
8 and 12 columns (16, 20, 24 for `b = 4`; 16, 24, 24 for `b = 8`).

| Surface | Edge to content |
| --- | --- |
| page | `margin >= inset(n)`: the floor of a stepped margin (3.5) |
| section band | half the gap before the row that opens the section (3.4, the band edge is its middle): `sectionGap >= 2 * inset(n)` rounded up onto the scale, the floor of a stepped section gap; the first section reaches up into the page's own top padding and the last down into its bottom padding (5.1) |
| card, price | 24 px on all four sides (2.5 "Surfaces"), `>= inset(n)` in every tier |
| footer | 48 px above and below (2.5 "Surfaces"); its sides are the page's |
| moving banner | the message track is drawn `inset(n)` in from each end of the strip and clipped there, so no letter touches the strip's edge |
| chip | one em on each side of its label and at least a quarter line above and below (renderer, 4.4) |

The floors bind only tight densities and negative `spacing` steps: at normal and roomy every preset is above
them. A floored step is legal (it is not a `spacing.scale` problem); it just changes nothing in that tier.
**Rule (`inset`).** At `w`, the frame covering `w` has `margin < inset(n)` or `sectionGap < 2 * inset(n)`. Such a
width is not checked further (it is not also a `frame` violation).

## 4. Text measurement

### 4.1 Fonts

A fixed list of fonts, each weight 400, upright, from `@fontsource` (SIL Open Font License 1.1, which permits
bundling and redistribution with the licence file), in `docs/layout/data/fonts/`: Inter (`inter`, the default),
DM Serif Display (`dm-serif-display`), Lora (`lora`), Space Grotesk (`space-grotesk`), Fraunces (`fraunces`) and
DM Sans (`dm-sans`). There are no system fonts: their advances differ between machines, so nothing could be
measured exactly.

`font-metrics.json` (`"format": "layout-font-metrics/2"`) holds one `unitsPerEm` (`U`) for all fonts, the
`default` font id, and `fonts`: for each font its `id`, `family`, `file`, `fontUnitsPerEm` and `advances`, a map
from a decimal code point to its horizontal advance, for U+0020 and every supported character (section 2.2);
every font has a glyph for each. The advance is that of the glyph a browser draws for the code point alone: the
`cmap` glyph after the GSUB `rvrn` (required variation alternates) substitutions, which browsers always apply and
CSS cannot turn off. Fraunces, a static cut of a variable font, swaps `&`, `h`, `m`, `n`, `s` and `ñ` this way;
reading plain `hmtx` for them made browser lines up to 0.06 em wider than the model. `U` is the least common multiple of the fonts' own `fontUnitsPerEm` (256000),
and each advance is the font's own advance times `U / fontUnitsPerEm`, an exact integer. So every rule below
compares integers in one unit, and for Inter every result equals the one computed in Inter's own units, since
every comparison scales both sides alike.

### 4.2 Advance

In a font `f`, `advance_f(word)` = sum of `f.advances[cp]` over the word's code points and `space_f` =
`f.advances[32]`. A box's text is measured in the box's font (3.4); below, `advance` and `space` are that font's.
No kerning, no ligatures, no letter or word spacing.

### 4.3 Line breaking

For a text or heading box of width `W` and font size `s`, the **measure** is `W - 1` (one pixel is kept free so
that sub-pixel rendering can never push a line past the box; see 4.4). A run of units `a` **fits** when
`a * s <= (W - 1) * U`.

Greedy first fit:

```
lines = 1; current = advance(word[0])
for each later word v:
    if (current + space + advance(v)) fits: current = current + space + advance(v)
    else: lines = lines + 1; current = advance(v)
```

A word **overflows** if `advance(word)` alone does not fit; it still occupies a line of its own. The text's
**height** is `lines * lineHeight`. Breaks happen only at spaces; there is no hyphenation and no breaking inside
a word.

### 4.4 What a renderer must do (for session 5)

Render text with the box's bundled font (3.4) at size `s` and line height `lineHeight`, top-aligned in its box, width `W`,
no padding, and `font-kerning: none; font-variant-ligatures: none; font-feature-settings: "kern" 0, "liga" 0,
"calt" 0; letter-spacing: 0; word-spacing: 0; hyphens: manual`. To stop a browser breaking after hyphens or
other punctuation, wrap each word in an element with `white-space: nowrap`, or emit the lines computed by 4.3.
Because the model's measure is one pixel narrower than the box, a browser that breaks greedily at the same
opportunities puts at least as many words on each line, so it never needs more lines than the model and text
never runs out of its box. Session 5 confirms this against a real browser.

Session 5 result (`e2e/editor-text-parity.cjs`): with the browser breaking lines itself, no box needed more
lines than the model, but about 3% of boxes fit in fewer lines (a blank line at the bottom of the box), and
Chrome placed glyphs up to 0.02 px past the box edge because its line breaker rounds widths to 1/64 px. Right
padding below 1 px either kept the blank lines or let Firefox overflow. The editor therefore emits the lines
computed by 4.3 (`breakLines` in `@layout-synth/layout`), one block element per line with `white-space: nowrap`,
so line breaks equal the model by construction. On 14,183 boxes (171,993 lines, every tier, 13 widths) the
measured browser width of each line minus its model width was at most +0.015 px in Chromium, 0 in WebKit and
+0.323 px in Firefox (macOS), inside the 1 px the model reserves; no line was wider than its box.

G4 result (fonts, 2.7): the same check in every Look (`LOOKS`, default all 7), each box measured in its own
font, on 18,473 boxes (227,333 lines) in Chromium: 0 lines differing from 4.3, none past the right edge, and the
largest browser-minus-model width per font was 0.0008 em (Inter), 0.0010 (DM Sans), 0.0007 (DM Serif Display),
0.0007 (Fraunces), 0.0010 (Space Grotesk) and 0.0010 (Lora), at most +0.016 px per line. Fraunces first showed
0.06 em, traced to its `rvrn` alternates (4.1).

## 5. Layout output

A layout (`layout.schema.json`, `"format": "layout/2"`) has two lists: **frames**, the tier values over
ranges of widths, and **rows**, a list of **row instances**. A row instance is one row (its lane and boxes,
fixed) together with the integer width interval `[from, to]` in which that row exists, and its height as a
step function over that interval. The rows at a width `w` are the instances whose interval contains `w`,
taken in array order; that is the top-to-bottom order.

```json
{
  "format": "layout/2",
  "frames": [
    { "from": 320, "to": 559, "frame": { "columns": 4, "margin": 16, "gutter": 16, "rowGap": 24, "sectionGap": 56, "baseline": 8 } },
    { "from": 560, "to": 1023, "frame": { "columns": 8, "margin": 32, "gutter": 24, "rowGap": 24, "sectionGap": 56, "baseline": 8 } }
  ],
  "rows": [
    { "from": 320, "to": 559, "lane": "full", "height": [[320, 32]], "boxes": [{ "block": "h", "col": 0, "span": 4, "fontSize": 26 }] },
    { "from": 560, "to": 1023, "lane": "full", "height": [[560, 56]], "boxes": [{ "block": "h", "col": 0, "span": 8, "fontSize": 42 }] },
    { "from": 320, "to": 1023, "lane": "text", "height": [[320, 200], [400, 240]], "boxes": [{ "block": "i", "col": 0, "span": 4 }] }
  ]
}
```

(The last instance is only an illustration of the shape: a real one cannot cross a tier boundary, because its
columns would leave the grid or its lane on one side.)

- `frames[].frame` repeats the tier values (section 3) so the verifier can check that the solver used the
  right ones.
- `boxes` are in left-to-right order (strictly increasing `col`). `col` is the absolute column index of the
  box's first column; `span` the number of columns.
- `fontSize` is present on text, heading and composite boxes and absent on image boxes.
- `split` (optional, after `lane`) marks a ratio row (3.6): an integer in `{1, -1, 2, -2}`. Rows on columns
  omit it.
- `align` (optional, after `split`) is `"centre"` on a centred row (2.8); other rows omit it.
- `bleed` and `slant` (optional, after `fontSize`, on image boxes only) are present exactly when the picture
  bleeds or is slanted (2.8): `bleed` is `"left"`, `"right"` or `"both"`, the sides on which the box touches
  the tier's first or last column (`col = 0`, `col + span = n`) while its block's effective `bleed` is true in a
  tier of 8 or more columns; `slant` is `"left"` when another box of the row is to its left, else `"right"`
  when one is to its right, else `"bottom"`, while its block's effective `slant` is true in such a tier.
- `height` is a step function: `[[w0, h0], [w1, h1], ...]` with `w0 = from`, `w0 < w1 < ... <= to`. The row
  height at `w` is `hk` for the last `k` with `wk <= w`.
- The **first block** of an instance is its first box's `block`, and its **position** is that block's index in
  the page's `blocks`.

Why this shape: the size of a layout grows with the number of distinct rows across widths, not with the number
of structure changes times the number of rows (version 1 repeated every row of the page in every piece; a
1,000-block page needed about 90 MB). Rows name their blocks by id, never by index, and `y` is derived, not
stored, so an edit (session 4) changes only the instances of rows that actually change; inserting a block does
not renumber anything after it.

### 5.1 Geometry

At width `w`, with the frame of the `frames` entry covering `w` (section 3) and `rows(w)` the instances
covering `w` in array order, numbered `r = 0, 1, ...`:

```
box x      = L(col)                          (a ratio row: x and W from its guide, 3.6)
box width  = W = R(col + span - 1) - L(col)
row height = H_r(w)                          from the instance's step function
row top    y_0 = 0
           y_r = y_(r-1) + H_(r-1)(w) + gap_r     gap_r = sectionGap if row r opens a section (3.4), else rowGap
box y      = y_r of its row;  box height = H_r(w)
```

Every box in a row has the same top and the same height. `y` is relative to the top of the laid-out content;
the page's own top and bottom padding are the renderer's.

**Centred rows.** In a row with `align: "centre"`, a text, heading or composite box of content height `need`
(`lines * lineHeight`, or 2.5's `need`) draws its content from `top + floorDiv(H - need, 2)`; the box itself is
still `y` to `y + H`. Without `align` content starts at the box's top.

**Captions.** An image box of height `H` with a caption of height `c` (3.4) draws its picture on
`[y, y + P)`, `P = H - c`, and its caption's lines on `[y + P, y + H)`, across `[x, x + W)`, left-aligned as in 4.4.
In a centred row the picture still fills `P` and the caption still ends at the box's bottom: neither has slack.

**Bleed.** An image box with `bleed` is drawn on `[x - m*left, x + W + m*right)`, where `left` and `right` are 1
on the sides `bleed` names and `m` is the tier's margin; its **drawn width** is `W' = W + m * (left + right)`.
Other boxes, and images without `bleed`, have `W' = W`. Since `x0 >= m` and `w - x0 - C >= m` (3.2), the drawn
rect stays inside `[0, w]`.

**Slant.** A slanted image box's picture is clipped to a polygon inside its drawn rect, with `H` the picture's
height `P` (3.4; `P = H` without a caption), depth `d = floorDiv(min(W', H), 6)` and, relative to the drawn rect's
top-left corner:
`left`: `(d, 0) (W', 0) (W', H) (0, H)`; `right`: `(0, 0) (W', 0) (W' - d, H) (0, H)`;
`bottom`: `(0, 0) (W', 0) (W', H - d) (0, H)`. The cut only removes picture; nothing is drawn outside the box.

### 5.2 Canonical form

So that equal layouts are equal byte for byte (an insert followed by a delete must return the identical
layout):

1. `frames` are sorted by `from`, and two adjacent entries never have identical `frame` values (so a solver
   writes exactly one entry per tier).
2. `rows` are sorted by the position of their first block, then by `from`: of two consecutive instances `A`
   and `B`, either `A`'s position is smaller, or the positions are equal and `A.to < B.from`.
3. Two instances with the same first block, where `A.to + 1 = B.from`, never have identical `lane`, `split`,
   `align` and `boxes` (`block`, `col`, `span`, `fontSize`, `bleed`, `slant`): they would be one instance. Each instance is therefore a
   maximal interval in which its row exists unchanged.
4. Two consecutive steps of a step function never have the same height.
5. The JSON is written with keys in the order shown above, no insignificant whitespace and integers only.

Given the rows at every width, rules 1 to 4 determine the instances uniquely. The verifier checks rules 1 to 4
(`layout.format`); the solver's serialiser guarantees rule 5.

## 6. Invariants

The verifier evaluates a layout at every integer `w` from 320 to 2560. Each rule below has a stable code; a
violation is reported for a block (when one is responsible) and a maximal run of consecutive widths. Several
rules hold by construction of the format; they are listed so that it is clear nothing was forgotten.

### 6.1 Well-formedness (checked first; any failure stops verification)

| Code | Violation |
| --- | --- |
| `input.schema` | The page does not match `page.schema.json`. |
| `input.limit` | The page breaks a rule of section 2.4 (including the spacing rules of 3.5). |
| `layout.schema` | The layout does not match `layout.schema.json`. |
| `layout.format` | A step function does not start at its instance's `from`, is not strictly increasing, leaves the instance, or repeats a height; boxes are not in increasing `col`; `fontSize` is missing on a text, heading or composite box or present on an image box; `frames` are not sorted by `from` or two adjacent entries have identical `frame` values; `rows` are not in the order of 5.2 rule 2 (an instance whose first block is not in the page is left out of this rule), or two instances should be one (rule 3). |

### 6.2 Coverage

| Code | Violation |
| --- | --- |
| `coverage.width` | A width in `[320, 2560]` is covered by no `frames` entry or by more than one, or a `frames` entry or a row instance reaches outside `[320, 2560]` or has `from > to`. Widths covered twice are evaluated with the first `frames` entry in array order. |
| `coverage.blocks` | At a width, the sequence of box `block`s of the rows at that width (rows top to bottom, boxes left to right) is not exactly the page's block ids in order: a block is missing (no instance covers it at that width), repeated (two instances do), unknown or out of order. Reported for the first mismatching block. |

### 6.3 Frame and snapping

| Code | Violation |
| --- | --- |
| `frame` | At `w`, the `frame` of the `frames` entry covering `w` differs from the tier at `w` (section 3.1, at the page's density and spacing) in any field. The structural and geometric rules below are not evaluated at such widths. |
| `inset` | At `w`, the frame covering `w` has a `margin` below `inset(n)` or a `sectionGap` below twice it (3.8); `frame` is not evaluated at such widths. |
| `snap.font` | A box's `fontSize` is not the size section 3.4 assigns its block (which is always a `typeScale` member). |

`snap.font` is evaluated per row instance with the structural rules of 6.4: a row that fails `align.column`
is not checked further, so its boxes' font sizes are not checked either.

Gaps and margins are scale members by construction once `frame` holds: positions use only `margin`, `gutter`,
`rowGap` and `sectionGap` from the frame.

### 6.4 Structure (per row instance)

| Code | Violation |
| --- | --- |
| `align.column` | A box has `span < 1`, `col < 0` or `col + span > n`: one of its edges is not a column edge. The rest of the row is not checked. |
| `overlap` | Two boxes of a row share a column. (Rows cannot overlap each other: heights are at least 1 and gaps at least 0.) |
| `fill.lane` | The union of the row's box columns is not exactly the lane's columns: a box lies outside the lane or a lane column is uncovered. |
| `heading.row` | A heading box is not the only box of its row, or its row's lane is not `full`. |
| `alone.row` | A menu bar or footer box, or a divider or moving banner box whose block has no `span`, is not the only box of its row, or its row's lane is not `full` (3.3). |
| `default.lane` | In a tier of 8 or more columns, a row's only box is a block with no `span`, other than a block that stands alone (3.3), and the row is not in the kind's default lane (3.7). An image whose default is `wide` may be in the `text` lane; that part is checked per width (3.7): it is a violation at each width where the image fits the `wide` lane alone. |
| `ratio.split` | A row has `split` but does not have exactly two boxes, is in a tier of fewer than 8 columns, or its boxes' `col` and `span` are not the nominal columns of 3.6. |
| `align.firstBaseline` | In a row without `align`, two boxes both have a first baseline (2.5) and their offsets `beta` differ. Reported for the second box. |
| `align.centre` | A row has `align` but is in a tier of fewer than 8 columns or is not centrable (2.8) under the page's `composition`. Reported for the first box. |
| `run.span` | At a width, a member of a run (3.7) has a box `span` other than the run's first member's, or sits in a row with `split`. Checked on the rows present at the width, like `coverage.blocks`; reported for the member. |
| `image.bleed` | An image box's `bleed` is not the one 5 derives (present on a box that may not bleed, absent or naming the wrong sides on one that does), or `bleed` is on a non-image box. |
| `image.slant` | An image box's `slant` is not the one 5 derives, or `slant` is on a non-image box. |

Because boxes sit on column edges and adjacent spans are one gutter apart, a row that passes `fill.lane` and
`overlap` covers its lane exactly with spans and gutters. A ratio row (3.6) covers it the same way by
construction: its outer edges are the lane's, and its boxes are one gutter apart at the guide.

### 6.5 Size and position (per width)

`W`, `H`, `lines` and `lineHeight` are those of sections 4 and 5.1.

| Code | Violation |
| --- | --- |
| `align.baseline` | `H mod b != 0` for a row, so its bottom (and the next row's top) is off the baseline grid. Row tops are `0` plus heights plus gaps, and gaps are multiples of `b`, so this is the only way a row top leaves the grid. |
| `clip.text` | A text or heading box has `lines * lineHeight > H`, or a composite box has `need > H` (2.5). |
| `clip.word` | A text or heading box contains a word that overflows its measure (4.3), a part of a composite box overflows (2.5), or an image's caption contains a word that overflows the measure of its box (3.4). |
| `dead.slack` | In a row without `align`: a text or heading box has `H - lines * lineHeight > lineHeight` (more than one empty line below its last line), or a composite box has `H - need > textLineHeight`; in a row of two or more boxes that are all `card` or `price` surfaces (2.5), `H - need > 2 * textLineHeight`, so matching surfaces can share a height. |
| `dead.centre` | A row with `align` has no image box and `H - need > lineHeight` for each of its boxes (`need` and `lineHeight` as in `dead.slack`): it is more than one line taller than its tallest content. Reported for the first box. |
| `align.needless` | A row with `align`, at this width, would pass `align.firstBaseline` and `dead.slack` as a row without `align`: it did not need to be centred (2.8). Reported for the first box. |
| `clip.crop` | An image box's picture aspect `W' / P` is outside `[A * (1 - t), A * (1 + t)]` with `A = an / ad`, `t` = tolerance / 100, `W'` its drawn width (5.1) and `P = H - c` its picture height (3.4). Exactly: it passes when `(100 - t) * an * P <= 100 * ad * W' <= (100 + t) * an * P` (so never when `P <= 0`). |
| `clip.width` | A text or image box has `W < minWidth` or `W > maxWidth`. |
| `cap.image` | An image box's picture has `P > cap(w)` (section 7, `P` of 3.4). |
| `ratio.siblings` | In a tier of 8 or more columns, two adjacent boxes of a row, of widths `hi >= lo`, have no `k` in `0..4` with `50 * abs(P0 * hi - Pk * lo) <= Pk * lo` (3, `ratioPowers`): their ratio is not a power of `r` within 2% (3.6). |

An image is drawn with `object-fit: cover` centred in its drawn rect, so it always covers it; `clip.crop`
bounds how much of it is cut away. `clip.width` and `ratio.siblings` judge the box's `W`, not `W'`. Text may be taller than any viewport; only images are capped, and only their pictures: a caption is text.

## 7. Device table and the image height cap

`devices.json` lists popular viewports as an aspect `[aw, ah]` (width : height) and the widths `[lo, hi]` at
which that shape occurs. A device's height at `w` is `floor(w * ah / aw)`.

```
cap(w) = min over devices with lo <= w <= hi of floor(w * ah / aw)
```

| Device | Aspect | Widths |
| --- | --- | --- |
| Phone, portrait | 9:16 and 9:19.5 | 320 to 600 |
| Phone, landscape | 16:9 and 19.5:9 | 568 to 932 |
| Tablet, portrait | 3:4 | 600 to 1024 |
| Tablet, landscape | 4:3 | 1024 to 1366 |
| Laptop or monitor | 16:10 | 1280 to 1920 |
| Laptop or monitor | 16:9 | 1280 to 2560 |
| Ultrawide monitor | 21:9 (64:27) | 2560 |

The ranges together cover every width from 320 to 2560. The tightest caps are landscape phones: at 918 px a
19.5:9 phone is 423 px tall.

## 8. Feasibility

**Claim.** For every valid page, every preset, every density and every valid `spacing` (2.1, 2.4) there is a
layout that passes every rule of section 6.

**Construction `L*`.** One `frames` entry per tier (`[320, 559]`, `[560, 1023]`, `[1024, 2560]`), with the
tier as `frame`. In each tier, each block gets a row instance of its own covering the tier: a block that stands alone (3.3) in the `full` lane; in tiers of 8 or
more columns any other block without a `span` in its default lane (3.7), except that a default-`wide` image is in the `text` lane at
the widths where it does not fit the `wide` lane (one row instance per run of widths in the same lane); every other block in the `text` lane. One box spans
the whole lane, `fontSize` as in 3.4. Heights at each `w`: a text or heading box gets
`lines * lineHeight`; a composite box gets its `need`; an image box gets `H = ceilTo(100 * ad * W / (an * (100 + t)), b) + c`, `c` its caption's height (3.4). Steps are merged
where consecutive heights are equal.

**Proof, rule by rule.**

- `coverage.*`, `frame`, `snap.font`, `heading.row`, `alone.row`, `default.lane`, `fill.lane`, `overlap`, `align.column`, `layout.format`:
  by construction. Only text blocks, which have `minWidth` and `maxWidth`, keep the `text` lane in every tier, and
  an image leaves it only where the `wide` lane passes its size rules; so the bullets below need the `text` lane
  for those, and the `wide` and `full` lanes, which contain it, only for composites. `ratio.split`, `align.firstBaseline` and `ratio.siblings` concern rows of two or more boxes
  and hold trivially for one box per row; `L*` has no `align`, so `align.centre`, `align.needless` and
  `dead.centre` hold. `image.bleed`: no image of `L*` touches the first or last column, because in tiers of 8 or
  more columns the `text` and `wide` lanes never do (3.3), so no box bleeds and `W' = W` below; `image.slant`:
  each slanted image is alone, so its `slant` is `"bottom"`, which `L*` writes. `run.span`: every run member is alone in a row of the `text` lane, so
  all members of a run have that lane's span, and no row has `split`.
- `align.baseline`: every `lineHeight` in `presets.json` is a multiple of `b`, and image heights are rounded up
  to a multiple of `b` (a caption adds `lines * L`, a multiple of `b`).
- `clip.text`, `dead.slack`: `H = lines * lineHeight` exactly (`H = need` for a composite box; `need` is a
  multiple of `L`, which is a multiple of `b`).
- `clip.word`: the text lane is at least 228 px wide at every width in every preset, density and valid spacing
  (`spacing.text` at each tier's narrowest width, and lanes never narrow as `w` grows; with no `spacing` the
  minimum is the perfect-fifth preset at 560 px, and the 8-column lanes depend on neither), so its measure is at
  least 227 px, and a text word is at most 14 em = 224 px. The largest heading in each tier is 36, 45 and 68 px,
  and the full lane at each tier's narrowest width is at least 272, 480 and 848 px (`spacing.full`; 272 is a
  roomy 24 px margin at 320 px), so a 7.5 em heading word (at most 270, 338 and 510 px) fits every measure.
  The word and label limits hold in every font (2.4), so this is true in whichever fonts the page names.
  A composite part's widest unit plus its inset is at most 13 em (a 9 em label with 2 em of padding, a 4.5 em
  display word at `2s` plus 3 em of inset, an 8 em word plus 4 em of inset, a card title's 8 em word plus
  the 5 em of an icon, a footer brand's 9 em label after the 2 em of its mark, or a hero's 6.5 em title word at `2s`), and a caption word is at most 8 em; `textSize` is 16 px in every tier, so that is at
  most 208 px, inside the 227 px measure. A footer's `columns` part stacks at the box width whenever a column
  overflows, so it needs no more than that (a composite in the `wide` or `full` lane, a menu bar
  or footer among them, is in a lane that contains the `text` lane, so its measure is at least as wide).
- `clip.width`: the text lane is between 228 and 712 px wide at every width in every preset, density and valid
  spacing (`spacing.text`; 712 is the perfect-fifth tight 12-column tier at 2560 px), and limits require
  `minWidth <= 224` and `maxWidth >= 720`.
- `clip.crop`: the picture height `P = H - c` is at least the lower bound `100 * ad * W / (an * (100 + t))`. The band between that and the
  upper bound `100 * ad * W / (an * (100 - t))` has width `W * (ad / an) * 200 t / (10000 - t^2)`, smallest when
  `an / ad = 4` and `t = 10`: `W * 0.0505 >= 228 * 0.0505 > 11 > 8 >= b` (`W >= 228` by `spacing.text`). Rounding the lower bound up to a
  multiple of `b` therefore stays inside the band.
- `cap.image`: the croppable-to-square rule gives `100 * ad / (an * (100 + t)) <= 1`, so `P <= ceilTo(W, b)`.
  For every preset, density, valid spacing and `w`, `ceilTo(textLane(w), b) <= cap(w)`; the smallest margin is
  1 px (golden and augmented-fourth presets at `w = 918`, text lane 416 px, cap 423 px rounded down to 416). Only
  the 8-column tier meets the landscape-phone cap, and its lanes are the same at every density and spacing
  (3.5). In the 12-column tier the text lane is at most 712 px (`spacing.text`, lanes never narrow as `w`
  grows), a multiple of `b`, below every cap from 1024 px up (the least is 720 px, 16:9 at 1280 px; below that
  the cap is `floor(3w/4) >= 768`); in the 4-column tier the caps are portrait-phone heights, well above `w`. The
  verifier's test suite builds `L*` for worst-case pages in every preset and density, and for every preset at
  the least and greatest legal step of each role alone and of all roles together, and checks it passes; it
  also checks the cap inequality for every legal margin and gutter step at every width
  (`packages/layout-verify/test/feasibility.test.ts`).

**Why the limits are what they are.** The cap is the binding rule. A row must fill its lane, and an image
followed by a heading (or at the end of the page) must fill a lane on its own, so it can never be narrower than
the text lane. On a 19.5:9 landscape phone that lane is about as wide as the viewport is tall, which forces
the image box to be square or wider, hence the croppable-to-square rule and the margins of section 3.5. The
word limits come from the narrowest measures, and the width limits from the narrowest and widest text lanes.

## 9. Verifier

`packages/layout-verify` implements sections 3 to 7 from this document and the JSON data alone. It must not
import anything from `packages/layout` (`@layout-synth/layout`), not even types; `yarn test` and `yarn typecheck`
fail if it does (`packages/layout-verify/scripts/check-independence.ts`). Forms with conditions (2.5, Forms)
have one layout per visibility state; `verifyFormStates(page, layoutFor)` enumerates the states by the verifier's
own evaluator, projects the page for each, asks `layoutFor` for its layout and verifies each.

```
yarn layout:verify <page.json> <layout.json> [--json] [--max N]
```

Exit status 0 when there are no violations, 1 when there are, 2 when a file cannot be read or parsed. The
report (`report.schema.json`) lists violations sorted by code (in the order of section 6), then `from`, then
`block`; `counts` gives the number per code; at most `N` (default 1000) are listed, with `truncated` set when
more exist.

## 10. Notes for later sessions

- **Search (session 2).** Costs must be integers and ties broken by a fixed order so the layout is a pure
  function of the page. `split` in `presets.json` is the preferred two-way span ratio. Image row heights are
  free within the crop band, the cap and the baseline grid; text row heights within one line of slack.
  Implemented: cost terms, weights, tie-break order and the single-width API are in `COST.md`.
- **Pieces (session 3).** Row heights are step functions, so a row needs no new break when only a height
  changes. Implemented: `solve` and its exactness argument are in `COST.md` section 5.
- **Incremental (session 4).** Canonical form (5.2) makes insert-then-delete comparable byte for byte. Session 4
  replaced format `layout/1` (page-wide pieces, each listing every row) with `layout/2` (row instances), whose
  size follows the number of distinct rows and in which an edit touches only the instances of changed rows.
  Implemented: the edit API is in `COST.md` section 6.
- **Editor (session 5).** Section 4.4 lists the CSS the renderer needs. Fonts load from
  `docs/layout/data/fonts/`. Each Look of the editor names a font pairing (2.7, `docs/editor/themes.md`).
  Implemented: `apps/editor` (see its README) runs the solver in a Web Worker and applies edit diffs; text
  parity is recorded in 4.4.
- **Builder blocks.** Composite blocks (2.5) give the builder lists, quotes, cards, charts, forms and the rest
  with the same exact height model as text: each is a stack of measured lines, label flows and fixed bands, so
  the solver and the verifier compute the same `need` independently and section 8 still holds.
- **Composition (G3).** `composition` (2.8) adds centred rows, bleeding and slanted pictures, and the `hero`
  composite. None of them adds a size rule that `L*` could break: centring only applies to rows of two or
  more boxes, bleed only to boxes on the tier's outer columns, and a slant only cuts picture inside its box.
  Each block's `variant` (2.6) lets one section try another arrangement without touching the rest.

## 11. Which relationships each heuristic governs

The design proof (`e2e/design-proof.cjs`) measures every box in the browser and rates its relationships. A
relationship is **governed** when a rule above makes it hold for every heuristic, with the heuristic's own
numbers; it is then a check that passes or fails. Everything else is **not governed**: it is measured and shown
(grey, with the reason below) but no heuristic sets it, so it cannot fail. The list is the same for all six
presets; only the numbers change (`r`, the scales and `ratioPowers`).

| Relationship | Governed by | Rule |
| --- | --- | --- |
| Heading and body sizes `h1 : h2 : h3 : body` | `typeScale`: each step a power of `r` (3.4, 3.5) | `snap.font` |
| Gutters, row gaps, section gaps, margins | `spacingScale` members at the page's density and spacing (3.5) | `frame` |
| Row tops and heights on the baseline grid | `b` (3) | `align.baseline` |
| Box edges on column edges or ratio guides; edges shared across rows | 3.2, 3.6 | `align.column`, `fill.lane`, `ratio.split` |
| Sibling widths `A : B = r^k` (8 and 12 columns) | 3.6 | `ratio.siblings` |
| A box's share of its row, `W / (sum of the row's W)` | follows from sibling ratios: `r^(k_i) / sum r^(k_j)`, so `1/(1 + r^k)` and `r^k/(1 + r^k)` for two boxes | `ratio.siblings` |
| Siblings share top and height | 5.1 | by construction |
| Siblings share a first baseline | 2.5 | `align.firstBaseline` |
| A box's children fit inside it, text lines on its line grid | 2.5, 4 | `clip.text`, `clip.word`, `dead.slack` |

| Not governed | Why |
| --- | --- |
| Content width : page width, and the margins' share of the page | Viewport-derived: `C = min(w - 2m, Cmax)` (3.2). The page is whatever the visitor's window is. |
| A lane's share of the content width (row width : content width) | Lanes are fixed column ranges (3.3) chosen for feasibility: the text lane must stay between 228 px (`clip.word`) and about 416 px on landscape phones (`cap.image`, 8), which pins it near half the content. |
| Row and section heights: their share of the section or page, and each one against the previous | Heights follow content: a text box is `lines * L` tall with at most one line of slack (`dead.slack`), an image is held to its aspect (`clip.crop`). A height ratio of `r^k` between neighbours would need many lines of empty space or a cropped image, both violations. |
| A text run's share of its box (lines, labels, values) | Set by the words: line breaks (4.3) decide how wide and tall a run is. |
| Decorations inside a composite box (rules, icons, numerals, bullets, checks, stars, bars, axes, step numbers, field labels) | Fixed marks the renderer draws inside a part (2.5: "how a renderer draws the parts ... is free"); their sizes are em- or line-based, not heuristic ratios. |
| Sibling widths at 4 columns | 3.6: phone lanes are 4 columns and rows there are chosen by fit alone. |
