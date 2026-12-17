# Side panels: spacing and width (R54, R55)

User requests, verbatim: "spacing looks bad, also can you let left and right sidebars' width adjustable".

## Spacing scale (R54)

Every gap, padding and indent in the left sidebar and the right panel is one step of one scale, defined once in
`apps/editor/src/ui/space.css` as CSS custom properties:

| Token | px | Used for |
|---|---|---|
| `--space-xs` | 4 | inside a control (icon to label, a segmented switch's options) |
| `--space-s` | 8 | a caption to its control, a hint under its control, a checkbox to its text, rows of a list, a chooser card's padding |
| `--space-m` | 12 | fields inside a group, a group's padding, the panel's edge |
| `--space-l` | 16 | between groups |

The group rules:

- **Panel.** A tab's body is inset `m` and puts `l` between its groups. The Site panel uses the same gap, so Logo,
  Top of every page and Footer no longer run into each other.
- **Group** (`.fieldset`). The group stacks its fields `m` apart inside an `m` padding. Its legend lines up with the
  content, and it is never wider than the panel: `min-width: 0`. A `<fieldset>` defaults to its content's
  min-width, which was what let the 260 px menu-bar previews push "Top of every page" 21 px past the panel and
  the 266 px footer-style cards overflow their 239 px box, giving the Site tab a horizontal scrollbar.
- **Field.** A caption sits `s` above its control. A hint that follows a control sits `s` under it, never beside it.
  Buttons that belong together sit in one `.field-row`, `s` apart, wrapping as needed. A control and its hint go in a
  `.field-stack`.
- **Checkbox row.** The box sits on the group's content edge, top-aligned with the first line of its text, `s` from
  the text, which wraps under itself.
- **Choosers.** The menu-bar and footer arrangement cards share one component, `ui/ArrangementThumb.tsx`:
  - The preview is the real arrangement, drawn at 1104 px on a 12-column grid and scaled to the card's measured
    width (`ui/thumbWidth.ts`, a ResizeObserver), so it fills the card at every panel width.
  - Under the preview are a short name and one secondary line (`ChoiceName` in `model/navbar.ts`).
  - The menu-bar choices are named In a row, Links right, Links centred, Centred, With a button and Compact. The
    footer choices are named Columns, Centred and One row.
- **Logo.** The mark and its description sit `m` apart. Upload/Replace and Remove share one row, and the format hint
  and any error sit under them.
- **Left sidebar.** The site name and the First steps card use the same tokens.
- **Landing notice** (R52). The notice that leftover sample pages were removed sits in the workspace's flow, above
  the hint bar and inset `m`. It used to sit fixed over the canvas toolbar.

Repeated-item editors (Buttons, Help links, social links, form questions) use R51's summary rows
(`ui/items.css`, `docs/editor/panel.md`), which this pass leaves alone. Their steps are the same scale: 8 px between
rows (`s`), with the add control 12 px under the list (`m`, the group's gap). The rows sit inside the same groups.

## Resizable sidebars (R55)

Each sidebar has a drag handle on its inner edge (`ui/SideResizer.tsx`). The handle is a 9 px strip, centred on the
border, that shows a line on hover and on focus. It is a focusable `role="separator"` with `aria-orientation="vertical"`,
`aria-controls` (`sidebar` or `rightpanel`) and `aria-valuenow`, `aria-valuemin` and `aria-valuemax` in px.

| Panel | Min | Default | Max |
|---|---|---|---|
| Left sidebar | 200 | 240 | 400 |
| Right panel | 272 | 288 | 480 |

- **Drag** the handle. The width follows the pointer and is saved when you let go.
- **Keys:** ←/→ move the edge 16 px the way the arrow points, so on the right panel ← widens it. Page Up and Page
  Down widen or narrow by 64 px. Home and End go to the minimum and the maximum.
- **Reset:** a double-click or Enter returns the panel to its default and forgets the saved width.
- **Clamping:** past its default, a panel only widens while the canvas keeps at least 480 px beside the other
  panel (`sideBounds`). It is never clamped below its default, so a narrow window keeps the layout it had. A
  narrower window re-clamps both widths, and a wider one gives the chosen width back.
- **Storage:** the widths are an editor preference, saved per browser under `layout-editor:sidebar-widths` as
  `{"left":…,"right":…}` (`ui/sideWidths.ts`). They are kept apart from the site and its pages, so resizing never
  changes `docText`, the site's stored bytes or the undo history. Undo after a resize undoes the last edit.
- **Layout:** the app grid's columns read `--left-w` and `--right-w` (`ui/app.css`), so the canvas takes the
  rest of the window and scales the page to fit. The panels' content reflows: the inputs, the chooser previews
  and the page-list rows all follow the width.

## Toolbar (builder/08)

The toolbar above the canvas spans the canvas and the right panel, so its room depends on the window and both
sidebars. It is a size container (`ui/app.css`), and as it narrows it gives way in a fixed order:

| Toolbar width (content box) | Hidden |
|---|---|
| ≤ 840 px | the width ruler; the width field stays |
| ≤ 700 px | the Preview and Download labels; the buttons keep their icons, `aria-label` and title |
| ≤ 520 px | the zoom-in and zoom-out steps; the zoom reset and Fit stay |

At an 820 px window with the default sidebars, the 580 px toolbar shows its icons only. Before this change it ran
past the window and hid the side-panel toggle, Preview and Download. `e2e/builder-08-toolbar.cjs` checks windows of
768, 820, 1024, 1280 and 1440 px, and 1024 px with both sidebars at their widest. At each width, nothing may run
past the toolbar, nothing may scroll sideways, and every control must be inside the window and take a click. It
also checks the order above and that Preview opens at 820. On f8a8ec0 the 768, 820 and 1024 px steps fail.

## Checks

`e2e/builder-07-sidebars.cjs` (in `yarn editor:e2e`) runs in a 1440 × 900 window. It checks:

- the handles' roles and values;
- that nothing runs past either panel's edge, and no scroller scrolls sideways, at the minimum, default and maximum
  widths, in the left sidebar, the Site panel, a hero's Block tab, the Add tab and the Style tab. Every menu-bar
  and footer-style card must also sit inside its chooser;
- that the canvas takes the rest of the window, and the Site panel's inputs and previews reflow;
- drags, including past both ends; arrow and Page keys; Home, End, Enter and a double-click;
- that a reload keeps both widths;
- that resizing leaves every other stored byte and the undo/redo state unchanged, and undo then undoes the last
  rename.

On c68a724, before this change, 9 of its 10 steps fail. There is no handle, and the Site panel scrolls sideways
(308 > 287).

Screenshots are in `docs/layout/e2e-screenshots/builder-07-sidebars/`:

- `site-panel-before.png` and `site-panel-before-2.png`;
- `site-panel-after.png`;
- `sidebars-min-1440.png` and `sidebars-max-1440.png`.
