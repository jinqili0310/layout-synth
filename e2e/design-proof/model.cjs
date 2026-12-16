/**
 * The design a page should follow, recomputed from the heuristic's ratio and the viewport width with the formulas
 * of SPEC 3.1 to 3.5 and 7, without the solver: tier, grid, lanes, type and spacing scales, line heights and the
 * image height cap. design-proof.cjs compares what the browser draws against this, and this against presets.json.
 */
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const DATA = join(__dirname, '..', '..', 'docs', 'layout', 'data');
const PHI = (1 + Math.sqrt(5)) / 2;

/** The ratio of each preset key (SPEC 2.1), its symbol for the annotations, and the preferred two-way split (COST). */
const RATIOS = {
  golden: { r: PHI, symbol: 'φ', split: [8, 5] },
  'minor-third': { r: 6 / 5, symbol: '6:5', split: [6, 5] },
  'major-third': { r: 5 / 4, symbol: '5:4', split: [5, 4] },
  'perfect-fourth': { r: 4 / 3, symbol: '4:3', split: [4, 3] },
  'augmented-fourth': { r: Math.SQRT2, symbol: '√2', split: [7, 5] },
  'perfect-fifth': { r: 3 / 2, symbol: '3:2', split: [3, 2] },
};

/** SPEC 3.1 and 3.3: column count, width range, the per-tier targets of 3.5, and the lanes. */
const TIERS = [
  { columns: 4, from: 320, to: 559, margin: 16, gutter: 16, cap: 36, lanes: { text: [0, 3], wide: [0, 3], full: [0, 3] } },
  { columns: 8, from: 560, to: 1023, margin: 32, gutter: 24, cap: 48, lanes: { text: [2, 5], wide: [1, 6], full: [0, 7] } },
  { columns: 12, from: 1024, to: 2560, margin: 48, gutter: 32, cap: 72, lanes: { text: [3, 8], wide: [2, 9], full: [0, 11] } },
];

const roundHalfUp = (x) => Math.floor(x + 0.5);
const ceilTo = (x, b) => Math.ceil(x / b) * b;

/** SPEC 3.5: baseline, maximum content width, type scale and spacing scale of a ratio. */
function scales(r) {
  const b = r < 1.4 ? 4 : 8;
  const typeScale = [0, 1, 2, 3, 4].map((k) => roundHalfUp(16 * r ** k));
  const spacing = [];
  for (let k = 0; spacing.length === 0 || spacing[spacing.length - 1] < 128; k++) {
    const v = b * Math.max(1, roundHalfUp((8 * r ** k) / b));
    if (!spacing.includes(v)) spacing.push(v);
  }
  const powers = [1, 2, 3, 4].map((k) => roundHalfUp(1e6 * r ** k));
  return { b, maxContentWidth: r < 1.4 ? 1280 : 1440, typeScale, spacing, powers };
}

/** SPEC 3.6: the inner edges of a ratio row on each lane, for k in ±1, ±2 (8 or more columns only). */
function ratioGuides(n, g, L, R, lanes, powers) {
  if (n < 8) return [];
  const out = [];
  for (const [lane, [a, z]] of Object.entries(lanes)) {
    const usable = R[z] - L[a] - g;
    for (const k of [1, -1, 2, -2]) {
      const q = 1e6 + powers[Math.abs(k) - 1];
      const narrow = Math.floor((2 * usable * 1e6 + q) / (2 * q));
      const w0 = k > 0 ? usable - narrow : narrow;
      out.push({ lane, k, right: L[a] + w0, left: L[a] + w0 + g });
    }
  }
  return out;
}

/** SPEC 3.5 densities: the scale step each density moves the spacing fields by. */
const DENSITY_STEP = { tight: -1, normal: 0, roomy: 1 };

/** SPEC 3.5: a spacing field one step down (tight) or up (roomy) the spacing scale from its normal value. */
function stepped(spacing, value, density) {
  return spacing[spacing.indexOf(value) + DENSITY_STEP[density]];
}

/** SPEC 3.5: the values of one tier at a density; in the 8-column tier only the gaps move. */
function tierValues(tier, s, density = 'normal') {
  const atLeast = (x) => s.spacing.find((v) => v >= x);
  const atMost = (x) => s.spacing.filter((v) => v <= x).pop();
  const frameFixed = tier.columns === 8 ? 0 : 1;
  const move = (value, moves) => (moves ? stepped(s.spacing, value, density) : value);
  // SPEC 3.8: a stepped margin and section gap never go below the tier's inset floors.
  const inset = atLeast({ 4: 16, 8: 20, 12: 24 }[tier.columns]);
  const headingSizes = [1, 2, 3].map((l) => {
    const ks = [1, 2, 3, 4].filter((k) => k <= 4 - l && s.typeScale[k] <= tier.cap);
    return s.typeScale[ks.length ? Math.max(...ks) : 1];
  });
  return {
    columns: tier.columns, minWidth: tier.from, maxWidth: tier.to,
    margin: Math.max(move(atLeast(tier.margin), frameFixed), inset), gutter: move(atMost(tier.gutter), frameFixed),
    rowGap: move(atMost(24), 1), sectionGap: Math.max(move(atLeast(48), 1), atLeast(2 * inset)), textSize: 16, textLineHeight: ceilTo(24, s.b),
    headingSizes, headingLineHeights: headingSizes.map((h) => ceilTo((6 * h) / 5, s.b)), lanes: tier.lanes,
  };
}

function devices() {
  return JSON.parse(readFileSync(join(DATA, 'devices.json'), 'utf8')).devices;
}

/** SPEC 7: the image height cap at `w`. */
function imageCap(w) {
  const heights = devices().filter((d) => d.widths[0] <= w && w <= d.widths[1]).map((d) => Math.floor((w * d.aspect[1]) / d.aspect[0]));
  return Math.min(...heights);
}

/** SPEC 3.2 and 3.3: column edges and lane extents at `w`. */
function grid(w, tier, values, maxContentWidth, powers) {
  const n = tier.columns;
  const g = values.gutter;
  const C = Math.min(w - 2 * values.margin, maxContentWidth);
  const x0 = Math.floor((w - C) / 2);
  const A = C - (n - 1) * g;
  const L = [...Array(n).keys()].map((i) => x0 + i * g + Math.floor((i * A) / n));
  const R = [...Array(n).keys()].map((i) => x0 + i * g + Math.floor(((i + 1) * A) / n));
  const lanes = Object.fromEntries(Object.entries(tier.lanes).map(([name, [a, z]]) => [name, { left: L[a], right: R[z], first: a, last: z }]));
  const guides = ratioGuides(n, g, L, R, tier.lanes, powers);
  return { contentWidth: C, x0, L, R, lanes, guides };
}

/** Everything the page at width `w` with preset `key` and spacing `density` should measure as. */
function designAt(key, w, density = 'normal') {
  const { r, symbol, split } = RATIOS[key];
  const s = scales(r);
  const tier = TIERS.find((t) => t.from <= w && w <= t.to);
  const values = tierValues(tier, s, density);
  return { key, density, ratio: r, symbol, split, w, ...s, tier: values, grid: grid(w, tier, values, s.maxContentWidth, s.powers), imageCap: imageCap(w) };
}

/** SPEC 3.8: the floors of a stepped margin and section gap at width `w`: the tier's inset and twice it, on the scale. */
function floorsAt(key, w) {
  const s = scales(RATIOS[key].r);
  const tier = TIERS.find((t) => w >= t.from && w <= t.to);
  const atLeast = (x) => s.spacing.find((v) => v >= x);
  const inset = atLeast({ 4: 16, 8: 20, 12: 24 }[tier.columns]);
  return { margin: inset, sectionGap: atLeast(2 * inset) };
}

/** Differences between the recomputed design and docs/layout/data/presets.json, as readable lines. */
function presetDifferences() {
  const { presets } = JSON.parse(readFileSync(join(DATA, 'presets.json'), 'utf8'));
  const out = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const key of Object.keys(RATIOS)) {
    const p = presets[key];
    const s = scales(RATIOS[key].r);
    const mine = { baseline: s.b, maxContentWidth: s.maxContentWidth, typeScale: s.typeScale, spacingScale: s.spacing, split: RATIOS[key].split, ratioPowers: s.powers };
    if (Math.abs(p.ratio - RATIOS[key].r) > 5e-7) out.push(`${key}.ratio: SPEC ${RATIOS[key].r}, data ${p.ratio}`);
    for (const [field, value] of Object.entries(mine)) if (!same(value, p[field])) out.push(`${key}.${field}: SPEC ${JSON.stringify(value)}, data ${JSON.stringify(p[field])}`);
    TIERS.forEach((tier, i) => {
      for (const [field, value] of Object.entries(tierValues(tier, s))) {
        if (!same(value, p.tiers[i][field])) out.push(`${key}.tiers[${i}].${field}: SPEC ${JSON.stringify(value)}, data ${JSON.stringify(p.tiers[i][field])}`);
      }
      for (const density of ['tight', 'roomy']) {
        const v = tierValues(tier, s, density);
        const mine = { margin: v.margin, gutter: v.gutter, rowGap: v.rowGap, sectionGap: v.sectionGap };
        const data = p.densities[density][i];
        if (!same(mine, data)) out.push(`${key}.densities.${density}[${i}]: SPEC ${JSON.stringify(mine)}, data ${JSON.stringify(data)}`);
      }
    });
  }
  return out;
}

module.exports = { designAt, floorsAt, presetDifferences, PRESET_KEYS: Object.keys(RATIOS), DENSITIES: Object.keys(DENSITY_STEP) };
