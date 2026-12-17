# Button links (R48)

Every button of a **Hero** or **Buttons** block has its own label and its own link, set in the Block tab. Before
R48 a button had only a label, and Preview and Download guessed where it went from the label's words. The guess
is still there as **Automatic**, the default, so pages that never chose a link look and behave as before.

## Editing

Select a hero or a Buttons block. The Block tab lists its buttons as closed summary rows, "Shop coffee → Shop
page" (R51, [panel.md](panel.md)); click a row to open its fields. One row is open at a time:

- **Label**: the button's text. You can also click a button of the selected block on the canvas and type the
  label there; Enter, Escape or clicking away finishes. A label too long for one line (over 40 characters or
  9 em in the widest font) is shown shortened at a word, "Join the coffee...", with a hint under the field and
  the standard warning in the Block tab and the outline. The page keeps the typed label; only what is drawn,
  previewed and downloaded is shortened, so the block always lays out.
- **Links to**: a select.
  - **Automatic (…)** names the page, section or action the guess picks today, for example
    "Automatic (Page: Shop)".
  - **Pages**: any other page of the site, by name.
  - **Sections on this page**: each section of the page, named as in the outline. The link scrolls to the
    section's first block.
  - **Add to cart**: offered only on a page with a price, so there is a product. It adds to the same local bag as
    Preview's Add to bag.
  - **Email**, **Phone** and **Web address (new tab)** show an address field, which is checked as you type. An
    email needs `name@domain.tld`; a phone needs 7 to 15 digits, with an optional leading `+`; a web address must
    be `https://` with a host. A web address opens in a new tab in Preview and Download.
- **Remove** (the × at the right of the row) takes the button out, and **Add button** adds one, up to three, and
  opens it. A Buttons block keeps at least one;
  a hero can have none.

Each choice is one undo step. Typing a label or an address coalesces like any other typing in the block.
Hovering a button on the canvas shows where it links to ("Links to Page: Coffee club").

## Storage

A block stores `targets` only when a link has been chosen. It is an array aligned with `labels`, with `null` for
Automatic, and its trailing Automatic entries are dropped. A page that never chose a link, or that went back to
Automatic everywhere, is saved byte for byte as before, so no migration is needed. On load, entries of the wrong
shape become Automatic and entries past the labels are dropped (`model/buttonLinks.ts`, `cleanTargets`).

`targets` never reaches the solver (`compositeDoc.ts`, `EDITOR_ONLY`). Links change no geometry; labels are
re-flowed by the solver as before, and the verifier is unchanged.

| Stored link | Preview and Download |
| --- | --- |
| `{ page }` | opens that page (Download: the sibling file) |
| `{ anchor }` | scrolls to that block |
| `{ action: 'add' }` | adds the page's product to the bag |
| `{ mail }`, `{ tel }` | `mailto:` and `tel:` links |
| `{ url }` | the https address, in a new tab (`target="_blank" rel="noopener noreferrer"`) |

## Broken links

A chosen link breaks when its page is deleted, its section is removed, Add to cart is left on a page without a
price, or its address is not valid. A broken link is kept in the page and flagged the usual way: a warning in the
Block tab and a warning mark on the block in the outline, for example `"Visit us" goes to a section that was
removed. Choose where it links to.` The select then shows "A deleted page (broken)" or "A removed section (broken)".
In Preview and Download a broken button goes nowhere and its tooltip says why. It never falls back to the guess.

Deleting a page (from the top bar's More menu or All pages) asks first when buttons on other pages link to it, and names them, for
example `This button links to it: "Shop coffee" on Home.`

## Changed in Preview

A hero's buttons are now each their own link. Before R48 the whole hero was one link to the first button's
target.

A form's **Send** keeps going to Thank you. Its label is edited in the form's own fields, so R48 leaves it as it is.

## Tests

- `apps/editor/test/buttonLinks.test.ts`: the validators, storage and cleaning, byte identity, alignment with
  empty labels, that the layout is the same with or without links, the chosen link overriding only its button,
  broken links and the delete question.
- `e2e/builder-07-buttons.cjs`: the Block tab list, canvas label editing, each kind of link, the warnings, undo and
  reload, page delete, and clicking every button in Preview and in a downloaded file. Its screenshots are in
  `docs/layout/e2e-screenshots/builder-07-buttons/`.
