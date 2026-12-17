# The starter site

A browser with nothing saved opens a small merchant site, **Fernwood Coffee**, a coffee roaster. Before, it opened
a single page that explained the engine. The starter shows what the builder is for: a site with a menu on every
page, a footer, products with prices and pictures that match what they show.

## Content

- **Pages** (11, in this order; Home first, so it is the site's home page): Home, Shop, Ridge single origin (a
  product page), Gifts, Coffee club, Brewing guide, About, Contact, FAQ, Shipping & returns, Thank you. The first
  five came with G5; R27 added the ecommerce pages a demo merchant would really have.
- **Menu and footer**: the menu bar on top of every page links to the pages a shopper browses: Shop, Gifts,
  Coffee club, Brewing guide, About, Contact (the menu holds at most 6 links). Home is not in it, because the
  brand name leads to Home; the product page is reached from Shop and Home; FAQ, Shipping & returns and Thank you
  are help and checkout pages, so they are left out (All pages → "In the menu" puts any of them back). The footer
  (inverse colour, `docs/editor/site.md` "Footer") has the brand with the address and hours, a "Shop" column
  repeating the menu's links, a "Help" column linking FAQ, Shipping & returns and Contact ("Contact us"), and
  "© {year} Fernwood Coffee" under a divider. Since R45 (starter version 5) it also has the brand mark, the
  tagline "Small-batch coffee, roasted by the mill" and two example social links, Instagram `@fernwoodcoffee`
  and Email `hello@fernwood.example` (a reserved domain), in the Columns arrangement. Its cards have no icons
  (R36, `docs/editor/surfaces.md`).
- **Home**: a hero block (its title in the display font, a sentence and two buttons, SPEC 2.5) with the cup
  picture beside it, then a moving banner, in a soft section; "This week's
  coffees" with a picture and a card per product, side by side; "Why it tastes better" with two big numbers and a
  quote; "Visit us" in an accent section, with the shopfront beside the address.
- **Shop**: each product as a picture beside its price block (size and three tasting notes); the coffee club as
  a price beside a numbered list, in a soft section; a question and answer about grinding.
- **About**, **Contact** (a form whose questions follow the topic, opening hours and parking; see
  [forms.md](forms.md)) and **Thank you** (a short confirmation, a picture and
  two buttons).
- **Ridge single origin** (product detail): a three-picture gallery, the price block (bag size, delivery note,
  tasting notes), a sentence about it, "Choose a grind" as buttons and the buy buttons (Add to bag, Subscribe;
  design only, they go nowhere), details as a list with a question and answer about freshness, reviews (a big
  number rating and two quotes) and "You may also like" with the other two coffees.
- **Gifts** (a collection): three gift cards as price blocks ($25, $50, $100) in one row, brewing gear as a picture beside a
  card with its price (mug, tasting set, storage jar), and a moving banner about gift wrapping.
- **Coffee club** (subscriptions): a picture, the plan's price beside how it works, join buttons, what members
  say (a big number and a quote) and questions and answers.
- **Brewing guide** (a journal page): for each brewer (pour-over, cafetiere, espresso) a picture, the numbered
  steps and the ratio, then a question and answer about water.
- **FAQ**: questions and answers in two groups, Orders and Coffee, and buttons to Contact and Shipping.
  **Shipping & returns**: the delivery rates beside the free-delivery threshold, the returns steps and a question
  about late parcels.
- **Look**: Letter (paper with an oxblood accent). All other settings are the defaults, so the Style tab starts
  from a plain state.

Every block is an ordinary block with a fixed id (`home-hero`, `shop-ridge-pic`, ...), so the user can edit,
move or delete any of it. The layout is the solver's, like any other page: no box is placed by hand, and
`beside` hints only ask for blocks to share a row.

## Data

- `docs/editor/starter.json` (`editor-starter/1`): the site (name, footer text, Look), three products (id, name,
  price, bag size, scene, three notes, a sentence about it), the club plan, the featured product's page (grinds,
  buy labels, details, rating and reviews), the gift cards and gear, the FAQ, shipping rates and returns, and the
  brewing guide. It is local data with no network
  and no platform connection.
- `apps/editor/src/model/starterData.ts` reads it; `starterPages.ts` (the first five pages) and `shopPages.ts`
  (the ecommerce pages) build the pages; `starter.ts` puts them in order: `starterSite()` returns a fresh site and
  pages, and `seedStarter(storage, search)` stores them once.
- Data limits the pages respect: a button label is at most 9 em wide **in every bundled font** ("Subscribe", not
  "Subscribe and save"), a big number's value is one word of at most 12 characters ("4.8/5"), a menu or footer
  has at most 6 links.
- **Font fixes (G4, starter version 3).** Two labels fitted in Inter but not in every Look's fonts (both are
  wider than 9 em in Space Grotesk), so they were shortened: "Compostable bags" → "Plastic-free bags" (Home
  banner) and "A handwritten note" → "A written note" (Gifts). `model/starterFixes.ts` lists them; a browser
  seeded earlier gets each fix once, as one undo step, and only while the label still holds the old text, so a
  user's edit is kept. When a menu link has to be shortened, it also drops a trailing connector ("Gift wrapping &
  handwritten notes" → "Gift wrapping", not "Gift wrapping &").
- **Composition fixes (G3, starter version 4).** Home's opening (a title, a paragraph, buttons and a 16:9 cup)
  became the hero with the cup beside it, and its section colour moved to the page's start section. The three
  gift cards and the two Ridge reviews ask for a quarter (`span: 3`) instead of their default third: at 8
  columns three equal spans do not exist and 3 + 3 + 2 breaks `ratio.siblings` (SPEC 3.6), so the third one fell
  to its own row; a quarter gives 4 + 4 + 4 at 12 columns and 2 + 2 + 2 in the wide lane at 8. `BLOCK_FIXES`
  in `model/starterFixes.ts` replaces the old opening only while it is still the starter's, unedited (compared
  key by key), and the span fixes only apply where no span is stored; both are one undo step.
- **Footer branding (R45, starter version 5).** A browser whose stored footer is still exactly the version 4
  starter footer (its text, Help links and "© 2026 Fernwood Coffee", nothing else, on a site still named Fernwood
  Coffee; an R26 one-line footer counts once migrated) gets the branding above once, as one undo step
  (`model/starterBrand.ts`, from the landing plan). A footer with any edit is left as it is.
- **Beside acceptance.** Every `beside` pair in the starter is drawn in the same row at 1440 and 820 px
  (`test/starter.test.ts`, `e2e/builder-07-composition.cjs`); the old solver stacked 13 of them.

## Pictures

- Four **subject scenes**, `apps/editor/src/theme/pictureSubjects.ts`: a cup on a counter, roasted beans in a bowl,
  two coffee bags on a shelf, a shopfront with an awning. They are seeded, procedural SVG like the other scenes
  (the seed moves the subject and its small details), at any aspect, and use only the four picture slots
  of the picture's section colour, so they pass the same colour check (`docs/editor/themes.md`).
- The starter's pictures have fixed seeds (`fernwood-<block id>`), so the site looks the same in every browser.
- Subject scenes are not part of the random rotation that new pictures draw from. Shuffle on a subject picture
  keeps its scene and only changes the seed.

## Seeding rules

- The starter is stored only when the browser has **no saved pages and no saved site**. A browser with any saved
  page, including one from before sites existed, is left alone, and the starter is never added again after the
  user deletes its pages.
- A browser that got the test pages from R26 has them cleaned up once and the missing shop pages added, as one
  undo step (`test-pages.md`).
- Every page is stored in one form (`docText`, `apps/editor/src/model/storage.ts`): its fields in the order
  `readDoc` builds them (id, title, proportion, blocks, then variant, density, composition, spacing, Look, section
  colours, section styles), without what reading drops (an out-of-range block hint, the Classic Look). The seed,
  every save and a rename write that form, so a page read back and stored again is the same bytes. Before, the
  seed put the Look (`theme`) ahead of the blocks and a save after it, so after any edit and undo the stored page
  differed from the seed (the Look looked lost; it had moved). Now any edit and one undo give back the stored bytes,
  Look included. A page stored by an older version gets this form on its next save.
- `?sample=engine` skips the starter, so an empty browser opens the engine explainer page as before. The engine
  and layout e2e scripts use it, so their pages and screenshots do not change. The Tools menu still has the sample
  page and the website sample.

## Home is the home page (R37)

A browser that opened the editor before the starter existed got the engine explainer, "Sample page", as its only
page, and kept it: the starter seeds only empty storage. Now (`apps/editor/src/model/homePage.ts`):

- A browser whose pages **all** came from the engine samples (`sampleDoc` "Sample page" or `websiteDoc` "Website
  sample", recognised by their block ids) and that has no starter or test page gets the starter site once, as one
  undo step: each sample still identical to what the editor made (compared through `readDoc`, ignoring the random
  page id, as the test-page clean-up does) is removed, the 11 starter pages are added first, so Home is the home
  page (house icon, the brand's link, Preview), and Home opens. A site the user never changed becomes a fresh
  visitor's (menu, footer, colours); a changed one keeps its settings, with the starter's off-menu pages hidden.
- A sample the user edited stays, as an ordinary page after the starter's. A browser with any page of the user's
  own is left alone. Since R52 this holds in developer mode only: outside it, an edited sample is removed too, with
  a notice that offers Undo (`test-pages.md`, "Leftover engine pages").
- It runs once per browser, decided by its own marker `layout-editor:sample-cleanup`, so a reload after undo does
  not run it again, and it also runs in a browser the starter version had already marked. `?sample=engine` sets
  the marker without a change: that browser asked for the explainer.
- An empty store (every page deleted, then a reload) opens the starter Home, never a Sample page, unless
  `?sample=engine` asks for the explainer.

## Tests

- `apps/editor/test/starter.test.ts`: every page is a valid document, solves, and the independent verifier finds
  0 violations at every width; the site is the same on every call; every picture is a subject scene with a source
  of its own; seeding happens once and never over saved pages or with `?sample=engine`.
- `apps/editor/test/pictures.test.ts`: the subject scenes are seeded and deterministic, use only palette colours,
  are never picked at random, and keep their scene on shuffle.
- `e2e/builder-07-starter.cjs`: a first visit opens Home of Fernwood Coffee with its 11 pages and the six menu
  links.
  Each page verifies with 0 violations, passes the independent colour check at 390, 820 and 1440 px, and draws
  only subject scenes. The pictures are identical in a new browser, and a soft and an accent section draw
  different skies. `?sample=engine` opens the explainer. There are no page or console errors. Screenshots are in
  `docs/layout/e2e-screenshots/builder-07-starter/`.
- `e2e/builder-07-merchant.cjs`: a fresh browser lists only the merchant pages, each new page verifies with 0
  violations and is drawn at 1440 and 390 px as Preview exports it (`docs/layout/e2e-screenshots/builder-07-merchant/`),
  and the R26 clean-up is one undo step.
- `apps/editor/test/storage.test.ts`: a page stores the same bytes whatever order its fields were set in, and every
  starter and test page read back and stored again is the bytes it was stored as.
- `e2e/builder-07-undo-bytes.cjs`: on a fresh Home (Look: Letter) at 1440, each edit kind (move by drag and by
  Alt+↓, resize, row gap, add from the Add tab, typing, delete, Look, density, composition, proportion, section
  colour, "Try another layout", a question and a section added to the Contact form, page name, Back to top,
  site name) changes what is stored, and one undo gives back every stored key byte for byte. Red before the fix on every page edit.
- `apps/editor/test/landing.test.ts` (R37) and `apps/editor/test/home.test.ts`: a lone unedited sample becomes the
  starter with Home first and open; in developer mode an edited sample is kept after the starter and the user's
  own pages are left alone; undo and a reload do not run it again; an empty store opens Home.
- `e2e/builder-07-home.cjs`: the exact storage of a browser that had only the Sample page
  (`e2e/builder-07-home.json`) loads the starter, with the house icon on Home, Home open, the site a fresh
  visitor's and 0 violations; one undo restores the Sample page byte for byte and a reload keeps it; the Preview
  brand leads Home; an empty store opens Home. Screenshots are in `docs/layout/e2e-screenshots/builder-07-home/`.
