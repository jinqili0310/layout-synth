/** The Block tab's fields for a composite block (SPEC 2.5): one input per field, lists one entry per line. */
import type { CompositeKind } from '@layout-synth/layout';
import { hasButtonLinks } from '../model/buttonLinks';
import type { DocComposite } from '../model/compositeDoc';
import { LIMITS } from '../model/limits';
import { ButtonsField, type ButtonEdits } from './ButtonsField';
import { IconField } from './IconField';
import type { LinkChoices } from './useButtonLinks';

type FieldType = 'text' | 'line' | 'lines' | 'style' | 'bars' | 'icon' | 'buttons';

/** What the buttons' field needs besides the block: the choices of "Links to", and the undo-aware edits. */
export interface ButtonsContext {
  choices: LinkChoices;
  edits: ButtonEdits;
}

interface FieldSpec {
  key: string;
  label: string;
  type: FieldType;
}

const f = (key: string, label: string, type: FieldType): FieldSpec => ({ key, label, type });

const FIELDS: Readonly<Record<CompositeKind, readonly FieldSpec[]>> = {
  list: [f('style', 'Style', 'style'), f('items', 'Items, one per line', 'lines')],
  quote: [f('text', 'Quote', 'text'), f('cite', 'Who said it (optional)', 'line')],
  qa: [f('question', 'Question', 'text'), f('answer', 'Answer', 'text')],
  divider: [],
  buttons: [f('labels', 'Buttons (1 to 3)', 'buttons')],
  menu: [f('brand', 'Name', 'line'), f('links', 'Links, one per line (up to 6)', 'lines')],
  card: [f('icon', 'Icon', 'icon'), f('title', 'Title', 'line'), f('text', 'Text', 'text')],
  number: [f('value', 'Number', 'line'), f('label', 'What the number means', 'text')],
  price: [f('plan', 'Plan', 'line'), f('amount', 'Price', 'line'), f('period', 'Per (optional)', 'line'), f('features', 'What is included, one per line', 'lines')],
  chart: [f('title', 'Title', 'line'), f('bars', 'Bars', 'bars')],
  rating: [f('question', 'Question', 'text')],
  steps: [f('title', 'Title (optional)', 'line'), f('steps', 'Steps, one per line (2 to 6)', 'lines')],
  form: [f('title', 'Title', 'line'), f('fields', 'Fields, one per line (1 to 8)', 'lines'), f('submit', 'Button', 'line')],
  footer: [f('text', 'Text', 'text'), f('links', 'Links, one per line (up to 6)', 'lines'), f('help', 'Help links, one per line (up to 6)', 'lines')],
  banner: [f('items', 'Messages, one per line', 'lines')],
  hero: [f('title', 'Title', 'text'), f('text', 'Text (optional)', 'text'), f('labels', 'Buttons (up to 3)', 'buttons')],
};

const BAR_MAX = LIMITS.composite.barValueMax;
const [, MAX_BARS] = LIMITS.composite.bars;

/** The block with one field set; `undefined` takes the field away (a card's icon set to None). */
function withField(block: DocComposite, key: string, value: unknown): DocComposite {
  const next: Record<string, unknown> = { ...block, [key]: value };
  if (value === undefined) delete next[key];
  return next as unknown as DocComposite;
}

type Bar = { label: string; value: number };

function barValue(raw: string): number {
  const n = Math.round(Number(raw));
  return Number.isFinite(n) ? Math.min(BAR_MAX, Math.max(0, n)) : 0;
}

function BarsField({ bars, onChange }: { bars: readonly Bar[]; onChange(bars: Bar[]): void }) {
  const set = (i: number, bar: Bar): void => onChange(bars.map((b, j) => (j === i ? bar : b)));
  return (
    <fieldset className="fieldset" data-testid="bars-field">
      <legend>Show the numbers</legend>
      <div className="bars">
        {bars.map((bar, i) => (
          <div className="bar-row" key={i}>
            <input className="input bar-label" aria-label={`Bar ${i + 1} label`} value={bar.label} onChange={(e) => set(i, { ...bar, label: e.target.value })} />
            <input className="input num" type="number" min={0} aria-label={`Bar ${i + 1} value`} value={bar.value} onChange={(e) => set(i, { ...bar, value: barValue(e.target.value) })} />
            <button type="button" className="btn icon-btn" aria-label={`Remove bar ${i + 1}`} disabled={bars.length <= 1} onClick={() => onChange(bars.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
      </div>
      <button type="button" className="btn" disabled={bars.length >= MAX_BARS} onClick={() => onChange([...bars, { label: `Bar ${bars.length + 1}`, value: 0 }])}>+ Bar</button>
    </fieldset>
  );
}

function Field({ spec, block, onChange, buttons }: { spec: FieldSpec; block: DocComposite; onChange(block: DocComposite): void; buttons?: ButtonsContext }) {
  const value = (block as unknown as Record<string, unknown>)[spec.key];
  const set = (next: unknown): void => onChange(withField(block, spec.key, next));
  const testId = `field-${spec.key}`;
  if (spec.type === 'buttons' && hasButtonLinks(block) && buttons) return <ButtonsField block={block} choices={buttons.choices} edits={buttons.edits} />;
  if (spec.type === 'bars') return <BarsField bars={Array.isArray(value) ? (value as Bar[]) : []} onChange={set} />;
  if (spec.type === 'icon') return <IconField value={typeof value === 'string' ? value : undefined} onChange={set} />;
  if (spec.type === 'style') {
    return (
      <label className="field-label">{spec.label}
        <select className="input" data-testid={testId} value={String(value)} onChange={(e) => set(e.target.value)}>
          <option value="bulleted">Bulleted</option>
          <option value="numbered">Numbered</option>
        </select>
      </label>
    );
  }
  if (spec.type === 'lines' || spec.type === 'buttons') {
    const text = Array.isArray(value) ? value.join('\n') : '';
    return <label className="field-label">{spec.label}<textarea className="input text-area" data-testid={testId} rows={4} value={text} onChange={(e) => set(e.target.value.split('\n'))} /></label>;
  }
  const text = typeof value === 'string' ? value : '';
  return spec.type === 'text'
    ? <label className="field-label">{spec.label}<textarea className="input text-area" data-testid={testId} rows={3} value={text} onChange={(e) => set(e.target.value)} /></label>
    : <label className="field-label">{spec.label}<input className="input" data-testid={testId} value={text} onChange={(e) => set(e.target.value)} /></label>;
}

export function CompositeFields({ block, onChange, buttons }: { block: DocComposite; onChange(block: DocComposite): void; buttons?: ButtonsContext }) {
  const specs = FIELDS[block.kind];
  if (specs.length === 0) return <p className="muted">A divider has nothing to fill in.</p>;
  return <>{specs.map((spec) => <Field key={spec.key} spec={spec} block={block} onChange={onChange} buttons={buttons} />)}</>;
}
