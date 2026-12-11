# "Turn into…" and the Block tab's help

## The problem

The Block tab had a **Kind** select that only worked for text and the three heading levels. For the other
16 kinds (image, lists and every composite) it was greyed out without saying why. Nothing in the tab said
what a block was for, and the width-limit fields showed bare ranges such as "0–224" and "≥ 720".

## The design

**Turn into…** replaces the select. The button shows what the block is now and is never disabled. It opens a
searchable popover that lists every kind in the same groups and tiles as the Add palette (`PaletteTile`).

- **Descriptions.** Each tile shows a one-line, plain-language description from `PALETTE` (`labels.ts`). The
  same line appears in the Add palette and under the block's name in the Block tab ("What this block is for").
  Search matches names, keywords and descriptions.
- **Warnings before you pick.** A choice that would drop content says so on its tile, in amber with a dashed
  border, before anything changes. For example "Picture will be removed", "Only the first 3 lines are kept" or
  `"Get in touch" will be removed`. The tile's tooltip lists every loss. The current kind is marked
  **Current**.
- **Keyboard.** The search box has the focus when the popover opens.
  - Enter picks the first match.
  - ↓ moves into the list; ↑ and ↓ move between kinds, and ↑ from the first goes back to the search box.
  - Home and End jump to the ends.
  - Escape closes the popover and returns focus to the button; it does not deselect the block.
  - A click outside also closes it.
- **One undo step.** A conversion is recorded without a coalescing key (`edits.convert`), so it is never merged
  with typing. Undo restores the exact previous block, including its id, picture, widths and hints.

## How content carries over (`model/convert*.ts`)

Conversion is a pure function, `convertBlock(block, kind) → { block, losses }`, with the same id.

1. **Read the content by role.** `contentOf` reads the block's texts by role:
   - **title**: a heading, card title, question, brand, plan or big value;
   - **body**: text, a quote, an answer, a caption or alt text, a footer line;
   - **note**: a quote's byline;
   - **lines**: list items, button labels, links, steps, form fields, bar labels, banner messages, features.
2. **Hand it out to the new kind's fields.** Each kind's builder (`convertBuild.ts`) takes content from a
   picker (`convertPick.ts`):
   - Text, heading, quote, card, Q&A and big number swap their title and body.
   - Lines become list items, buttons (the first 3), links (up to 6), steps (2–6), form fields (1–8) or banner
     messages.
   - When the source has no lines, sentences of its unused text are used instead.
3. **Fill gaps from the defaults.** A field with nothing to take gets the kind's default from a newly added
   block (`blockOfKind`, which "Add" uses too).
4. **Never make an invalid block.** A text is handed to a field only if it fits that field:
   - the SPEC 2.4/2.5 character caps;
   - for labels, the 9 em width measured with the layout's own font metrics;
   - for a big number, one word of at most 4.5 em.

   So every conversion is a valid block. The unit tests check every sample block × every kind.
5. **Report what is left behind.** Whatever was not handed out is reported as a loss:
   - text that did not fit;
   - lines beyond a cap;
   - a picture, bar values, a price or a submit button.
6. **Keep the settings that still apply.**
   - Width limits are kept between text and image, the two kinds that have them.
   - "Place next to" and the preferred width are kept unless the new kind is a heading, which never takes
     them.
   - Dropping either is reported as a loss.

## Plain-language help in the Block tab

- Each section starts with one line saying what it is for:
  - **Content**: what the block says, or its fields;
  - **Width limits**: stops the block getting too narrow or too wide;
  - **Layout**: wishes for wide screens.
- **Width limits** read "Never narrower than … px" and "Never wider than … px". Each has a hint built from
  `LIMITS`, for example "0 to 224 px, so it still fits on a phone".
- **Layout**:
  - The checkbox reads "Place next to the block above (wide screens only)".
  - The preferred width reads "6 of 12 columns (half)", with a line explaining the 12 columns.
- **A live readout** shows where the layout put the block at the current width, from the placed layout. For
  example "At 1280 px: 455 px wide, 72 px tall, 5 of 12 columns".
- **Style tab.** Each type scale gets a one-line description of how it feels. A sample draws "Aa" at each of
  its sizes on wide screens, for example "Title 68 · Heading 42 · Small heading 26 · Text 16 px".

## Tests

- `apps/editor/test/convert.test.ts`: every sample × every kind is valid and keeps its id, and no content is
  lost unreported. It also covers round trips in each palette group, lossy cases, kept hints, blank blocks and
  undo through the real history.
- `e2e/builder-04.cjs` checks:
  - "Turn into…" is enabled for all 12 website kinds, with the purpose line and the readout;
  - a card, a list, a form and a picture are converted through the picker, the words carry over, the warning
    is shown, the verifier reports 0 violations, and one undo restores the exact saved block;
  - the keyboard path works;
  - the Style tab text is correct.

  Screenshots are in `docs/layout/e2e-screenshots/builder-04/`.
