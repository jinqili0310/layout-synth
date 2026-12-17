# Preview

Preview shows the site as a visitor sees it: a working site you can click through, not a picture of the page.
It also shows the site at a few device sizes. The editor's canvas is unchanged. You still edit there, and nothing
on the canvas is a link.

This is how Shopify's theme editor works too. With the preview inspector off, its preview can be browsed like a
store, and its View preview opens a working store. Before this change, our Preview was a still picture: menus,
buttons and forms were painted and did nothing (R28).

## What works

- **Links.** The menu, the footer (its Shop and Help columns, R34), buttons, and product cards or pictures open the site's other pages inside
  Preview. The bar shows the current page's title.
- **History.** Back and Forward in the bar move through the pages visited in Preview. Exit preview, or Escape
  (also when focus is inside the site), returns to the editor on the page you started from.
- **Buttons** have hover, press and focus styles. All of them use the page's Look colours.
- **Options.** On a product page, a row of buttons that leads nowhere becomes a choice of options, such as a
  grind. One option is picked at a time, and its state is exposed with `aria-pressed`.
- **Bag.** Add to bag (or Buy, Subscribe, Join, Order…) on a product page adds the product to a bag. A "Bag (n)"
  button appears, and a drawer lists each item with its chosen options, a Remove link and the total.
  - The product data is the page's own: its title, and the amount and plan of its price block.
  - Check out empties the bag and goes to Thank you.
  - Nothing leaves the browser. There is no payment, no account and no platform (the POC rule).
- **Forms** are real forms, with a control for each field type. A form whose questions have conditions shows and
  hides them as you answer, and the page re-flows to the solver's layout of the new state. Send asks for the shown
  required questions, then goes to Thank you. Only shown answers are recorded, and nothing is sent anywhere
  ([forms.md](forms.md)).
- **Keyboard.** Every link, button and field is a real `<a>`, `<button>` or `<input>`, so Tab, Enter and Space
  work. Focus moves to the new page when the page changes. The drawer is a modal dialog: the page behind it is
  inert, focus goes into the drawer, and Escape closes it before a second Escape leaves Preview.
- **Compact menu (R41).** A menu bar drawn in its compact form (picked, or collapsed by rule on a narrow width;
  [site.md](site.md)) has a real menu button (`<button aria-expanded aria-controls aria-label="Menu">`,
  `export/liveNavbar.ts`). It opens a list of the menu's links under the bar; a link goes to its page, focus
  leaving the list closes it, and Escape closes it before a further Escape leaves Preview. Download behaves the
  same.
- **Logo (R50).** The site's brand mark ([site.md](site.md) "Logo") is drawn in the menu bar and footer on every
  page of Preview, and an uploaded logo is also the page's icon. Download includes it the same way, inside the file.

## Where links go

Nothing new is stored in the page or site model. Targets are worked out from the labels each time Preview
opens (`apps/editor/src/export/targets.ts`), so every existing page works and renaming a page re-links it.

| Item | Goes to |
| --- | --- |
| Menu brand | the first page (Home) |
| Menu and footer links | the page whose menu label is the link (`linkLabel`); otherwise the page sharing most of the label's words, the earlier page winning a tie |
| Buttons | a page the label names, other than the current one. On a product page (one with a price), a buying word means **Add to bag**. A row where nothing resolves, on a product page, becomes **options**. Anything left scrolls to a heading on the same page that has all the label's words ("Visit us" → the "Visit us" heading), or does nothing |
| Card or price | the page whose title is its name (the text before a comma, as in "Ridge single origin, $18"). A picture placed beside such a card goes to the same page |
| Form | Send goes to **Thank you**: the first page whose title starts with "Thank" |

A button with no target is still a working button with hover and press styles; it just goes nowhere.

These are the **Automatic** links. Since R48 the merchant can choose any button's link in the Block tab: a
page, a section, Add to cart, an email, a phone number or an https address that opens in a new tab. A chosen
link replaces the guess for that button only, a broken chosen link goes nowhere, and each hero button is its own
link (`docs/editor/buttons.md`).

On the starter (Fernwood Coffee):
- Home's "Shop coffee" opens Shop, and "Visit us" scrolls to the "Visit us" heading.
- Shop's Ridge card and picture open Ridge single origin, which has three grind options and two add buttons:
  Add to bag, and Subscribe, which is added with "Subscribe" in its details.
- Coffee club's "Join the club" adds the club to the bag, and "Give it as a gift" opens Gifts.
- FAQ's buttons open Contact and Shipping & returns.

## Devices (R29)

The bar has these presets, CSS pixels, portrait (`apps/editor/src/ui/devices.ts`):

| Preset | Size |
| --- | --- |
| Fit window (default) | the window |
| Phone | 390 × 844 |
| Large phone | 430 × 932 |
| Tablet | 820 × 1180 |
| Laptop | 1440 × 900 |
| Desktop | 1920 × 1080 |

- The site is laid out at exactly the preset's width, in a frame of that size, and scrolls inside the frame.
- A frame that doesn't fit the window is scaled down to fit, never up. The bar shows the size and the zoom %.
- **Rotate** swaps width and height for phones and tablets. It is disabled for Fit window, Laptop and Desktop.
- There are presets only, with no typed sizes.
- The device and the rotation stay chosen through page changes and bag actions. Back and Forward keep the
  page's place.

## How it is built

- **Opening Preview** builds one HTML document: the open page as `#page-data`, plus a `#site-data` bundle with
  the site's other pages (each with its site top and footer, and its layout) and the CSS of every Look the site
  uses.
  - The open page reuses the canvas's layout.
  - The other pages are laid out in a solver worker of their own (`ui/siteSolver.ts`), one after another, and
    layouts are kept per page. The 11-page starter takes under a second.
  - Until the document is ready, Preview says "Laying out the site…".
- **Inside the document**, `export/router.ts` keeps its own history, the option choices and the bag, and draws
  each page with the same script that lays out a download (`export/render.ts`). `export/live.ts` turns the
  painted marks into links, buttons and fields.
  - Page links use `#/<id>` and are handled in the document, because an `about:srcdoc` frame cannot use the
    browser's history.
- **The bar and the frame** talk through `postMessage`. The frame reports its page title, whether Back and
  Forward are possible, and its bag count, and it forwards Escape. The bar sends Back and Forward. Each side only
  accepts messages from the other: the frame accepts its parent, and the bar accepts its own frame.

## Download

**Decision: a download keeps the same behaviour, one file per page.** This was cheap because a download and
Preview share the runtime.

- A downloaded page has working buttons, options, form fields and a bag with its drawer.
- Its page links point to the sibling file names (`fileNameFor(title)`, as in `shop.html`), so pages downloaded
  into one folder link to each other.
- Check out and Send open `thank-you.html`.
- The bag lives in the page and is not carried from one file to the next. Carrying it would need storage, which
  is out of scope for the POC.
- A download carries only its own page, not the site bundle, so the file stays one page's size.

## Not done

- **A "Try it" (inspector off) toggle on the canvas** was skipped. The canvas would need a second mode in which
  clicks no longer select, and that is not small. Preview is the try-it mode, one click away, and Escape returns
  to the same page.
- **Free-typed device sizes** were left out on purpose (presets only).

## Tests

- `apps/editor/test/preview.test.ts` checks:
  - where the starter's links, buttons, cards and pictures go;
  - the options and add buttons on product pages;
  - the bag total;
  - the site bundle in the HTML;
  - the device frame sizes and fit scale.
- `e2e/builder-07-preview.cjs` runs the flow at Fit window, and again at Phone size with the device kept:
  menu → Shop → product (Enter) → grind (Space) → Add to bag (count 1) → Check out → Thank you → Back → Contact
  form typed (topic Order, order number) and sent → Thank you → Escape back to the start page.
  - For each preset, and rotated for phones and tablets, it checks that the page in the frame lays out at exactly
    that width, that nothing is wider than the frame, and that the zoom matches the drawn size.
  - The verifier's CLI checks the frame's page data with 0 violations, and every other page in the bundle too.
  - It records `preview-flow.webm` and saves `cart-drawer.png`, `device-phone.png`,
    `device-phone-landscape.png`, `device-tablet.png` and `device-desktop.png` to
    `docs/layout/e2e-screenshots/builder-07-preview/`.
