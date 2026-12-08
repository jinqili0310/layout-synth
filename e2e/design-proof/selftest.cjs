/**
 * Negative proof for two design-proof rules: the measured page margins and each row's own expected edges. On the
 * real website page (golden ratio, 1315 px) the unperturbed rules must hold; each perturbation of the measured boxes
 * must turn its rule red. For the edge perturbations it also shows that the previous rule (any column edge or any
 * ratio guide of any lane) would have accepted them, so these cases are exactly the ones it missed.
 */
const { openTab, expect } = require('../editor-server.cjs');
const { designAt } = require('./model.cjs');
const { setWidth, openPage, useHeuristic, setPanels, inject } = require('./browser.cjs');

const WIDTH = 1315;

/** Runs in the tab: the cases, each { name, want, got, ok, poolPasses }. */
function cases(d) {
  const { rowEdges, margins } = window.__dp.helpers;
  const m = window.__dp.measure(d);
  const rows = m.rows.map((r) => r.boxes.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })));
  const boxes = rows.flat();
  const lefts = [...d.grid.L, ...d.grid.guides.map((g) => g.left)];
  const rights = [...d.grid.R, ...d.grid.guides.map((g) => g.right)];
  const pool = (row) => row.every((b) => lefts.includes(b.x) && rights.includes(b.x + b.w));
  const out = [];
  const add = (name, check, want, row) => out.push({ name, want, got: check.text, ok: check.ok === want, poolPasses: row ? pool(row) : undefined });
  add('measured margins hold', margins(boxes, d), true);
  rows.forEach((r, i) => add(`row ${i} (${r.map((b) => b.id).join(', ')}) edges hold`, rowEdges(r, d), true));
  for (const dx of [1, 3, -2]) add(`content shifted ${dx} px`, margins(boxes.map((b) => ({ ...b, x: b.x + dx })), d), false);
  const far = Math.max(...boxes.map((b) => b.x + b.w));
  add('right margin 2 px narrower', margins(boxes.map((b) => (b.x + b.w === far ? { ...b, w: b.w + 2 } : b)), d), false);

  const split = rows.find((r) => r.length === 2 && / guide /.test(rowEdges(r, d).text));
  const [a, b] = split;
  const lane = Object.entries(d.grid.lanes).find(([, l]) => l.left === a.x && l.right === b.x + b.w)[0];
  const own = d.grid.guides.find((g) => g.lane === lane && g.right === a.x + a.w);
  const otherK = d.grid.guides.find((g) => g.lane === lane && g.k !== own.k && g.right !== own.right);
  const mixed = [{ ...a, w: otherK.right - a.x }, b];
  add(`${a.id}:${b.id} first box ends on the ${lane} k=${otherK.k} guide, second starts on k=${own.k}`, rowEdges(mixed, d), false, mixed);
  const otherLane = d.grid.guides.find((g) => g.lane !== lane && g.k === own.k && g.right > a.x && g.left < b.x + b.w);
  const moved = [{ ...a, w: otherLane.right - a.x }, { ...b, x: otherLane.left, w: b.x + b.w - otherLane.left }];
  add(`${a.id}:${b.id} split on the ${otherLane.lane} lane's k=${own.k} guide`, rowEdges(moved, d), false, moved);

  const single = rows.find((r) => r.length === 1 && d.grid.L.includes(r[0].x));
  const guide = d.grid.guides.find((g) => g.right > single[0].x && !d.grid.R.includes(g.right));
  const short = [{ ...single[0], w: guide.right - single[0].x }];
  add(`column row ${single[0].id} ends on the ${guide.lane} k=${guide.k} guide ${guide.right}`, rowEdges(short, d), false, short);
  return out;
}

/** Opens the website page, runs the cases and fails if any rule does not hold or does not turn red. */
async function selfTest(browser, url) {
  const { context, page, errors } = await openTab(browser, `${url}/?all=1`, { width: 2000, height: 1000 });
  try {
    await openPage(page, 'website-page', 12);
    await useHeuristic(page, 'golden', 12);
    await setPanels(page, false);
    await setWidth(page, WIDTH);
    await inject(page);
    await page.evaluate(() => document.fonts.ready);
    const out = await page.evaluate(cases, designAt('golden', WIDTH));
    const bad = out.filter((c) => !c.ok || c.poolPasses === false);
    expect(bad.length === 0, bad.map((c) => `${c.name}: want ${c.want ? 'hold' : 'red'}, got ${c.got}${c.poolPasses === false ? ' (old rule also failed it)' : ''}`).join('\n'));
    expect(errors.length === 0, errors.join('\n'));
    return out;
  } finally {
    await context.close();
  }
}

module.exports = { selfTest };
