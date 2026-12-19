/**
 * Default block widths (R24, SPEC 3.7, docs/editor/block-widths.md). Checks:
 *   1. Every palette item, added below a lone heading, lands in its kind's default lane at 1440 and 820 px
 *      (12 and 8 columns) and stacks at 390 px; deleting it gives back the identical layout.
 *   2. Default spans: three cards, three prices and four big numbers sit side by side in thirds and quarters at
 *      1440 px and stack at 390 px.
 *   3. A page with one block of every kind at 1440 px verifies with 0 violations.
 * No page error and no console error is allowed. Screenshots go to docs/layout/e2e-screenshots/builder-07-widths/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, useShots, panelTab, verifyNow, selectBlock } = require('./editor-server.cjs');

useShots('builder-07-widths');

/** An independent copy of the table in docs/editor/block-widths.md: the lane a lone, un-resized block takes. */
const LANE = {
  text: 'text', list: 'text', quote: 'text', qa: 'text', rating: 'text', card: 'text', price: 'text', number: 'text',
  image: 'wide', chart: 'wide', form: 'wide', steps: 'wide', buttons: 'wide', hero: 'wide',
  heading: 'full', menu: 'full', footer: 'full', divider: 'full', banner: 'full',
};
const SPANS = [['card', 3, 4], ['price', 3, 4], ['number', 4, 3], ['hero', 2, 6]];

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
  expect((await page.getByTestId('page').getAttribute('data-width')) === String(w), `canvas width is not ${w}`);
}

/** Every drawn box as id, lane, columns and its position, in drawing order. */
const layoutOf = (page) => page.locator('[data-testid=page] .lp-hit').evaluateAll((els) => els.map((el) => {
  const box = el.querySelector(':scope > .lp-box');
  return { id: box.dataset.block, kind: box.dataset.kind, lane: el.dataset.lane, col: Number(el.dataset.col), span: Number(el.dataset.span),
    pos: ['left', 'top', 'width', 'height'].map((k) => box.style[k]).join(',') };
}));
const signature = (boxes) => boxes.map((b) => `${b.id}:${b.lane}:${b.col}/${b.span}@${b.pos}`).join(' ');

async function addItem(page, item) {
  const drawn = async () => (await layoutOf(page)).map((b) => b.id);
  const before = await drawn();
  await panelTab(page, 'add');
  await page.getByTestId(item).click();
  await settled(page);
  await page.keyboard.press('Escape');
  await settled(page);
  const added = (await drawn()).filter((id) => !before.includes(id));
  expect(added.length === 1, `${item} added ${added.length} blocks`);
  return added[0];
}

async function deleteBlock(page, id) {
  await selectBlock(page, id);
  await page.getByTestId('selection').getByRole('button', { name: 'Delete' }).click();
  await settled(page);
}

async function stepEachKind(page) {
  await page.getByRole('button', { name: 'New page' }).click();
  await settled(page);
  // A heading stands alone (SPEC 3.3), so each added block has a row of its own and its default lane binds.
  const anchor = await addItem(page, 'add-h2');
  // At its text's start: the section bar (R57) sits at the section's top right, over the heading's middle.
  await page.locator(`[data-testid=page] .lp-box[data-block="${anchor}"]`).dblclick({ position: { x: 24, y: 12 } });
  await page.getByTestId('inline-editor').fill('Each kind comes and goes below');
  await page.keyboard.press('Escape');
  await settled(page);
  await panelTab(page, 'add');
  const items = await page.locator('[data-testid^=add-]:not([data-testid=add-tab])').evaluateAll((els) => els.map((el) => el.dataset.testid));
  const out = [];
  for (const item of items) {
    await setWidth(page, 1440);
    const base = signature(await layoutOf(page));
    const id = await addItem(page, item);
    const lanes = [];
    for (const w of [1440, 820, 390]) {
      await setWidth(page, w);
      const boxes = await layoutOf(page);
      const own = boxes.find((b) => b.id === id);
      expect(own !== undefined, `${item}: not drawn at ${w}`);
      const sharing = boxes.filter((b) => b.pos.split(',')[1] === own.pos.split(',')[1]);
      expect(sharing.length === 1, `${item} at ${w} px shares its row with ${sharing.map((b) => b.id).join(', ')}`);
      if (w >= 560) expect(own.lane === LANE[own.kind], `${item} (${own.kind}) at ${w} px is in the ${own.lane} lane, not ${LANE[own.kind]}`);
      lanes.push(own.lane);
    }
    await setWidth(page, 1440);
    await deleteBlock(page, id);
    expect(signature(await layoutOf(page)) === base, `${item}: insert then delete changed the layout`);
    out.push(`${item.replace('add-', '')} ${lanes.slice(0, 2).join('/')}`);
  }
  return `${items.length} kinds: ${out.join(', ')}`;
}

async function stepSpans(page) {
  const out = [];
  for (const [kind, count, span] of SPANS) {
    await page.getByRole('button', { name: 'New page' }).click();
    await settled(page);
    const ids = [];
    for (let i = 0; i < count; i++) ids.push(await addItem(page, `add-${kind}`));
    await setWidth(page, 1440);
    const wide = (await layoutOf(page)).filter((b) => ids.includes(b.id));
    const tops = new Set(wide.map((b) => b.pos.split(',')[1]));
    expect(tops.size === 1, `${count} ${kind}s at 1440 px take ${tops.size} rows`);
    expect(wide.every((b) => b.span === span), `${kind} spans at 1440 px: ${wide.map((b) => b.span).join(', ')}`);
    await shoot(page, `${kind}-row-1440.png`);
    await setWidth(page, 390);
    const narrow = (await layoutOf(page)).filter((b) => ids.includes(b.id));
    expect(new Set(narrow.map((b) => b.pos.split(',')[1])).size === count, `${kind}s do not stack at 390 px`);
    out.push(`${count} ${kind}s in ${span}/12 each at 1440, stacked at 390`);
  }
  return out.join('; ');
}

async function stepEveryKind(page) {
  await page.getByRole('button', { name: 'New page' }).click();
  await settled(page);
  await setWidth(page, 1440);
  await panelTab(page, 'add');
  const items = await page.locator('[data-testid^=add-]:not([data-testid=add-tab])').evaluateAll((els) => els.map((el) => el.dataset.testid));
  // The canvas draws only the boxes near the view, so this page is checked by the verifier, not by drawn boxes.
  for (const item of items) {
    await panelTab(page, 'add');
    await page.getByTestId(item).click();
    await settled(page);
    await page.keyboard.press('Escape');
  }
  await settled(page);
  const status = await page.getByTestId('status').innerText();
  const [, laid, all] = /(\d+) of (\d+) blocks laid out/.exec(status) ?? [];
  // The new text, title, heading and small heading are empty, and empty text is left out until typed in.
  expect(Number(laid) === Number(all) - 4 && Number(all) >= items.length, status);
  const result = await verifyNow(page, 120_000);
  expect(/^Verified: 0 violations/.test(result), result);
  await page.keyboard.press('Escape');
  await page.getByTestId('zoom-out').click();
  await page.getByTestId('zoom-out').click();
  await settled(page);
  await shoot(page, 'every-kind-1440.png');
  return `${items.length} blocks; ${result.split('\n')[0]}`;
}

async function main() {
  const editor = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  const errors = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
    page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('dialog', (d) => d.accept());
    await page.goto(`${editor.url}/?w=1440`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    await step('each kind lands in its default lane at 1440 and 820, stacks at 390; insert then delete is identical', () => stepEachKind(page));
    await step('cards, prices, big numbers and heroes sit side by side in their default spans', () => stepSpans(page));
    await step('a page of every kind verifies at 1440', () => stepEveryKind(page));
    await step('no page or console error', async () => {
      expect(errors.length === 0, errors.join('\n'));
      return 'none';
    });
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
