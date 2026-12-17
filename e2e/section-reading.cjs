/**
 * Shared by the section-bar e2e scripts (R23, R25): reads which section the canvas is on from the drawn boxes, the
 * section bar and the outline's "you are here" row, and scrolls the canvas.
 */
const { expect, settled } = require('./editor-server.cjs');

/** The bar's hysteresis (readingSection.ts) plus rounding: stops this close to a boundary are not judged. */
const NEAR = 28;

/** The canvas, the page's own sections (outline order) and each one's drawn extent on screen, and the bar. */
const readState = (page) => page.evaluate(() => {
  const canvas = document.querySelector('[data-testid=canvas]');
  const order = [];
  const names = {};
  const owner = {};
  for (const group of document.querySelectorAll('[data-testid=outline-section]')) {
    if (group.dataset.shared === 'true') continue;
    const key = group.dataset.section;
    order.push(key);
    names[key] = group.querySelector('.outline-section .ellipsis')?.textContent ?? '';
    for (const item of group.querySelectorAll('[data-testid=outline-item]')) owner[item.dataset.blockId] = key;
  }
  const ext = {};
  for (const el of document.querySelectorAll('[data-testid=page] .lp-box')) {
    const key = owner[el.dataset.block];
    if (!key) continue;
    const r = el.getBoundingClientRect();
    const e = ext[key] ?? (ext[key] = { top: Infinity, bottom: -Infinity });
    e.top = Math.min(e.top, r.top);
    e.bottom = Math.max(e.bottom, r.bottom);
  }
  const top = canvas.getBoundingClientRect().top;
  const h = canvas.clientHeight;
  // readingSection.ts readingLine: a third down, sliding to the view's top or bottom edge near either end.
  const rest = Math.max(0, canvas.scrollHeight - canvas.scrollTop - h);
  const slide = Math.min(canvas.scrollTop, h / 3) + Math.max(0, h - h / 3 - rest);
  return {
    line: top + slide, viewTop: top, viewBottom: top + canvas.clientHeight,
    scrollTop: canvas.scrollTop, max: canvas.scrollHeight - canvas.clientHeight,
    order: order.filter((k) => ext[k]), names, ext,
    bar: document.querySelector('[data-testid=section-bar-name]')?.textContent ?? '',
    // Every outline row marked "you are here" (R25), the site's shared top and footer included.
    marked: [...document.querySelectorAll('[data-testid=outline-section-row][data-current]')].map((el) => el.closest('[data-testid=outline-section]')?.dataset.section),
  };
});

/** The section the bar should name, or undefined when the line is too near a boundary to judge. */
function expected(s) {
  const { order, ext, line } = s;
  if (s.scrollTop <= 2) return order[0];
  if (s.scrollTop >= s.max - 2) return order[order.length - 1];
  for (let i = 0; i < order.length - 1; i++) {
    const boundary = (ext[order[i]].bottom + ext[order[i + 1]].top) / 2;
    if (Math.abs(line - boundary) <= NEAR) return undefined;
    if (line < boundary) return order[i];
  }
  return order[order.length - 1];
}

/** The scrollTop that puts the reading line on screen position `y` of state `s` (the line moves monotonically). */
function scrollFor(s, y) {
  const h = s.viewBottom - s.viewTop;
  const lineAt = (t) => t + Math.min(t, h / 3) + Math.max(0, h - h / 3 - (s.max - t));
  const target = s.scrollTop + y - s.viewTop;
  let lo = 0;
  let hi = s.max;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (lineAt(mid) < target) lo = mid;
    else hi = mid;
  }
  return Math.round(hi);
}

async function scrollTo(page, top) {
  await page.getByTestId('canvas').evaluate((el, t) => { el.scrollTop = t; }, top);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30)))));
}

const barIs = (s, key) => s.bar === `Section · ${s.names[key]}`;
/** Whether the outline marks exactly one row, the section `key` (R25). */
const markIs = (s, key) => s.marked.length === 1 && s.marked[0] === key;

/** Fails unless both the bar and the outline's "you are here" row name section `key`, the one current section. */
function expectHere(s, key, where) {
  expect(barIs(s, key), `${where}: bar "${s.bar}", expected "${s.names[key]}"`);
  expect(markIs(s, key), `${where}: outline marks [${s.marked.map((k) => s.names[k] ?? k).join(', ')}], expected "${s.names[key]}"`);
}

async function judge(page, where) {
  const s = await readState(page);
  const want = expected(s);
  if (want === undefined) return 'skip';
  expectHere(s, want, `${where} (reading line in "${s.names[want]}")`);
  return want;
}

/** Stops at the middle of every section, then a sweep from top to bottom in steps of a sixth of the view. */
async function sweep(page, label) {
  await scrollTo(page, 0);
  const first = await readState(page);
  const seen = new Set();
  for (const key of first.order) {
    const s = await readState(page);
    const middle = (s.ext[key].top + s.ext[key].bottom) / 2;
    await scrollTo(page, scrollFor(s, middle));
    const got = await judge(page, `${label} stop at "${s.names[key]}"`);
    if (got !== 'skip') seen.add(got);
  }
  let judged = 0;
  let skipped = 0;
  const { max } = await readState(page);
  const step = Math.max(40, Math.round((first.viewBottom - first.viewTop) / 6));
  for (let top = 0; ; top = Math.min(max, top + step)) {
    await scrollTo(page, top);
    const got = await judge(page, `${label} sweep at ${top}`);
    if (got === 'skip') skipped++;
    else {
      judged++;
      seen.add(got);
    }
    if (top >= max) break;
  }
  expect(seen.size === first.order.length, `${label}: the bar named ${seen.size} of ${first.order.length} sections`);
  return `${label}: ${first.order.length} sections, ${judged} sweep stops judged, ${skipped} near a boundary`;
}

async function setWidth(page, w) {
  await page.getByTestId('width-input').fill(String(w));
  await page.getByTestId('width-input').press('Enter');
  await settled(page);
}

/** Scrolls so the reading line is in the middle of section `key`. */
async function lineInto(page, key) {
  const s = await readState(page);
  await scrollTo(page, scrollFor(s, (s.ext[key].top + s.ext[key].bottom) / 2));
  return readState(page);
}

module.exports = { NEAR, readState, expected, scrollTo, scrollFor, barIs, markIs, expectHere, judge, sweep, setWidth, lineInto };
