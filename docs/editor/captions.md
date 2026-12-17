# Image captions

## The problem

A picture could not carry words of its own. Saying what a photo shows, or who took it, meant adding a separate
text block, which the solver was free to place beside the picture, after it or on another row.

## The design

A caption is optional words under an image's picture, inside the image's own box (SPEC 2.2, 3.4 and 5.1).

- **Off by default.** An image without `caption` has no caption, and a page without captions lays out byte for
  byte as before. Nothing is migrated.
- **Adding one.** Select a picture and click **Add caption** under it, or turn on **Caption** in its Block tab.
  The caption starts empty: the canvas shows a "Write a caption" placeholder, and Preview and Download show
  nothing.
- **Writing it.** Type on the page, like any other text (a click on the caption opens it again). Enter or
  Escape stops typing. The Block tab's field edits the same words.
- **Removing it.** Turn off **Caption**, or clear the words. A caption with no words is removed when typing
  stops, so it never leaves an empty band under the picture.
- **One undo step.** Adding a caption and typing it are one step: the edits share the block's coalescing key, as
  typing in a text block does. Turning it off, or clearing it, is another. Undo of an added caption gives back
  the page's exact layout.
- **Kept.** The caption is part of the stored page, so it survives a reload, and it is in the export.

## How it is drawn (no free styling)

- The caption is set at the type scale's text size (`textSize`, the smallest step) on `textLineHeight`, in the
  page's body font, in the section's `muted` role. There is no size, colour or font choice.
- The solver breaks it into lines in the box's width `W`, as it does a text block (SPEC 4.3), and adds
  `c = lines * textLineHeight` to the image's height. The picture keeps the top `H - c`; the caption fills the
  bottom `c`. So there is no gap, no clipping and no dead space, and the lines always wrap within the picture's
  width. A bleeding or slanted picture's caption stays on the box's own columns.
- The verifier re-derives `c` from the words, the font and the scale on its own and checks the box's height,
  every caption word's width (`clip.word`) and the picture's crop with the caption taken off.

## Limits and warnings

- At most 200 characters (`image.captionChars` in `docs/layout/data/limits.json`), and each word at most 8 em
  (`captionWordEm`), so a caption always fits the narrowest box an image can get.
- Longer words are kept in the page, never cut. The Block tab shows the standard warning ("Caption too long: it
  is left off the page until it is shorter.") with a character count, the outline marks the block, and the
  canvas shows the caption as a problem placeholder. The page is laid out without the caption until it is
  fixed, so the layout never breaks.

## Everywhere images go

- Editor canvas, Preview and Download draw the picture and its caption as an HTML `figure` with a `figcaption`.
- When an image has no alt text, its caption is used as the picture's description (block labels, the outline
  and the exported `img` alt).
- Composite blocks (cards, product cards and so on) draw no images, so captions do not apply to them.

## Code

- `model/captions.ts`: add, set and finish a caption.
- `model/page.ts`: the caption's status, placeholder and warning.
- `model/geometry.ts`: the caption's band in the image box (`captionOf`, `pictureHeight`).
- `ui/CaptionEditor.tsx`, `ui/CaptionField.tsx`, `ui/SelectionChrome.tsx`: typing on the page, the Block tab
  field and **Add caption**.
- `export/render.ts`: the `figure` in Preview and Download.
- `packages/layout` (solver) and `packages/layout-verify` (verifier): the height maths, each on its own.
- `e2e/builder-07-caption.cjs`: the browser test.
