/**
 * The tables of a preset recomputed from its ratio as SPEC 3.5 derives them, so that presets.json is checked
 * against the spec rather than trusted: type scale, spacing scale, baseline, content width, per-tier gaps,
 * heading sizes, line heights and ratio powers.
 */

/** A ratio given exactly: a fraction p / q, or an irrational number. */
type Ratio = { p: number; q: number } | number;

/** The exact ratio of each preset key (SPEC 2.1 and 3.5): musical intervals and the golden ratio. */
const RATIOS: Record<string, Ratio> = {
  'minor-third': { p: 6, q: 5 },
  'major-third': { p: 5, q: 4 },
  'perfect-fourth': { p: 4, q: 3 },
  'augmented-fourth': Math.SQRT2,
  'perfect-fifth': { p: 3, q: 2 },
  golden: (1 + Math.sqrt(5)) / 2,
};

/** Per-tier inputs of SPEC 3.5, by column count: margin at least, gutter at most, heading cap. */
const TIER_RULES = new Map([
  [4, { margin: 16, gutter: 16, cap: 36 }],
  [8, { margin: 32, gutter: 24, cap: 48 }],
  [12, { margin: 48, gutter: 32, cap: 72 }],
]);

const HEADING_LEVELS = 3;
const TEXT_SIZE = 16;

export interface TierScales {
  columns: number;
  margin: number;
  gutter: number;
  rowGap: number;
  sectionGap: number;
  textSize: number;
  textLineHeight: number;
  headingSizes: number[];
  headingLineHeights: number[];
}

export interface PresetScales {
  ratio: number;
  baseline: number;
  maxContentWidth: number;
  typeScale: number[];
  spacingScale: number[];
  ratioPowers: number[];
  tiers: TierScales[];
}

function value(r: Ratio): number {
  return typeof r === 'number' ? r : r.p / r.q;
}

/**
 * roundHalfUp(c * r^k) for an integer c. Exact for a fraction; for an irrational ratio r^k is either
 * irrational (never a half) or, for even powers of sqrt 2, an integer that float error cannot move past a half.
 */
function roundPower(r: Ratio, c: number, k: number): number {
  if (typeof r === 'number') return Math.floor(c * r ** k + 0.5);
  const num = BigInt(c) * BigInt(r.p) ** BigInt(k);
  const den = BigInt(r.q) ** BigInt(k);
  return Number((2n * num + den) / (2n * den));
}

const ceilTo = (x: number, u: number): number => u * Math.ceil(x / u);

function spacingScale(r: Ratio, b: number): number[] {
  const scale: number[] = [];
  for (let k = 0; (scale.at(-1) ?? 0) < 128; k++) {
    const member = b * Math.max(1, roundPower(r, 8 / b, k));
    if (!scale.includes(member)) scale.push(member);
  }
  return scale;
}

function headingSizes(typeScale: number[], cap: number): number[] {
  return Array.from({ length: HEADING_LEVELS }, (_, i) => {
    const level = i + 1;
    const fits = typeScale.filter((size, k) => k >= 1 && k <= 4 - level && size <= cap);
    return fits.at(-1) ?? typeScale[1] ?? 0;
  });
}

function deriveTier(columns: number, spacing: number[], typeScale: number[], b: number): TierScales | undefined {
  const rule = TIER_RULES.get(columns);
  if (!rule) return undefined;
  const atLeast = (x: number) => spacing.find((m) => m >= x) ?? 0;
  const atMost = (x: number) => spacing.filter((m) => m <= x).at(-1) ?? 0;
  const sizes = headingSizes(typeScale, rule.cap);
  return {
    columns,
    margin: atLeast(rule.margin),
    gutter: atMost(rule.gutter),
    rowGap: atMost(24),
    sectionGap: atLeast(48),
    textSize: TEXT_SIZE,
    textLineHeight: ceilTo((3 * TEXT_SIZE) / 2, b),
    headingSizes: sizes,
    headingLineHeights: sizes.map((size) => ceilTo((6 * size) / 5, b)),
  };
}

/** The preset SPEC 3.5 derives for a key, given the column counts of its tiers; undefined for an unknown key. */
export function deriveScales(key: string, columns: readonly number[]): PresetScales | undefined {
  const r = RATIOS[key];
  if (r === undefined) return undefined;
  const b = value(r) < 1.4 ? 4 : 8;
  const typeScale = [0, 1, 2, 3, 4].map((k) => roundPower(r, TEXT_SIZE, k));
  const spacing = spacingScale(r, b);
  return {
    ratio: value(r),
    baseline: b,
    maxContentWidth: value(r) < 1.4 ? 1280 : 1440,
    typeScale,
    spacingScale: spacing,
    ratioPowers: [1, 2, 3, 4].map((k) => roundPower(r, 1000000, k)),
    tiers: columns.flatMap((n) => deriveTier(n, spacing, typeScale, b) ?? []),
  };
}

const PRESET_FIELDS = ['baseline', 'maxContentWidth', 'typeScale', 'spacingScale', 'ratioPowers'] as const;
const TIER_FIELDS = ['margin', 'gutter', 'rowGap', 'sectionGap', 'textSize', 'textLineHeight', 'headingSizes', 'headingLineHeights'] as const;

function differs(actual: unknown, expected: unknown): boolean {
  return JSON.stringify(actual) !== JSON.stringify(expected);
}

/** Every way `preset` departs from SPEC 3.5, as "field: value, expected value" messages. */
export function scaleProblems(key: string, preset: PresetScales): string[] {
  const derived = deriveScales(key, preset.tiers.map((t) => t.columns));
  if (!derived) return [`no exact ratio for preset ${key}`];
  const problems: string[] = [];
  const report = (field: string, actual: unknown, expected: unknown) => {
    if (differs(actual, expected)) problems.push(`${field}: ${JSON.stringify(actual)}, SPEC 3.5 gives ${JSON.stringify(expected)}`);
  };
  if (Math.abs(preset.ratio - derived.ratio) > 5e-7) report('ratio', preset.ratio, derived.ratio);
  for (const field of PRESET_FIELDS) report(field, preset[field], derived[field]);
  for (const [i, tier] of preset.tiers.entries()) {
    const expected = derived.tiers.find((t) => t.columns === tier.columns);
    if (!expected) problems.push(`tiers[${i}].columns: ${tier.columns} is not 4, 8 or 12`);
    else for (const field of TIER_FIELDS) report(`tiers[${i}].${field}`, tier[field], expected[field]);
  }
  return problems;
}
