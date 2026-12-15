# Default block widths

Every block kind has a default width, which it takes when you add it and as long as you have not resized it.
Defaults are grid rules, never free sizes: a **lane** (`text`, `wide` or `full`, SPEC 3.3) for a block on a row of
its own, and for kinds meant to sit side by side a **span** in twelfths. The rule and its proof obligations are
in SPEC 3.7 (`default.lane`, 6.4); the solver's table is `packages/layout/src/defaults.ts` and the verifier keeps
its own copy in `packages/layout-verify/src/checks/defaults.ts`.

| Kind | Default | Reason |
| --- | --- | --- |
| Divider | full lane, alone until resized | A rule separates whole parts of the page, so it runs edge to edge of the content and never sits beside a block. |
| Menu bar | full lane, alone | Navigation spans the page; it already stood alone in the full lane (SPEC 3.3). |
| Footer | full lane, alone | The page's closing band spans the page, like the menu bar. |
| Moving banner | full lane, alone until resized | A ticker reads as a band across the page; a narrow one looks like a bug. |
| Title, heading, small heading | full lane, alone | Headings already stand alone in the full lane (SPEC 3.3); their text still wraps at its own measure. |
| Image | wide lane | Pictures carry the page and earn more width than prose; where a picture cannot fit the wide lane within its crop and height caps it falls back to the text lane. |
| Chart | wide lane | Plots need horizontal room for their axis and bars. |
| Form | wide lane | Fields side by side need more than a reading measure. |
| Step-by-step form | wide lane | Same as a form, with its step bar across the top. |
| Buttons | wide lane | A button row lines up with pictures and forms, not with the text column. |
| Text | text lane | A readable measure of about 60–75 characters. |
| Bulleted and numbered list | text lane | Lists are prose and read at the same measure. |
| Quote | text lane | Prose, set at the reading measure. |
| Question and answer | text lane | Prose, set at the reading measure. |
| Rating question | text lane | A short prompt with a scale; wider only spreads it out. |
| Card | span 4 (a third), text lane alone | Cards come in threes beside each other; a lone card keeps a readable width. |
| Price | span 4 (a third), text lane alone | Price plans compare side by side in threes. |
| Big number | span 3 (a quarter), text lane alone | Key figures sit four abreast. |
| Hero | span 6 (a half), wide lane alone | A big title meant to sit beside a large picture, half and half; alone it lines up with pictures. |

What the rules mean in practice:

- **Phones (4-column tiers):** neither the lane rule nor the default spans bind (span hints count from 8 columns,
  SPEC 2.6); blocks stack, or short ones pair, as the plain costs decide.
- **Dividers and banners** stand alone in the full lane while un-resized (SPEC 3.3, `alone.row`); once resized,
  their span places them like any other block.
- **Beside others:** a row of several boxes is not bound by a default lane; the costs choose its lane, and default
  spans pull cards, prices and big numbers towards thirds and quarters.
- **Resized blocks:** a block you resized keeps its stored span and the lane that span prefers.
- **Saved pages:** stored spans are kept as they are; blocks without one take these defaults, so a lone image or
  divider on an older page may get wider when the page is opened.
