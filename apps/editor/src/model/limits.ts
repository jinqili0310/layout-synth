/** The normative input limits and device table (docs/layout/data), typed for the editor. */
import limitsJson from '../../../../docs/layout/data/limits.json';
import devicesJson from '../../../../docs/layout/data/devices.json';

function pair(value: readonly number[]): [number, number] {
  const [a = 0, b = 0] = value;
  return [a, b];
}

export const LIMITS = {
  widths: pair(limitsJson.widths),
  maxBlocks: limitsJson.maxBlocks,
  text: { maxChars: limitsJson.text.maxChars },
  heading: { maxChars: limitsJson.heading.maxChars },
  image: {
    aspectTermMax: limitsJson.image.aspectTermMax,
    minAspect: pair(limitsJson.image.minAspect),
    maxAspect: pair(limitsJson.image.maxAspect),
    cropToleranceRange: pair(limitsJson.image.cropToleranceRange),
    cropToleranceDefault: limitsJson.image.cropToleranceDefault,
    captionChars: limitsJson.image.captionChars,
  },
  boxWidth: limitsJson.boxWidth,
  composite: {
    barValueMax: limitsJson.composite.barValueMax,
    bars: pair(limitsJson.composite.kinds.chart.bars),
    /** The bundled card icons (SPEC 2.5 `card.icon`); theme/icons.ts draws them. */
    cardIcons: limitsJson.composite.kinds.card.icons as readonly string[],
  },
  form: {
    fields: pair(limitsJson.composite.kinds.form.fields),
    options: pair(limitsJson.composite.kinds.form.options),
    rules: pair(limitsJson.composite.kinds.form.rules),
  },
  /** SPEC 2.4 bounds `src` to 2048 characters (validate.ts); larger images are kept in IndexedDB. */
  srcMaxChars: 2048,
} as const;

export const [MIN_WIDTH, MAX_WIDTH] = LIMITS.widths;

export interface Device {
  id: string;
  label: string;
  aspect: [number, number];
  widths: [number, number];
  /** A popular width of this device class, inside `widths` (the editor's choice; not normative). */
  width: number;
  /** Viewport height at `width`: floor(width * ah / aw) (SPEC 7). */
  height: number;
}

const TYPICAL_WIDTH: Readonly<Record<string, number>> = {
  'phone-portrait-16-9': 360,
  'phone-portrait-19-5-9': 390,
  'phone-landscape-16-9': 640,
  'phone-landscape-19-5-9': 844,
  'tablet-portrait-4-3': 820,
  'tablet-landscape-4-3': 1180,
  'laptop-16-10': 1440,
  'monitor-16-9': 1920,
  'monitor-21-9': 2560,
};

export const DEVICES: readonly Device[] = devicesJson.devices.map((d) => {
  const aspect = pair(d.aspect);
  const widths = pair(d.widths);
  const typical = TYPICAL_WIDTH[d.id] ?? widths[0];
  const width = Math.min(widths[1], Math.max(widths[0], typical));
  return { id: d.id, label: d.label, aspect, widths, width, height: Math.floor((width * aspect[1]) / aspect[0]) };
});
