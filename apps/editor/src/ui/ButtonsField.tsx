/**
 * The Block tab's buttons (docs/editor/buttons.md): one summary row per button, its label and where it goes, that opens
 * to its label, where it links to and that link's address (R51, ItemRows.tsx); remove, and "Add button" up to three.
 * Automatic keeps the guess the page makes from the label (export/targets.ts).
 */
import { addButton, addressProblem, linkKind, linksOf, linkValue, makeLink, MAX_BUTTONS, removeButton, setLabel, setLink, type ButtonLink, type LinkBlock, type LinkKind } from '../model/buttonLinks';
import { destinationOf } from '../model/buttonSummary';
import { Icon } from './icons';
import { fitsLabel, shortLabel } from '../model/labelFit';
import { afterRemove, ItemAction, ItemAdd, ItemRow, useOpenItem } from './ItemRows';
import type { LinkChoices } from './useButtonLinks';

export interface ButtonEdits {
  /** Typing: coalesces into one undo step. */
  type(block: LinkBlock): void;
  /** A choice (a link, a removed or added button): an undo step of its own. */
  choose(block: LinkBlock): void;
}

const ADDRESS: Readonly<Record<'mail' | 'tel' | 'url', { label: string; hint: string; placeholder: string }>> = {
  mail: { label: 'Email address', hint: 'Type an email address, like hello@example.com.', placeholder: 'hello@example.com' },
  tel: { label: 'Phone number', hint: 'Type a phone number of 5 to 15 digits.', placeholder: '+1 555 0100' },
  url: { label: 'Web address', hint: 'Type a web address that starts with https://.', placeholder: 'https://example.com' },
};

function optionOf(link: ButtonLink | null): string {
  if (!link) return 'auto';
  const kind = linkKind(link);
  return kind === 'page' || kind === 'anchor' ? `${kind}:${linkValue(link)}` : kind;
}

function linkOf(option: string, previous: ButtonLink | null): ButtonLink | null {
  if (option === 'auto') return null;
  const [kind, ...rest] = option.split(':');
  const value = rest.join(':');
  if (kind === 'page' || kind === 'anchor') return makeLink(kind, value);
  if (kind === 'add') return { action: 'add' };
  const same = previous && linkKind(previous) === kind;
  return makeLink(kind as LinkKind, same && previous ? linkValue(previous) : '');
}

function LinkSelect({ link, index, auto, choices, onChange }: { link: ButtonLink | null; index: number; auto: string; choices: LinkChoices; onChange(link: ButtonLink | null): void }) {
  const value = optionOf(link);
  const pages = choices.pages.map((p) => [`page:${p.id}`, p.title] as const);
  const sections = choices.sections.map((s) => [`anchor:${s.id}`, s.name] as const);
  const known = new Set(['auto', 'add', 'mail', 'tel', 'url', ...pages.map(([v]) => v), ...sections.map(([v]) => v)]);
  return (
    <label className="field-label">Links to
      <select className="input" data-testid={`button-link-${index}`} value={value} onChange={(e) => onChange(linkOf(e.target.value, link))}>
        <option value="auto">Automatic ({auto})</option>
        {!known.has(value) && <option value={value}>{value.startsWith('page:') ? 'A deleted page' : 'A removed section'} (broken)</option>}
        {pages.length > 0 && <optgroup label="Pages">{pages.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>}
        {sections.length > 0 && <optgroup label="Sections on this page">{sections.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</optgroup>}
        <optgroup label="Other">
          {(choices.product || value === 'add') && <option value="add">Add to cart</option>}
          <option value="mail">Email</option>
          <option value="tel">Phone</option>
          <option value="url">Web address (new tab)</option>
        </optgroup>
      </select>
    </label>
  );
}

function AddressInput({ link, index, onChange }: { link: ButtonLink; index: number; onChange(link: ButtonLink): void }) {
  const kind = linkKind(link);
  if (kind !== 'mail' && kind !== 'tel' && kind !== 'url') return null;
  const spec = ADDRESS[kind];
  const bad = addressProblem(link) !== undefined;
  return (
    <label className="field-label">{spec.label}
      <input className="input" data-testid={`button-address-${index}`} type={kind === 'mail' ? 'email' : kind === 'tel' ? 'tel' : 'url'} placeholder={spec.placeholder} aria-invalid={bad} value={linkValue(link)} onChange={(e) => onChange(makeLink(kind, e.target.value))} />
      {bad && <span className="field-error" data-testid={`button-address-error-${index}`}>{spec.hint}</span>}
    </label>
  );
}

function ButtonRow({ block, index, link, auto, choices, edits, open, onToggle, onRemove }: RowProps) {
  const label = block.labels[index] ?? '';
  const where = destinationOf(link, auto, { pages: new Map(choices.pages.map((p) => [p.id, p.title])), sections: new Map(choices.sections.map((s) => [s.id, s.name])) });
  const least = block.kind === 'buttons' ? 1 : 0;
  const long = fitsLabel(label.trim()) ? undefined : `Too long for one line: shows as "${shortLabel(label.trim())}".`;
  return (
    <ItemRow
      testId={`button-row-${index}`} summaryTestId={`button-summary-${index}`} title={label} placeholder={`Button ${index + 1}`}
      detail={<>→ <span data-testid={`button-to-${index}`}>{where.text}</span></>} warn={where.warn ?? long} open={open} onToggle={onToggle}
      actions={<ItemAction icon="close" label={`Remove button ${index + 1}${label ? ` (${label})` : ''}`} testId={`button-remove-${index}`} disabled={block.labels.length <= least} onClick={onRemove} />}
    >
      <label className="field-label">Label
        <input className="input" aria-label={`Button ${index + 1} label`} aria-invalid={long !== undefined} data-testid={`button-label-${index}`} value={label} onChange={(e) => edits.type(setLabel(block, index, e.target.value))} />
        {long && <span className="field-error" data-testid={`button-label-hint-${index}`}>{long}</span>}
      </label>
      <LinkSelect link={link} index={index} auto={auto} choices={choices} onChange={(next) => edits.choose(setLink(block, index, next))} />
      {link && <AddressInput link={link} index={index} onChange={(next) => edits.type(setLink(block, index, next))} />}
    </ItemRow>
  );
}

interface RowProps {
  block: LinkBlock;
  index: number;
  link: ButtonLink | null;
  auto: string;
  choices: LinkChoices;
  edits: ButtonEdits;
  open: boolean;
  onToggle(): void;
  onRemove(): void;
}

export function ButtonsField({ block, choices, edits }: { block: LinkBlock; choices: LinkChoices; edits: ButtonEdits }) {
  const links = linksOf(block);
  const auto = choices.automatic.get(block.id) ?? [];
  const open = useOpenItem<number>(block.id);
  const full = block.labels.length >= MAX_BUTTONS;
  const add = (): void => {
    edits.choose(addButton(block, `Button ${block.labels.length + 1}`));
    open.show(block.labels.length);
  };
  return (
    <fieldset className="fieldset item-fieldset" data-testid="buttons-field">
      <legend>Buttons</legend>
      <ul className="item-list">
        {block.labels.map((_, i) => (
          <ButtonRow
            key={i} block={block} index={i} link={links[i] ?? null} auto={auto[i] ?? 'Nowhere'} choices={choices} edits={edits} open={open.open === i}
            onToggle={() => open.toggle(i)}
            onRemove={() => {
              edits.choose(removeButton(block, i));
              open.show(afterRemove(open.open, i));
            }}
          />
        ))}
      </ul>
      <ItemAdd>
        <button type="button" className="btn" data-testid="button-add" disabled={full} onClick={add}><Icon name="plus" size={14} />Add button</button>
        {full && <span className="hint" data-testid="button-add-hint">{`At most ${MAX_BUTTONS} buttons.`}</span>}
      </ItemAdd>
    </fieldset>
  );
}
