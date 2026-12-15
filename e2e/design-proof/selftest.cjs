/**
 * Negative proof for two design-proof rules: the measured page margins and each row's own expected edges. On the
 * real website page (golden ratio, 1315 px) the unperturbed rules must hold, also on subsets with no full-lane row;
 * each perturbation of the measured boxes must turn its rule red, and a box shifted in the DOM must be drawn red.
 * For the edge perturbations it also shows that the previous rule (any column edge or any ratio guide of any lane)
 * would have accepted them, so these cases are exactly the ones it missed. The type-scale and relationship cases
 * come from selftest-scales.cjs. The density cases draw the page at roomy spacing and measure it against the roomy
 * design (holds) and the normal and tight designs (a gutter and a row or section gap turn red, among others).
 */
const { openTab, expect } = require('../editor-server.cjs');
const { designAt } = require('./model.cjs');
const { setWidth, openPage, useHeuristic, setPanels, inject } = require('./browser.cjs');
const { TAB, otherDesigns, scaleDrawEntry } = require('./selftest-scales.cjs');

const WIDTH = 1315;

/**
 * Runs in the tab: margins() with its right-hand comparison mutated (|right − want| ≤ tol; Infinity drops it).
 * Only a guard: the verdicts come from the real margins(); tol 0 must agree with it on every case.
 */
function marginMutant(rows, d, tol) {
  const { laneOf } = window.__dp.helpers;
  const boxes = rows.flat();
  const left = Math.min(...boxes.map((b) => b.x));
  const right = d.w - Math.max(...boxes.map((b) => b.x + b.w));
  const used = rows.map((r) => laneOf({ boxes: r }, d)).filter(Boolean);
  if (!used.length) return false;
  const lane = used.reduce((p, q) => (q.right - q.left > p.right - p.left ? q : p));
  return left === lane.left && Math.abs(right - (d.w - lane.right)) <= tol;
}

/** Runs in the tab: adds one margin case with the mutant verdicts beside the real one. */
function addMargin(d, add, name, list, want, kind) {
  const check = window.__dp.helpers.margins(list, d);
  const guard = { exact: marginMutant(list, d, 0), tol1: marginMutant(list, d, 1), noRight: marginMutant(list, d, Infinity) };
  add(name, check, want, undefined, { kind, held: check.ok, guard });
}

/**
 * Runs in the tab: right-only failures. One row keeps filling the widest lane, so the left edge and the lane still
 * match; the last box of another row ends 1 px past the lane's right edge. Narrowing it instead cannot move the
 * right margin (the intact row still reaches the lane edge), so margins hold and that row's edges turn red.
 */
function rightOnlyCases(d, list, label, add) {
  const { laneOf, rowEdges } = window.__dp.helpers;
  const lanes = list.map((r) => laneOf({ boxes: r }, d));
  const widest = lanes.filter(Boolean).reduce((p, q) => (q.right - q.left > p.right - p.left ? q : p));
  const onWidest = (l) => l && l.left === widest.left && l.right === widest.right;
  const keep = lanes.findIndex(onWidest);
  const same = lanes.findIndex((l, i) => i !== keep && onWidest(l));
  const other = same >= 0 ? same : lanes.findIndex((l, i) => i !== keep);
  const last = list[other][list[other].length - 1];
  const withLast = (w) => list.map((r, i) => (i === other ? [...r.slice(0, -1), { ...last, w }] : r));
  const kept = list[keep].map((b) => b.id).join(':');
  const past = widest.right + 1 - last.x;
  addMargin(d, add, `${label}: ${last.id} ends 1 px past the ${widest.name} lane (${last.x + last.w} → ${widest.right + 1}); ${kept} still fills it`, withLast(past), false, 'right-only');
  if (same < 0) return;
  const narrowed = withLast(last.w - 1);
  addMargin(d, add, `${label}: ${last.id} 1 px narrower; ${kept} still fills the ${widest.name} lane, so margins hold`, narrowed, true, 'right-unreachable');
  add(`${label}: ${last.id} 1 px narrower: its row's edges`, rowEdges(narrowed[other], d), false);
}

/** Runs in the tab: the margin cases, including pages with no full-lane row (SPEC 3.3: beside a lane is margin). */
function marginCases(d, rows, add) {
  const { laneOf } = window.__dp.helpers;
  const shift = (list, dx) => list.map((r) => r.map((b) => ({ ...b, x: b.x + dx })));
  const moveFarEdge = (list, dw) => {
    const far = Math.max(...list.flat().map((b) => b.x + b.w));
    return list.map((r) => r.map((b) => (b.x + b.w === far ? { ...b, w: b.w + dw } : b)));
  };
  const margin = (name, list, want, kind) => addMargin(d, add, name, list, want, kind);
  margin('measured margins hold', rows, true, 'hold');
  for (const dx of [1, 3, -2]) margin(`content shifted ${dx} px`, shift(rows, dx), false, 'shift');
  margin('every box on the far edge 1 px wider (its lane no longer matches)', moveFarEdge(rows, 1), false, 'lane-lost');
  margin('every box on the far edge 1 px narrower (its lane no longer matches)', moveFarEdge(rows, -1), false, 'lane-lost');
  rightOnlyCases(d, rows, 'whole page', add);
  const lane = (r) => (laneOf({ boxes: r }, d) || { name: '' }).name;
  const subsets = [['no full-lane row', rows.filter((r) => lane(r) && !lane(r).includes('full'))], ['text-lane rows only', rows.filter((r) => lane(r).includes('text'))]];
  for (const [name, list] of subsets) {
    if (!list.length) throw new Error(`self-test page has no rows for "${name}"`);
    margin(`${name} (${list.length} rows): margins hold`, list, true, 'hold');
    margin(`${name}: shifted 1 px`, shift(list, 1), false, 'shift');
    margin(`${name}: far edge 1 px wider (its lane no longer matches)`, moveFarEdge(list, 1), false, 'lane-lost');
    rightOnlyCases(d, list, name, add);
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
  const add = (name, check, want, row, extra) => out.push({ name, want, got: check.text, ok: check.ok === want, poolPasses: row ? pool(row) : undefined, ...extra });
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

/**
 * The mutation guard over the margin cases: the tol-0 mutant agrees with margins() everywhere, and each right-only
 * case is red under margins() but holds under both a ±1 px right tolerance and no right comparison at all.
 */
function guardProblems(out) {
  const margin = out.filter((c) => c.guard);
  const drift = margin.filter((c) => c.guard.exact !== c.held).map((c) => `${c.name}: the tol-0 mutant disagrees with margins()`);
  const right = margin.filter((c) => c.kind === 'right-only');
  const blind = right.filter((c) => c.held || !c.guard.tol1 || !c.guard.noRight).map((c) => `${c.name}: not a right-only failure (${c.got})`);
  return [...drift, ...blind, ...(right.length ? [] : ['no right-only margin case'])];
}

/** The page at roomy spacing measured against each density's design: only roomy holds, and the others fail on spacing. */
async function densityCases(page) {
  await setPanels(page, true);
  await useHeuristic(page, 'golden', 12, 'roomy');
  await setPanels(page, false);
  const out = [];
  for (const density of ['roomy', 'normal', 'tight']) {
    const m = await page.evaluate((d) => window.__dp.plain(window.__dp.measure(d)), designAt('golden', WIDTH, density));
    const gutter = m.failed.find((t) => /^gutters /.test(t));
    const gap = m.failed.find((t) => /^gap \d+ (rowGap|sectionGap)/.test(t));
    const want = density === 'roomy';
    const ok = want ? m.failed.length === 0 : Boolean(gutter && gap);
    const got = m.failed.length ? `${m.failed.length} red, including "${gutter}" and "${gap}"` : `${m.passed} checks hold`;
    out.push({ name: `roomy page measured against the ${density} design`, want, got, ok });
  }
  await setPanels(page, true);
  await useHeuristic(page, 'golden', 12, 'normal');
  return out;
}

/** Opens the website page, runs the cases and fails if any rule does not hold or does not turn red. */
async function selfTest(browser, url) {
  const { context, page, errors } = await openTab(browser, `${url}/?sample=engine&all=1`, { width: 2000, height: 1000 });
  try {
    await openPage(page, 'website-page', 12);
    await useHeuristic(page, 'golden', 12);
    await setPanels(page, false);
    await setWidth(page, WIDTH);
    await inject(page);
    await page.evaluate(() => document.fonts.ready);
    const fns = [marginMutant, addMargin, rightOnlyCases, marginCases, cases, drawCase, ...TAB].join('\n');
    await page.addScriptTag({ content: `(() => { ${fns}\nwindow.__dpSelf = { cases, drawCase, scaleCases, scaleDrawCase }; })();` });
    const design = designAt('golden', WIDTH);
    const out = await page.evaluate((d) => window.__dpSelf.cases(d), design);
    out.push(drawEntry(await page.evaluate((d) => window.__dpSelf.drawCase(d), design)));
    out.push(...await page.evaluate(([d, o]) => window.__dpSelf.scaleCases(d, o), [design, otherDesigns(WIDTH)]));
    out.push(scaleDrawEntry(await page.evaluate((d) => window.__dpSelf.scaleDrawCase(d), design)));
    out.push(...await densityCases(page));
    const bad = out.filter((c) => !c.ok || c.poolPasses === false);
    expect(bad.length === 0, bad.map((c) => `${c.name}: want ${c.want ? 'hold' : 'red'}, got ${c.got}${c.poolPasses === false ? ' (old rule also failed it)' : ''}`).join('\n'));
    const guard = guardProblems(out);
    expect(guard.length === 0, guard.join('\n'));
    expect(errors.length === 0, errors.join('\n'));
    return out;
  } finally {
    await context.close();
  }
}

module.exports = { selfTest };
