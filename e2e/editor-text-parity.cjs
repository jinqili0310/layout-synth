/**
 * Browser-versus-model text parity for the layout editor (docs/layout/SPEC.md sections 4.3 and 4.4). The solver
 * sizes every text and heading box from the bundled Inter metrics, and the editor draws the text as the model's
 * lines. This script draws random pages in a real browser with the bundled font and, for every text and heading
 * box at widths in all three tiers, checks independently of the editor's code:
 *   - the drawn lines are exactly the greedy lines of SPEC 4.3, recomputed here from font-metrics.json,
 *   - the browser's width of every line fits the box (the model keeps each line within W - 1),
 *   - the text is exactly lines x line height tall and not taller than the box.
 * It reports how far the browser's line widths differ from the model's and the smallest space left in a box.
 *
 *   node e2e/editor-text-parity.cjs                    (Chromium)
 *   BROWSERS=chromium,webkit,firefox node e2e/editor-text-parity.cjs
 *
 * Starts the editor (see e2e/editor-server.cjs) unless one is running.
 */
const playwright = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { startEditor, expect, settled, saysLaidOut, pageSeq, tools } = require('./editor-server.cjs');

const METRICS = JSON.parse(readFileSync(join(__dirname, '..', 'docs', 'layout', 'data', 'font-metrics.json'), 'utf8'));
const U = METRICS.unitsPerEm;

function advance(text) {
  let sum = 0;
  for (const ch of text) sum += METRICS.advances[String(ch.codePointAt(0))];
  return sum;
}

/** SPEC 4.3: greedy first fit at size s in a box W px wide, the measure being W - 1. */
function modelLines(text, size, width) {
  const words = text.split(' ');
  const lines = [];
  let line = words[0];
  for (const word of words.slice(1)) {
    const extended = `${line} ${word}`;
    if (advance(extended) * size <= (width - 1) * U) line = extended;
    else { lines.push(line); line = word; }
  }
  lines.push(line);
  return lines;
}

const WIDTHS = [320, 375, 414, 559, 560, 768, 918, 1023, 1024, 1280, 1440, 1920, 2560];
/** Random page sizes in the order they are generated; the editor seeds them 1, 2, 3, ... */
const PAGES = (process.env.PARITY_PAGES ?? '200,200,200,200,1000').split(',').map(Number);
const BROWSERS = (process.env.BROWSERS ?? 'chromium').split(',');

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

async function fontReady(page) {
  return page.evaluate(async () => {
    await document.fonts.ready;
    const face = [...document.fonts].find((f) => f.family.replace(/"/g, '') === 'Inter Layout');
    return face?.status === 'loaded';
  });
}

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await page.waitForFunction((width) => document.querySelector('[data-testid=page]')?.getAttribute('data-width') === String(width), w);
  await settled(page);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function runBrowser(name, url) {
  const browser = await playwright[name].launch();
  const totals = { boxes: 0, lines: 0, breaks: 0, wide: 0, height: 0, minSlack: Infinity, over: -Infinity, under: Infinity };
  const problems = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await page.goto(`${url}/?sample=engine&all=1&w=1280`, { waitUntil: 'load' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'load' });
    await settled(page);
    expect(await fontReady(page), `${name}: the bundled Inter font did not load`);
    for (const [p, size] of PAGES.entries()) {
      await tools(page);
      await page.getByLabel('Random page size').selectOption(String(size));
      const before = await pageSeq(page);
      await page.getByTestId('random-page').click();
      // A new page number: the page before may have as many blocks, and its layout must not be measured.
      await settled(page, 60_000, before);
      const status = await page.getByTestId('status').innerText();
      expect(saysLaidOut(status, size), `${name}: page ${p + 1}: ${status}`);
      for (const w of WIDTHS) {
        await setWidth(page, w);
        for (const m of await page.evaluate(measureBoxes)) {
          totals.boxes++;
          const where = { browser: name, seed: p + 1, w, id: m.id, kind: m.kind, fontSize: m.fontSize, boxWidth: m.boxWidth, boxHeight: m.boxHeight };
          const drawn = m.lines.map((l) => l.text);
          const expected = modelLines(drawn.join(' '), m.fontSize, m.boxWidth);
          if (JSON.stringify(drawn) !== JSON.stringify(expected)) { totals.breaks++; problems.push({ issue: `lines differ from SPEC 4.3 (${drawn.length} drawn, ${expected.length} expected)`, ...where, text: drawn[0] }); }
          if (m.height !== m.lines.length * m.lineHeight || m.height > m.boxHeight) { totals.height++; problems.push({ issue: `text ${m.height}px tall for ${m.lines.length} lines`, ...where, text: drawn[0] }); }
          for (const line of m.lines) {
            totals.lines++;
            const model = (advance(line.text) * m.fontSize) / U;
            totals.over = Math.max(totals.over, line.width - model);
            totals.under = Math.min(totals.under, line.width - model);
            totals.minSlack = Math.min(totals.minSlack, m.boxWidth - line.right);
            if (line.right > m.boxWidth) { totals.wide++; problems.push({ issue: `line ${line.right.toFixed(2)}px wide (model ${model.toFixed(2)})`, ...where, text: line.text }); }
          }
        }
      }
      console.log(`  ${name}: page ${p + 1} (${size} blocks) measured at ${WIDTHS.length} widths`);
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
      console.log(`  ${name}: browser line width minus model width from ${px(totals.under)} to ${px(totals.over)} px; smallest space left at the right of a box ${px(totals.minSlack)} px`);
      for (const p of problems.slice(0, 12)) console.log(`    ${p.issue}: seed ${p.seed} w ${p.w} ${p.kind} ${p.fontSize}px box ${p.boxWidth}x${p.boxHeight} "${(p.text ?? '').slice(0, 60)}"`);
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
