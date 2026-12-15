# The starter site

A browser with nothing saved opens a small merchant site, **Fernwood Coffee**, a coffee roaster. Before, it opened
a single page that explained the engine. The starter shows what the builder is for: a site with a menu on every
page, a footer, products with prices and pictures that match what they show.

## Content

- **Pages**: Home, Shop, About, Contact, Thank you, in that order (Home first, so it is the site's home page). The
  site's menu bar is on top of every page and links to all five, and the footer (inverse colour) is at the bottom
  (`docs/editor/site.md`).
- **Home**: a hero (title, text, two buttons, a cup picture, a moving banner) in a soft section; "This week's
  coffees" with a picture and a card per product, side by side; "Why it tastes better" with two big numbers and a
  quote; "Visit us" in an accent section, with the shopfront beside the address.
- **Shop**: each product as a picture beside its price block (size and three tasting notes); the coffee club as
  a price beside a numbered list, in a soft section; a question and answer about grinding.
- **About**, **Contact** (a form, opening hours, parking) and **Thank you** (a short confirmation, a picture and
  two buttons).
- **Look**: Letter (paper with an oxblood accent). All other settings are the defaults, so the Style tab starts
  from a plain state.

Every block is an ordinary block with a fixed id (`home-hero`, `shop-ridge-pic`, ...), so the user can edit,
move or delete any of it. The layout is the solver's, like any other page: no box is placed by hand, and
`beside` hints only ask for blocks to share a row.

## Data

- `docs/editor/starter.json` (`editor-starter/1`): the site (name, footer text, Look), three products (id, name,
  price, bag size, scene, three notes, a sentence about it) and the club plan. It is local data with no network
  and no platform connection.
- `apps/editor/src/model/starter.ts` builds the pages from it: `starterSite()` returns a fresh site and pages,
  and `seedStarter(storage, search)` stores them once.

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
- `?sample=engine` skips the starter, so an empty browser opens the engine explainer page as before. The engine
  and layout e2e scripts use it, so their pages and screenshots do not change. The Tools menu still has the sample
  page and the website sample.

## Tests

- `apps/editor/test/starter.test.ts`: every page is a valid document, solves, and the independent verifier finds
  0 violations at every width; the site is the same on every call; every picture is a subject scene with a source
  of its own; seeding happens once and never over saved pages or with `?sample=engine`.
- `apps/editor/test/pictures.test.ts`: the subject scenes are seeded and deterministic, use only palette colours,
  are never picked at random, and keep their scene on shuffle.
- `e2e/builder-07-starter.cjs`: a first visit opens Home of Fernwood Coffee with five pages and a menu link to each.
  Each page verifies with 0 violations, passes the independent colour check at 390, 820 and 1440 px, and draws
  only subject scenes. The pictures are identical in a new browser, and a soft and an accent section draw
  different skies. `?sample=engine` opens the explainer. There are no page or console errors. Screenshots are in
  `docs/layout/e2e-screenshots/builder-07-starter/`.
