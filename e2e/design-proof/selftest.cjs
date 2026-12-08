/**
 * Negative proof for two design-proof rules: the measured page margins and each row's own expected edges. On the
 * real website page (golden ratio, 1315 px) the unperturbed rules must hold, also on subsets with no full-lane row;
 * each perturbation of the measured boxes must turn its rule red, and a box shifted in the DOM must be drawn red.
 * For the edge perturbations it also shows that the previous rule (any column edge or any ratio guide of any lane)
 * would have accepted them, so these cases are exactly the ones it missed.
 */
const { openTab, expect } = require('../editor-server.cjs');
const { designAt } = require('./model.cjs');
const { setWidth, openPage, useHeuristic, setPanels, inject } = require('./browser.cjs');

const WIDTH = 1315;

/** Runs in the tab: the cases, each { name, want, got, ok, poolPasses }. */
/** Runs in the tab: the margin cases, including pages with no full-lane row (SPEC 3.3: beside a lane is margin). */
function marginCases(d, rows, add) {
  const { margins, laneOf } = window.__dp.helpers;
  const shift = (list, dx) => list.map((r) => r.map((b) => ({ ...b, x: b.x + dx })));
  const widen = (list, dw) => {
    const far = Math.max(...list.flat().map((b) => b.x + b.w));
    return list.map((r) => r.map((b) => (b.x + b.w === far ? { ...b, w: b.w + dw } : b)));
  };
  add('measured margins hold', margins(rows, d), true);
  for (const dx of [1, 3, -2]) add(`content shifted ${dx} px`, margins(shift(rows, dx), d), false);
  add('right margin 1 px narrower', margins(widen(rows, 1), d), false);
  add('right margin 1 px wider', margins(widen(rows, -1), d), false);
  const lane = (r) => (laneOf({ boxes: r }, d) || { name: '' }).name;
  const subsets = [['no full-lane row', rows.filter((r) => lane(r) && !lane(r).includes('full'))], ['text-lane rows only', rows.filter((r) => lane(r).includes('text'))]];
  for (const [name, list] of subsets) {
    if (!list.length) throw new Error(`self-test page has no rows for "${name}"`);
    add(`${name} (${list.length} rows): margins hold`, margins(list, d), true);
    add(`${name}: shifted 1 px`, margins(shift(list, 1), d), false);
    add(`${name}: right margin 1 px narrower`, margins(widen(list, 1), d), false);
  }
}

/** Runs in the tab: the margin and row-edge cases, each { name, want, got, ok, poolPasses }. */
function cases(d) {
  const { rowEdges } = window.__dp.helpers;
  const m = window.__dp.measure(d);
  const rows = m.rows.map((r) => r.boxes.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })));
  const lefts = [...d.grid.L, ...d.grid.guides.map((g) => g.left)];
  const rights = [...d.grid.R, ...d.grid.guides.map((g) => g.right)];
  const pool = (row) => row.every((b) => lefts.includes(b.x) && rights.includes(b.x + b.w));
  const out = [];
  const add = (name, check, want, row) => out.push({ name, want, got: check.text, ok: check.ok === want, poolPasses: row ? pool(row) : undefined });
  rows.forEach((r, i) => add(`row ${i} (${r.map((b) => b.id).join(', ')}) edges hold`, rowEdges(r, d), true));
  marginCases(d, rows, add);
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

/** Runs in the tab: shifts one drawn box 3 px; its outline must turn red through its row's edges alone. */
function drawCase(d) {
  const dp = window.__dp;
  const info = { heuristic: 'self-test', verifier: 'not run', presets: 'equal' };
  const m0 = dp.measure(d);
  const id = m0.rows.find((r) => r.boxes.length === 1).boxes[0].id;
  const outline = () => document.querySelector(`#dp-overlay [data-dp-box="${id}"]`);
  dp.draw(m0, d, info);
  const before = outline().dataset.dpFail;
  const node = document.querySelector(`.lp-box[data-block="${id}"]`);
  node.style.transform = 'translateX(3px)';
  try {
    const m = dp.measure(d);
    dp.draw(m, d, info);
    const box = m.boxes.find((b) => b.id === id);
    return { id, before, after: outline().dataset.dpFail, border: getComputedStyle(outline()).borderTopColor, ownChecksPass: box.checks.every((c) => c.ok), edges: box.edges.text };
  } finally {
    node.style.transform = '';
    document.getElementById('dp-overlay')?.remove();
  }
}

/** The draw case as a pass/fail entry like the others. */
function drawEntry(r) {
  const ok = r.before === 'false' && r.after === 'true' && r.border === 'rgb(220, 38, 38)' && r.ownChecksPass;
  const got = `outline before ${r.before === 'true' ? 'red' : 'green'}, after ${r.after === 'true' ? 'red' : 'green'} (${r.border}); own checks ${r.ownChecksPass ? 'pass' : 'fail'}; ${r.edges}`;
  return { name: `box ${r.id} shifted 3 px in the DOM is drawn red`, want: false, got, ok };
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
    await page.addScriptTag({ content: `(() => { ${marginCases}\n${cases}\n${drawCase}\nwindow.__dpSelf = { cases, drawCase }; })();` });
    const design = designAt('golden', WIDTH);
    const out = await page.evaluate((d) => window.__dpSelf.cases(d), design);
    out.push(drawEntry(await page.evaluate((d) => window.__dpSelf.drawCase(d), design)));
    const bad = out.filter((c) => !c.ok || c.poolPasses === false);
    expect(bad.length === 0, bad.map((c) => `${c.name}: want ${c.want ? 'hold' : 'red'}, got ${c.got}${c.poolPasses === false ? ' (old rule also failed it)' : ''}`).join('\n'));
    expect(errors.length === 0, errors.join('\n'));
    return out;
  } finally {
    await context.close();
  }
}

module.exports = { selfTest };
