/**
 * Negative proof for the legend's type-scale checks (scales.js) and two relationship rules (relate.js) that could
 * not fail before: a lone box's share of its row, and a box's height against its row. Each function named in TAB
 * runs in the editor tab; `old` records what the replaced rule said, to show the case it got wrong.
 */
const { designAt } = require('./model.cjs');

/** Runs in the tab: the replaced legend rules, every used size on the scale and each step within 0.02 of r per step. */
function oldLadder(boxes, d) {
  const steps = [...new Set(boxes.map((b) => b.font).filter((x) => x !== undefined))].sort((a, b) => a - b);
  const ks = steps.map((s) => d.typeScale.indexOf(s)).filter((k) => k >= 0);
  return ks.length === steps.length && ks.slice(1).every((k, i) => Math.abs((d.typeScale[k] / d.typeScale[ks[i]]) ** (1 / (k - ks[i])) - d.ratio) < 0.02);
}

/** Runs in the tab: the type-ladder cases on the measured boxes, with fonts changed in copies only. */
function typeCases(d, others, add) {
  const { typeLadder } = window.__dp.scaleHelpers;
  const { byId } = window.__dp.helpers.docBlocks();
  const m = window.__dp.measure(d);
  const boxes = m.boxes.map(({ id, kind, font }) => ({ id, kind, font }));
  const both = (list, design) => {
    const checks = typeLadder(list, byId, design);
    return { text: checks.map((c) => c.text).join('; '), ok: checks.every((c) => c.ok) };
  };
  const body = boxes.find((b) => b.kind === 'text');
  const withBody = (font) => boxes.map((b) => (b === body ? { ...b, font } : b));
  add('type ladder holds', both(boxes, d), true, undefined, { old: oldLadder(boxes, d) });
  add(`${body.id} at ${d.typeScale[0] + 1} px, off the type scale`, both(withBody(d.typeScale[0] + 1), d), false, undefined, { old: oldLadder(withBody(d.typeScale[0] + 1), d) });
  add(`${body.id} at ${d.typeScale[4]} px (k4), above every heading`, both(withBody(d.typeScale[4]), d), false, undefined, { old: oldLadder(withBody(d.typeScale[4]), d) });
  const levels = new Map([3, 2, 1].map((level) => [`h${level}`, { level }]));
  for (const o of others) {
    const ladder = [{ id: 'body', kind: 'text', font: o.tier.textSize }, ...[...levels].map(([id, b]) => ({ id, kind: 'heading', font: o.tier.headingSizes[b.level - 1] }))];
    const checks = typeLadder(ladder, levels, o);
    const check = { text: checks.map((c) => c.text).join('; '), ok: checks.every((c) => c.ok) };
    add(`${o.key}: body, h3, h2, h1 at ${ladder.map((b) => b.font).join('/')} hold`, check, true, undefined, { old: oldLadder(ladder, o) });
  }
}

/** Runs in the tab: a lone box off its lane, and the first box of a row shorter than its row's band. */
function relationCases(d, add) {
  const { share, bandHeight } = window.__dp.relHelpers;
  const m = window.__dp.measure(d);
  const lone = m.rows.find((r) => r.boxes.length === 1).boxes[0];
  const narrow = { ...lone, w: lone.w - 1 };
  add(`${lone.id} alone in its row: share holds`, share(lone, { boxes: [lone], index: 0 }, [], d), true, undefined, { old: true });
  add(`${lone.id} alone in its row, 1 px narrower: share`, share(narrow, { boxes: [narrow], index: 0 }, [], d), false, undefined, { old: true });
  const row = m.rows.find((r) => r.boxes.length >= 2);
  const [a, ...rest] = row.boxes;
  add(`${a.id} in a row of ${row.boxes.length}: band height holds`, bandHeight(a, row)[0], true, undefined, { old: true });
  const short = { ...a, h: a.h - 8 };
  const shortRow = { ...row, h: short.h, boxes: [short, ...rest] };
  add(`${a.id} 8 px shorter than ${rest[0].id}: band height`, bandHeight(short, shortRow)[0], false, undefined, { old: short.h === shortRow.h });
}

/** Runs in the tab: the type and relationship cases, each { name, want, got, ok, old }. */
function scaleCases(d, others) {
  const out = [];
  const add = (name, check, want, row, extra) => out.push({ name, want, got: check.text, ok: check.ok === want, ...extra });
  typeCases(d, others, add);
  relationCases(d, add);
  return out;
}

/** Runs in the tab: a text box drawn at an off-scale size; the legend line is red and counted in m.failed. */
function scaleDrawCase(d) {
  const dp = window.__dp;
  const node = document.querySelector('.lp-box[data-kind="text"] .lp-text');
  const was = node.style.fontSize;
  node.style.fontSize = `${d.typeScale[0] + 1}px`;
  try {
    const m = dp.measure(d);
    dp.draw(m, d, { heuristic: 'self-test', verifier: 'not run', presets: 'equal' });
    const legend = [...document.querySelectorAll('#dp-overlay div')].find((n) => n.children.length === 0 && n.textContent.startsWith('✗ sizes off the type scale'));
    return { counted: m.failed.some((c) => c.text.startsWith('✗ sizes off the type scale')), legend: legend ? getComputedStyle(legend).color : 'none', failed: m.failed.length };
  } finally {
    node.style.fontSize = was;
    document.getElementById('dp-overlay')?.remove();
  }
}

function scaleDrawEntry(r) {
  const ok = r.counted && r.legend === 'rgb(220, 38, 38)' && r.failed > 0;
  return { name: 'a text box drawn off the type scale: legend line red and counted', want: false, got: `legend line ${r.legend}, counted in m.failed: ${r.counted}, ${r.failed} failed`, ok, old: false };
}

const TAB = [oldLadder, typeCases, relationCases, scaleCases, scaleDrawCase];
const OTHERS = ['perfect-fourth', 'augmented-fourth', 'minor-third'];

/** The designs of the other scales checked on the same page, at the self-test's width. */
const otherDesigns = (width) => OTHERS.map((key) => designAt(key, width));

module.exports = { TAB, otherDesigns, scaleDrawEntry };
