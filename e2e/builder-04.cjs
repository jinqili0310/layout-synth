/**
 * "Turn into…" and the Block tab's help, end to end in a real browser (docs/editor/turn-into.md).
 *
 *   node e2e/builder-04.cjs
 *
 * What it checks:
 *   1. The "Turn into…" button is enabled for every kind of block on the website sample, and the Block tab says
 *      what the block is for and where the layout put it.
 *   2. A picture, a numbered list, a card and a form are each turned into another kind through the picker; their
 *      words carry over, the tile warned about what would be lost, the verifier still finds 0 violations, and one
 *      undo brings back the exact block that was there.
 *   3. The picker works from the keyboard: search, arrows, Enter, Escape.
 *   4. The Style tab describes the chosen type scale and shows its sizes.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-04/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, laidOut, verifyNow, tools, panelTab, selectBlock, outlineIds } = require('./editor-server.cjs');

useShots('builder-04');

const SVG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#7aa"/></svg>');
const WEBSITE = ['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9', 'w10', 'w11'];

/** The saved copy of block `id` (the page store is written shortly after each edit), as JSON text. */
const storedBlock = (page, id) => page.evaluate((id) => {
  for (const key of Object.keys(localStorage).filter((k) => k.startsWith('layout-editor:page:'))) {
    const block = JSON.parse(localStorage.getItem(key) ?? '{}').blocks?.find((b) => b.id === id);
    if (block) return JSON.stringify(block);
  }
  return '';
}, id);

async function savedAs(page, id, predicate, what) {
  for (let i = 0; i < 100; i += 1) {
    const text = await storedBlock(page, id);
    if (text !== '' && predicate(JSON.parse(text))) return JSON.parse(text);
    await page.waitForTimeout(50);
  }
  throw new Error(`block ${id} was never saved as ${what}: ${await storedBlock(page, id)}`);
}

async function website(page) {
  await tools(page);
  await page.getByTestId('website-page').click();
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('tools').click();
  return laidOut(page, 12);
}

async function openPicker(page) {
  const button = page.getByTestId('turn-into');
  expect(await button.isEnabled(), '"Turn into…" is disabled');
  await button.click();
  await page.getByTestId('turn-into-popover').waitFor();
}

/** Turns the selected block into `kind` through the picker; returns the warning its tile showed. */
async function turnInto(page, kind) {
  await openPicker(page);
  const tile = page.getByTestId(`turn-into-${kind}`);
  const note = (await tile.locator('.palette-note').count()) > 0 ? await tile.locator('.palette-note').innerText() : '';
  await tile.click();
  await page.getByTestId('turn-into-popover').waitFor({ state: 'detached' });
  await settled(page);
  return note;
}

async function verified(page) {
  const result = await verifyNow(page);
  expect(/^Verified: 0 violations/.test(result), `verify: ${result}`);
  await page.getByTestId('tools').click();
}

/** Converts `id`, checks the saved block, verifies, undoes, and checks that the exact block came back. */
async function convertAndUndo(page, id, kind, check) {
  await selectBlock(page, id);
  await panelTab(page, 'block');
  const before = await storedBlock(page, id);
  const note = await turnInto(page, kind);
  const after = await savedAs(page, id, (b) => JSON.stringify(b) !== before, kind);
  check(after, note);
  expect(await page.getByTestId('block-tab').getAttribute('data-block-id') === id, 'the converted block is not selected');
  await verified(page);
  await page.keyboard.press('ControlOrMeta+z');
  await settled(page);
  const back = await savedAs(page, id, (b) => JSON.stringify(b) === before, 'the block before');
  return { after, back, note };
}

async function main() {
  console.log('Builder stage 4: "Turn into…" and plain-language help');
  const editor = await startEditor();
  const browser = await chromium.launch();
  const errors = [];
  const { results, step } = stepper();
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

    await step('"Turn into…" is enabled for every kind, with what the block is for and where it sits', async () => {
      await page.goto(`${editor.url}/?sample=engine&w=1315`, { waitUntil: 'load' });
      await page.evaluate(() => localStorage.clear());
      await page.reload({ waitUntil: 'load' });
      await laidOut(page, 13);
      await website(page);
      for (const id of WEBSITE) {
        await selectBlock(page, id);
        await panelTab(page, 'block');
        expect(await page.getByTestId('turn-into').isEnabled(), `"Turn into…" disabled for ${id}`);
        expect((await page.getByTestId('block-purpose').innerText()).length > 10, `no purpose line for ${id}`);
        const geometry = await page.getByTestId('block-geometry').innerText();
        expect(/^At 1315 px: \d+ px wide, \d+ px tall, (\d+ of \d+ columns?|the full width \(\d+ columns\))$/.test(geometry), `${id}: ${geometry}`);
      }
      await selectBlock(page, 'w7');
      await shoot(page, 'block-tab-card.png');
      return `${WEBSITE.length} blocks`;
    });

    await step('a card turns into text, keeping its title and text; undo restores the card', async () => {
      const { after } = await convertAndUndo(page, 'w7', 'text', (b, note) => {
        expect(b.kind === 'text' && b.text === 'Sourdough. Three days of slow rising for a crust that crackles.', `text: ${JSON.stringify(b)}`);
        expect(note === '', `unexpected warning "${note}"`);
      });
      return after.text;
    });

    await step('a numbered list turns into buttons, and the tile warned that only three are kept when it had four', async () => {
      await selectBlock(page, 'w3');
      await panelTab(page, 'block');
      await page.getByTestId('field-items').fill('Order\nBake\nCollect\nEnjoy');
      await savedAs(page, 'w3', (b) => b.items.length === 4, 'a four-item list');
      const { after, note } = await convertAndUndo(page, 'w3', 'buttons', (b, warning) => {
        expect(JSON.stringify(b.labels) === JSON.stringify(['Order', 'Bake', 'Collect']), `buttons: ${JSON.stringify(b)}`);
        expect(warning === 'Only the first 3 lines are kept', `warning "${warning}"`);
      });
      return `${after.labels.join(' | ')}; "${note}"`;
    });

    await step('a form turns into a bulleted list of its fields; the tile warned about the button', async () => {
      const { after, note } = await convertAndUndo(page, 'w10', 'bulleted', (b, warning) => {
        expect(b.kind === 'list' && b.style === 'bulleted' && b.items.join('|') === 'Name|Email|Message', `list: ${JSON.stringify(b)}`);
        expect(/"Get in touch"|"Send"/.test(warning), `warning "${warning}"`);
      });
      return `${after.items.join(', ')}; "${note}"`;
    });

    await step('a picture turns into a card; the tile warned that the picture goes, its description becomes the text', async () => {
      await selectBlock(page, 'w11');
      await panelTab(page, 'add');
      const count = (await outlineIds(page)).length;
      await page.getByTestId('add-image').click();
      await page.getByTestId('block-tab').getByLabel('Image address').fill(SVG);
      await page.getByTestId('block-tab').getByRole('button', { name: 'Use' }).click();
      await page.getByText('Shape 4:3').waitFor({ timeout: 10_000 });
      await page.getByTestId('block-tab').getByLabel('Image description').fill('Fresh loaves on the counter');
      await laidOut(page, count + 1);
      const id = await page.getByTestId('block-tab').getAttribute('data-block-id');
      await savedAs(page, id, (b) => b.alt === 'Fresh loaves on the counter', 'a described picture');
      const { after, note } = await convertAndUndo(page, id, 'card', (b, warning) => {
        expect(b.kind === 'card' && `${b.title} ${b.text}`.includes('Fresh loaves on the counter'), `card: ${JSON.stringify(b)}`);
        expect(warning === 'Picture will be removed', `warning "${warning}"`);
      });
      await shoot(page, 'after-undo-picture.png');
      return `"${after.title}" / "${after.text}"; "${note}"`;
    });

    await step('the picker works from the keyboard: search, Enter, arrows and Escape', async () => {
      await selectBlock(page, 'w2');
      await panelTab(page, 'block');
      await openPicker(page);
      expect(await page.getByTestId('turn-into-search').evaluate((el) => el === document.activeElement), 'search is not focused');
      expect(await page.getByTestId('turn-into-text').getAttribute('aria-current') === 'true', 'Text is not marked current');
      await page.keyboard.type('quote');
      await shoot(page, 'picker-search.png');
      await page.keyboard.press('Enter');
      await page.getByTestId('turn-into-popover').waitFor({ state: 'detached' });
      expect(await page.getByTestId('turn-into').evaluate((el) => el === document.activeElement), 'Enter did not return focus to the button');
      const quote = await savedAs(page, 'w2', (b) => b.kind === 'quote', 'a quote');
      await page.keyboard.press('ControlOrMeta+z');
      await savedAs(page, 'w2', (b) => b.kind === 'text', 'text again');
      await openPicker(page);
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      const focused = await page.evaluate(() => document.activeElement?.getAttribute('data-testid'));
      expect(focused === 'turn-into-h1', `focus on ${focused}`);
      await page.keyboard.press('Escape');
      await page.getByTestId('turn-into-popover').waitFor({ state: 'detached' });
      expect(await page.getByTestId('turn-into').evaluate((el) => el === document.activeElement), 'Escape did not return focus');
      expect(await page.getByTestId('block-tab').getAttribute('data-block-id') === 'w2', 'Escape deselected the block');
      await verified(page);
      return `quote "${quote.text.slice(0, 30)}…", arrows reach ${focused}`;
    });

    await step('the Style tab explains the proportion and shows its sizes', async () => {
      await panelTab(page, 'style');
      const help = await page.getByTestId('proportion-golden').innerText();
      const sample = await page.getByTestId('scale-sample').innerText();
      expect(/62 \/ 38/.test(help) && /Title 68 · Heading 42 · Small heading 26 · Text 16 px/.test(sample), `${help} / ${sample}`);
      await page.getByTestId('proportion-minor-third').click();
      await settled(page);
      const changed = await page.getByTestId('scale-sample').innerText();
      expect(/Title 28 · Heading 23 · Small heading 19/.test(changed), changed);
      await shoot(page, 'style-tab.png');
      await page.keyboard.press('ControlOrMeta+z');
      await settled(page);
      return changed.replace(/\s+/g, ' ');
    });

    await step('no page or console errors', async () => {
      expect(errors.length === 0, errors.join('\n'));
    });
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed ? `${failed} of ${results.length} steps failed.` : `All ${results.length} steps passed.`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => { console.error(e); process.exit(1); });
