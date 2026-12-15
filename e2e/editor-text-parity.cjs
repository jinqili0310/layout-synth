/**
 * Browser-versus-model text parity for the layout editor (docs/layout/SPEC.md sections 2.7, 4.3 and 4.4). The
 * solver sizes every text and heading box from the bundled fonts' metrics (the page's display font for headings,
 * its body font for text), and the editor draws the text as the model's lines. This script draws random pages in
 * a real browser in each Look's bundled fonts and, for every text and heading box at widths in all three tiers,
 * checks independently of the editor's code, in the font the browser drew the box in:
 *   - the drawn lines are exactly the greedy lines of SPEC 4.3, recomputed here from font-metrics.json,
 *   - the browser's width of every line fits the box (the model keeps each line within W - 1),
 *   - the text is exactly lines x line height tall and not taller than the box.
 * It reports how far the browser's line widths differ from the model's and the smallest space left in a box.
 *
 *   node e2e/editor-text-parity.cjs                    (Chromium)
 *   BROWSERS=chromium,webkit,firefox node e2e/editor-text-parity.cjs
 *   LOOKS=classic,letter LOOK_PAGES=200 node e2e/editor-text-parity.cjs
 * Classic (Inter) measures every page in PARITY_PAGES; every other Look measures the pages in LOOK_PAGES.
 *
 * Starts the editor (see e2e/editor-server.cjs) unless one is running.
 */
const playwright = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { startEditor, expect, settled, saysLaidOut, pageSeq, tools, panelTab } = require('./editor-server.cjs');

const METRICS = JSON.parse(readFileSync(join(__dirname, '..', 'docs', 'layout', 'data', 'font-metrics.json'), 'utf8'));
const U = METRICS.unitsPerEm;
/** The font table for a CSS family drawn as "<Family> Layout" (SPEC 4.4). */
const BY_FAMILY = new Map(METRICS.fonts.map((f) => [`${f.family} Layout`, f]));

function advance(font, text) {
  let sum = 0;
  for (const ch of text) sum += font.advances[String(ch.codePointAt(0))];
  return sum;
}

/** SPEC 4.3: greedy first fit at size s in a box W px wide, the measure being W - 1. */
function modelLines(font, text, size, width) {
  const words = text.split(' ');
  const lines = [];
  let line = words[0];
  for (const word of words.slice(1)) {
    const extended = `${line} ${word}`;
    if (advance(font, extended) * size <= (width - 1) * U) line = extended;
    else { lines.push(line); line = word; }
  }
  lines.push(line);
  return lines;
}

const WIDTHS = [320, 375, 414, 559, 560, 768, 918, 1023, 1024, 1280, 1440, 1920, 2560];
/** Random page sizes in the order they are generated; the editor seeds them 1, 2, 3, ... */
const PAGES = (process.env.PARITY_PAGES ?? '200,200,200,200,1000').split(',').map(Number);
const BROWSERS = (process.env.BROWSERS ?? 'chromium').split(',');
const LOOKS = (process.env.LOOKS ?? 'classic,harbour,orchard,nightshade,signal,blueprint,letter').split(',');
const LOOK_PAGES = (process.env.LOOK_PAGES ?? '200').split(',').map(Number);

/** Runs in the page: every drawn text and heading box, its lines and the browser's width of each line. */
function measureBoxes() {
  const scale = Number(document.querySelector('[data-testid=page]')?.getAttribute('data-scale') ?? '1');
  const range = document.createRange();
  const out = [];
  for (const box of document.querySelectorAll('.lp-box[data-kind="text"], .lp-box[data-kind="heading"]')) {
    const text = box.firstElementChild;
    if (!text) continue;
    const left = box.getBoundingClientRect().left;
    const lines = [...text.children].map((line) => {
      range.selectNodeContents(line);
      const rect = range.getBoundingClientRect();
      return { text: line.textContent, width: rect.width / scale, right: (rect.right - left) / scale };
    });
    out.push({
      id: box.getAttribute('data-block'),
      kind: box.getAttribute('data-kind'),
      family: getComputedStyle(text).fontFamily.split(',')[0].replace(/["']/g, '').trim(),
      fontSize: parseFloat(getComputedStyle(text).fontSize),
      lineHeight: Number(box.getAttribute('data-line-height')),
      height: text.offsetHeight,
      boxHeight: box.offsetHeight,
      boxWidth: box.offsetWidth,
      lines,
    });
  }
  return out;
}

/** Every family the page draws text in has loaded (not a fallback face). */
async function fontsReady(page) {
  return page.evaluate(async () => {
    const used = new Set([...document.querySelectorAll('.lp-box[data-kind="text"] > *, .lp-box[data-kind="heading"] > *')]
      .map((el) => getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim()));
    await Promise.all([...used].map((f) => document.fonts.load(`16px '${f}'`)));
    await document.fonts.ready;
    return [...used].every((f) => [...document.fonts].some((face) => face.family.replace(/["']/g, '') === f && face.status === 'loaded'));
  });
}

async function useLook(page, id) {
  const button = page.getByTestId('tools');
  if ((await button.getAttribute('aria-expanded')) === 'true') await button.click();
  await panelTab(page, 'style');
  await page.getByTestId(`look-${id}`).click();
  await page.locator(`[data-testid=page][data-theme="${id}"]`).waitFor();
  await settled(page);
}

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await page.waitForFunction((width) => document.querySelector('[data-testid=page]')?.getAttribute('data-width') === String(width), w);
  await settled(page);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/** Measures every text and heading box at every width, in the font the browser drew it in. */
async function measurePage(page, name, look, seed, totals, problems) {
  for (const w of WIDTHS) {
    await setWidth(page, w);
    expect(await fontsReady(page), `${name} ${look}: a bundled font did not load`);
    for (const m of await page.evaluate(measureBoxes)) {
      totals.boxes++;
      const where = { browser: name, look, seed, w, id: m.id, kind: m.kind, family: m.family, fontSize: m.fontSize, boxWidth: m.boxWidth, boxHeight: m.boxHeight };
      const drawn = m.lines.map((l) => l.text);
      const font = BY_FAMILY.get(m.family);
      if (!font) { totals.breaks++; problems.push({ issue: `drawn in "${m.family}", not a bundled layout font`, ...where, text: drawn[0] }); continue; }
      totals.fonts.add(`${look}:${m.kind}:${font.id}`);
      const expected = modelLines(font, drawn.join(' '), m.fontSize, m.boxWidth);
      if (JSON.stringify(drawn) !== JSON.stringify(expected)) { totals.breaks++; problems.push({ issue: `lines differ from SPEC 4.3 (${drawn.length} drawn, ${expected.length} expected)`, ...where, text: drawn[0] }); }
      if (m.height !== m.lines.length * m.lineHeight || m.height > m.boxHeight) { totals.height++; problems.push({ issue: `text ${m.height}px tall for ${m.lines.length} lines`, ...where, text: drawn[0] }); }
      for (const line of m.lines) {
        totals.lines++;
        const model = (advance(font, line.text) * m.fontSize) / U;
        totals.over = Math.max(totals.over, line.width - model);
        totals.byFont[font.id] = Math.max(totals.byFont[font.id] ?? -Infinity, (line.width - model) / m.fontSize);
        if (line.width - model > 0.1) problems.push({ issue: `line ${(line.width - model).toFixed(3)}px wider than the model`, ...where, text: line.text, soft: true });
        totals.under = Math.min(totals.under, line.width - model);
        totals.minSlack = Math.min(totals.minSlack, m.boxWidth - line.right);
        if (line.right > m.boxWidth) { totals.wide++; problems.push({ issue: `line ${line.right.toFixed(2)}px wide (model ${model.toFixed(2)})`, ...where, text: line.text }); }
      }
    }
  }
}

async function runBrowser(name, url) {
  const browser = await playwright[name].launch();
  const totals = { boxes: 0, lines: 0, breaks: 0, wide: 0, height: 0, minSlack: Infinity, over: -Infinity, under: Infinity, fonts: new Set(), byFont: {} };
  const problems = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await page.goto(`${url}/?sample=engine&all=1&w=1280`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    let seed = 0;
    for (const look of LOOKS) {
      for (const size of look === 'classic' ? PAGES : LOOK_PAGES) {
        seed++;
        await tools(page);
        await page.getByLabel('Random page size').selectOption(String(size));
        const before = await pageSeq(page);
        await page.getByTestId('random-page').click();
        // A new page number: the page before may have as many blocks, and its layout must not be measured.
        await settled(page, 60_000, before);
        await useLook(page, look);
        const status = await page.getByTestId('status').innerText();
        expect(saysLaidOut(status, size), `${name} ${look}: page ${seed}: ${status}`);
        await measurePage(page, name, look, seed, totals, problems);
        console.log(`  ${name} ${look}: page ${seed} (${size} blocks) measured at ${WIDTHS.length} widths`);
      }
    }
  } finally {
    await browser.close();
  }
  return { totals, problems };
}

async function main() {
  console.log('Layout editor text parity');
  const editor = await startEditor();
  let failed = false;
  try {
    for (const name of BROWSERS) {
      const { totals, problems } = await runBrowser(name, editor.url);
      const px = (v) => (Number.isFinite(v) ? v.toFixed(3) : 'n/a');
      console.log(`  ${name}: ${totals.boxes} text boxes, ${totals.lines} lines; lines differing from SPEC 4.3: ${totals.breaks}; lines past the right edge: ${totals.wide}; wrong text height: ${totals.height}`);
      console.log(`  ${name}: Look, kind and font measured: ${[...totals.fonts].sort().join(' ')}`);
      console.log(`  ${name}: largest browser-minus-model width per font, in em: ${Object.entries(totals.byFont).map(([f, v]) => `${f} ${v.toFixed(4)}`).join(', ')}`);
      console.log(`  ${name}: browser line width minus model width from ${px(totals.under)} to ${px(totals.over)} px; smallest space left at the right of a box ${px(totals.minSlack)} px`);
      for (const p of problems.slice(0, 12)) console.log(`    ${p.issue}: ${p.look} seed ${p.seed} ${p.family} w ${p.w} ${p.kind} ${p.fontSize}px box ${p.boxWidth}x${p.boxHeight} "${(p.text ?? '').slice(0, 60)}"`);
      if (totals.boxes === 0 || totals.breaks > 0 || totals.wide > 0 || totals.height > 0) failed = true;
    }
  } finally {
    await editor.stop();
  }
  console.log(failed ? 'Text parity FAILED: browser text does not fit the model boxes.' : 'Text parity passed: browser text fits every model box.');
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
