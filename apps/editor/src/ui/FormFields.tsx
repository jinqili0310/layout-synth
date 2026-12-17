/**
 * The Block tab's editor for a form (SPEC 2.5, Forms): its title and button, and its entries in order. A field has
 * a label, a type, whether it must be answered, options for a choice, help and a placeholder; a section groups the
 * fields below it. Either can be shown only when earlier answers say so (FormRules).
 */
import type { FormFieldType } from '@layout-synth/layout';
import type { DocComposite } from '../model/compositeDoc';
import { addField, addSection, changeField, hasOptions, replaceEntry, richForm, takesPlaceholder, withType, withWhen } from '../model/formEdit';
import { canRemove, isSection, moveEntry, readEntries, removeEntry, type Condition, type Entry, type Field, type Section } from '../model/formLogic';
import { LIMITS } from '../model/limits';
import { FormRules } from './FormRules';
import { ItemAction, ItemAdd, ItemRow, useOpenItem } from './ItemRows';

type FormDoc = DocComposite & { kind: 'form' };

interface Props {
  block: FormDoc;
  /** Typing: joins the last undo step while it lasts. */
  onChange(block: FormDoc): void;
  /** A structural change: always its own undo step. */
  onStep(block: FormDoc): void;
}

const TYPES: readonly [FormFieldType, string][] = [
  ['short', 'Short text'], ['long', 'Long text'], ['email', 'Email'], ['phone', 'Phone'], ['number', 'Number'], ['date', 'Date'],
  ['radio', 'One choice (buttons)'], ['dropdown', 'One choice (list)'], ['checkboxes', 'Several choices'], ['yesno', 'Yes or no'],
];
const [, MAX_ENTRIES] = LIMITS.form.fields;
const [, MAX_OPTIONS] = LIMITS.form.options;

function asField(entry: Entry, index: number, fields: readonly Entry[]): Field | Section {
  if (typeof entry !== 'string') return entry;
  const read = readEntries(fields)[index];
  return read !== undefined && typeof read !== 'string' ? read : { id: `field-${index + 1}`, type: 'short', label: entry };
}

function FieldEditor({ field, name, onType, onStep }: { field: Field; name: string; onType(field: Field): void; onStep(field: Field): void }) {
  const text = (key: 'help' | 'placeholder', value: string) => {
    const { [key]: _old, ...rest } = field;
    onType(value === '' ? rest : { ...rest, [key]: value });
  };
  return (
    <>
      <label className="field-label">Question
        <input className="input" aria-label={`${name} label`} value={field.label} onChange={(e) => onType({ ...field, label: e.target.value })} />
      </label>
      <label className="field-label">Answer
        <select className="input" aria-label={`${name} type`} value={field.type} onChange={(e) => onStep(withType(field, TYPES.find(([t]) => t === e.target.value)?.[0] ?? field.type))}>
          {TYPES.map(([t, words]) => <option key={t} value={t}>{words}</option>)}
        </select>
      </label>
      <label className="check-row"><input type="checkbox" aria-label={`${name} required`} checked={field.required === true} onChange={(e) => {
        const { required: _r, ...rest } = field;
        onStep(e.target.checked ? { ...rest, required: true } : rest);
      }} />Must be answered</label>
      {hasOptions(field.type) && (
        <label className="field-label">Options, one per line (2 to {MAX_OPTIONS})
          <textarea className="input text-area" aria-label={`${name} options`} rows={3} value={(field.options ?? []).join('\n')} onChange={(e) => onType({ ...field, options: e.target.value.split('\n') })} />
        </label>
      )}
      <label className="field-label">Help text (optional)
        <input className="input" aria-label={`${name} help`} placeholder="Shown under the question" value={field.help ?? ''} onChange={(e) => text('help', e.target.value)} />
      </label>
      {takesPlaceholder(field.type) && (
        <label className="field-label">Example answer (optional)
          <input className="input" aria-label={`${name} placeholder`} placeholder="Shown in the empty box" value={field.placeholder ?? ''} onChange={(e) => text('placeholder', e.target.value)} />
        </label>
      )}
    </>
  );
}

/** What an entry is, in the words of its summary row: "Short text · Required · Shown when …". */
function entryDetail(entry: Field | Section): string {
  const words = isSection(entry) ? ['Section'] : [TYPES.find(([t]) => t === entry.type)?.[1] ?? entry.type];
  if (!isSection(entry) && entry.required === true) words.push('Required');
  if (entry.when) words.push('Only when…');
  return words.join(' · ');
}

interface EntryProps extends Props {
  index: number;
  open: boolean;
  onToggle(): void;
  onRemoved(): void;
}

function EntryEditor({ block, index, onChange, onStep, open, onToggle, onRemoved }: EntryProps) {
  const raw = block.fields[index];
  if (raw === undefined) return null;
  const entry = asField(raw, index, block.fields);
  const section = isSection(entry);
  const name = section ? `Section ${index + 1}` : `Field ${index + 1}`;
  const rich = richForm(block);
  const put = (next: Field | Section, step: boolean) => {
    const updated = isSection(next) ? replaceEntry(rich, index, next) : changeField(rich, index, next);
    (step ? onStep : onChange)(updated);
  };
  const type = (next: Field) => (typeof raw === 'string' && !isSection(entry) && next.label !== entry.label ? onChange(replaceEntry(block, index, next.label)) : put(next, false));
  const when = (next: Condition | undefined, step: boolean) => put(withWhen(entry, next), step);
  const move = (delta: -1 | 1) => {
    const moved = moveEntry(block, index, delta);
    if (moved) onStep(moved);
  };
  const actions = (
    <>
      <ItemAction icon="up" label={`Move ${name} up`} disabled={!moveEntry(block, index, -1)} onClick={() => move(-1)} />
      <ItemAction icon="down" label={`Move ${name} down`} disabled={!moveEntry(block, index, 1)} onClick={() => move(1)} />
      <ItemAction icon="close" label={`Remove ${name}`} disabled={!canRemove(block, index)} onClick={() => { onStep(removeEntry(block, index)); onRemoved(); }} />
    </>
  );
  return (
    <ItemRow
      testId="form-entry" summaryTestId="form-entry-summary" className={section ? 'form-section' : undefined} data={{ 'entry-id': entry.id }}
      title={section ? entry.section : entry.label} detail={entryDetail(entry)} open={open} onToggle={onToggle} actions={actions}
    >
      {section
        ? <label className="field-label">Section title<input className="input" aria-label={`${name} title`} value={entry.section} onChange={(e) => put({ ...entry, section: e.target.value }, false)} /></label>
        : <FieldEditor field={entry} name={name} onType={type} onStep={(f) => put(f, true)} />}
      <FormRules form={block} index={index} name={name} when={entry.when} onStep={(w) => when(w, true)} onType={(w) => when(w, false)} />
    </ItemRow>
  );
}

/** The id of the entry `added` has and `before` has not: the one just added (a new section, not its first field). */
function addedId(before: FormDoc, added: FormDoc): string | undefined {
  const had = new Set(entryIds(before));
  return entryIds(added).find((id) => !had.has(id));
}

/** Each entry's id, as its row knows it (asField). */
function entryIds(block: FormDoc): string[] {
  return block.fields.map((raw, i) => asField(raw, i, block.fields).id);
}

export function FormFields({ block, onChange, onStep }: Props) {
  const full = block.fields.length >= MAX_ENTRIES;
  const open = useOpenItem<string>(block.id);
  const ids = entryIds(block);
  const add = (next: FormDoc) => {
    onStep(next);
    open.show(addedId(block, next) ?? null);
  };
  return (
    <>
      <label className="field-label">Title<input className="input" data-testid="field-title" value={block.title} onChange={(e) => onChange({ ...block, title: e.target.value })} /></label>
      <fieldset className="fieldset" data-testid="form-fields">
        <legend>Questions</legend>
        <ol className="item-list form-entries">
          {block.fields.map((_, i) => {
            const id = ids[i] ?? `field-${i + 1}`;
            return <EntryEditor key={i} block={block} index={i} onChange={onChange} onStep={onStep} open={open.open === id} onToggle={() => open.toggle(id)} onRemoved={() => open.open === id && open.show(null)} />;
          })}
        </ol>
        <ItemAdd>
          <div className="field-row">
            <button type="button" className="btn" data-testid="add-field" disabled={full} onClick={() => add(addField(block))}>+ Question</button>
            <button type="button" className="btn" data-testid="add-section" disabled={block.fields.length + 2 > MAX_ENTRIES} onClick={() => add(addSection(block))}>+ Section</button>
          </div>
        </ItemAdd>
      </fieldset>
      <label className="field-label">Button<input className="input" data-testid="field-submit" value={block.submit} onChange={(e) => onChange({ ...block, submit: e.target.value })} /></label>
    </>
  );
}
