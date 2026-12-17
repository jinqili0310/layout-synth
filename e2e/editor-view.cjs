/**
 * Layout editor: the view controls, end to end in a real browser. Starts the editor (see e2e/editor-server.cjs)
 * unless one is running.
 *
 *   node e2e/editor-view.cjs
 *
 * What it checks:
 *   1. Every heuristic in the picker lays the sample page out completely, each differently, and the in-app
 *      verifier finds no violation under any of them. A verifier result is cleared when the page changes, and
 *      verifying leaves the editor idle.
 *   2. Every device preset sets its width and draws the fold at its height; choosing a width outside the device
 *      drops the preset.
 *   3. A width typed outside 320 to 2560 px is clamped to the limit. A width typed key by key (with Backspace)
 *      is set only on Enter or on leaving the field; Escape gives the field the current width back.
 *   4. Fit window follows the panel's width as the window is resized, draws the page unscaled, and gives the
 *      chosen width back when switched off.
 *   5. A 200-block and a 1,000-block random page are laid out and verified clean; a 1,001st block is refused
 *      with a message shown above the page.
 * Screenshots of the key steps go to docs/layout/e2e-screenshots/05/.
 */
const { chromium } = require('playwright');
const { startEditor, stepper, expect, settled, shoot, openTab, laidOut, verifyNow, tools, panelTab } = require('./editor-server.cjs');

const SAMPLE_BLOCKS = 13;

const pageWidth = async (page) => Number(await page.getByTestId('page').getAttribute('data-width'));

/** What a heuristic changes: the page height and the first box's size. */
async function signature(page) {
  const height = await page.getByTestId('page').evaluate((el) => el.style.height);
  const first = await page.locator('.lp-box').first().evaluate((el) => `${el.style.width}x${el.style.height}`);
  return `${height} ${first}`;
}

async function everyHeuristic(page) {
  await panelTab(page, 'style');
  const keys = await page.locator('[data-testid^="proportion-"]').evaluateAll((els) => els.map((el) => el.dataset.testid.slice('proportion-'.length)));
  const seen = new Map();
  for (const key of keys) {
    await page.getByTestId(`proportion-${key}`).click();
    await laidOut(page, SAMPLE_BLOCKS);
    await tools(page);
    const stale = await page.getByTestId('verify-result').innerText();
    expect(stale === '', `${key}: the result for the previous heuristic is still shown: ${stale}`);
    const result = await verifyNow(page);
    expect(/^Verified: 0 violations/.test(result), `${key}: ${result}`);
    await page.keyboard.press('Escape');
    await laidOut(page, SAMPLE_BLOCKS);
    seen.set(key, await signature(page));
    if (key === 'golden' || key === 'perfect-fifth') await shoot(page, `heuristic-${key}.png`, page.getByTestId('canvas'));
  }
  expect(new Set(seen.values()).size === keys.length, `two heuristics gave the same layout: ${JSON.stringify([...seen])}`);
  await page.getByTestId('proportion-golden').click();
  await laidOut(page, SAMPLE_BLOCKS);
  return `${keys.length} heuristics (${keys.join(', ')}), each verified clean`;
}

async function everyDevice(page) {
  await tools(page);
  const options = await page.getByTestId('device').locator('option').evaluateAll((els) => els.filter((el) => el.value).map((el) => ({ id: el.value, text: el.textContent })));
  for (const { id, text } of options) {
    const [, w, h] = /(\d+)×(\d+)$/.exec(text) ?? [];
    await page.getByTestId('device').selectOption(id);
    await laidOut(page, SAMPLE_BLOCKS);
    expect((await pageWidth(page)) === Number(w), `${id}: drawn at ${await pageWidth(page)} px, not ${w}`);
    const fold = await page.locator('.lp-fold').innerText();
    expect(fold === `fold at ${h}px`, `${id}: ${fold}`);
    if (id === 'phone-portrait-19-5-9' || id === 'tablet-landscape-4-3') await shoot(page, `device-${id}.png`);
  }
  await page.getByTestId('device').selectOption('phone-portrait-16-9');
  await page.getByTestId('width-input').fill('1024');
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
  await tools(page);
  expect((await page.getByTestId('device').inputValue()) === '', 'the phone preset was kept at 1024 px');
  await page.keyboard.press('Escape');
  expect((await page.locator('.lp-fold').count()) === 0, 'the fold is still drawn');
  return `${options.length} presets`;
}

async function clampedWidths(page) {
  const typed = [];
  for (const [value, expected] of [['100', 320], ['9999', 2560], ['1024', 1024]]) {
    await page.getByTestId('width-input').fill(value);
    await page.getByTestId('width-input').press('Enter');
    await settled(page);
    const shown = Number(await page.getByTestId('width-input').inputValue());
    expect(shown === expected && (await pageWidth(page)) === expected, `${value} gave ${shown} (page ${await pageWidth(page)})`);
    typed.push(`${value} → ${shown}`);
  }
  return typed.join(', ');
}

/** Types into the width field key by key; the page keeps `width` until the field is committed. */
async function typeWidth(page, keys, field, width) {
  for (const key of keys) {
    if (key === 'Backspace') await page.keyboard.press(key);
    else await page.keyboard.type(key);
  }
  const shown = await page.getByTestId('width-input').inputValue();
  expect(shown === field, `typing ${keys.join(' ')} shows ${shown}, not ${field}`);
  expect((await pageWidth(page)) === width, `typing ${keys.join(' ')} set the width to ${await pageWidth(page)} before Enter`);
}

async function typedWidth(page) {
  const input = page.getByTestId('width-input');
  await input.selectText();
  await typeWidth(page, ['1', '2', '8', '0'], '1280', 1024);
  await typeWidth(page, ['Backspace'], '128', 1024);
  await typeWidth(page, ['0'], '1280', 1024);
  await page.keyboard.press('Enter');
  await settled(page);
  expect((await pageWidth(page)) === 1280 && (await input.inputValue()) === '1280', `Enter set ${await pageWidth(page)} px`);
  await input.selectText();
  await typeWidth(page, ['9'], '9', 1280);
  await page.keyboard.press('Escape');
  expect((await input.inputValue()) === '1280' && (await pageWidth(page)) === 1280, `Escape left ${await input.inputValue()}`);
  await input.selectText();
  await typeWidth(page, ['1', '0', '2', '4'], '1024', 1280);
  await page.keyboard.press('Tab');
  await settled(page);
  expect((await pageWidth(page)) === 1024, `leaving the field set ${await pageWidth(page)} px`);
  await input.press('ArrowUp');
  expect((await pageWidth(page)) === 1025, `ArrowUp set ${await pageWidth(page)} px`);
  await input.press('ArrowDown');
  await settled(page);
  expect((await pageWidth(page)) === 1024, `ArrowDown set ${await pageWidth(page)} px`);
  return '1280 typed (with a Backspace) and set on Enter; Escape reverts; 1024 set on leaving the field; arrows step at once';
}

async function fitWindow(page) {
  const panel = () => page.getByTestId('canvas').evaluate((el) => el.clientWidth);
  const gutter = Number(await page.getByTestId('canvas').getAttribute('data-gutter'));
  const expected = async () => Math.min(2560, Math.max(320, Math.floor((await panel()) - 2 * gutter)));
  await page.getByTestId('fit').click();
  await settled(page);
  expect((await page.getByTestId('fit').getAttribute('aria-pressed')) === 'true', 'fit is not shown as on');
  expect((await pageWidth(page)) === (await expected()), `fit: page ${await pageWidth(page)} px, panel ${await panel()} px`);
  expect((await page.getByTestId('page').getAttribute('data-scale')) === '1', 'the fitted page is scaled');
  const before = await pageWidth(page);
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.waitForFunction((w) => Number(document.querySelector('[data-testid=page]')?.getAttribute('data-width')) !== w, before);
  await laidOut(page, SAMPLE_BLOCKS);
  const after = await pageWidth(page);
  expect(after === (await expected()), `after resizing: page ${after} px, panel ${await panel()} px`);
  await shoot(page, 'fit-window-1000.png');
  await page.getByTestId('fit').click();
  await settled(page);
  expect((await pageWidth(page)) === 1024, `fit off: ${await pageWidth(page)} px`);
  await page.setViewportSize({ width: 1280, height: 800 });
  return `${before} px, then ${after} px after the window shrank to 1000 px; back to 1024 px when off`;
}

async function randomPage(page, blocks) {
  const pages = await page.getByTestId('page-item').count();
  await tools(page);
  await page.getByLabel('Random page size').selectOption(String(blocks));
  await page.getByTestId('random-page').click();
  const status = await laidOut(page, blocks, 120_000);
  expect((await page.getByTestId('page-item').count()) === pages + 1, 'the random page was not added');
  const title = await page.getByTestId('page-title').inputValue();
  expect(title.includes(`(${blocks} blocks)`), `title: ${title}`);
  const result = await verifyNow(page, 120_000);
  expect(/^Verified: 0 violations/.test(result), result);
  return `${status.split(' · ').slice(0, 4).join(' · ')}; ${result}`;
}

async function overLimit(page) {
  await page.keyboard.press('Escape');
  await panelTab(page, 'add');
  await page.getByTestId('add-text').click();
  const notice = page.locator('.workspace > .banner[role=alert]');
  const banner = await notice.innerText();
  expect(/at most 1000 blocks/.test(banner), `banner: ${banner}`);
  await laidOut(page, 1000);
  const box = await notice.boundingBox();
  const canvas = await page.getByTestId('canvas').boundingBox();
  expect(box && canvas && box.y + box.height <= canvas.y + 1, 'the message is not above the page');
  await shoot(page, 'random-1000-refused.png');
  return banner;
}

async function main() {
  console.log('Layout editor view controls');
  const editor = await startEditor();
  const browser = await chromium.launch();
  const { results, step } = stepper();
  try {
    const { page, errors } = await openTab(browser, `${editor.url}/?sample=engine&w=1280`);
    await step('the sample page opens, fully laid out', () => laidOut(page, SAMPLE_BLOCKS));
    await step('every heuristic lays the page out differently and verifies clean', () => everyHeuristic(page));
    await step('every device preset sets its width and fold; another width drops it', () => everyDevice(page));
    await step('a width outside 320 to 2560 px is clamped', () => clampedWidths(page));
    await step('a width typed key by key is set on Enter or leaving the field, and Escape reverts it', () => typedWidth(page));
    await step('fit window follows the panel and gives the width back', () => fitWindow(page));
    await step('a 200-block random page is laid out and verified clean', async () => {
      const summary = await randomPage(page, 200);
      await shoot(page, 'random-200-verified.png');
      return summary;
    });
    await step('a 1,000-block random page is laid out and verified clean', () => randomPage(page, 1000));
    await step('a 1,001st block is refused with a message', () => overLimit(page));
    await step('no page or console errors', () => expect(errors.length === 0, errors.join('\n')));
  } finally {
    await browser.close();
    await editor.stop();
  }
  const failed = results.filter((r) => !r.ok);
  console.log(failed.length === 0 ? `All ${results.length} steps passed.` : `${failed.length} of ${results.length} steps failed.`);
  process.exitCode = failed.length === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
