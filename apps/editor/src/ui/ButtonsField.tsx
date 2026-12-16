/**
 * The Block tab's buttons (docs/editor/buttons.md): per button its label, where it links to and that link's address,
 * remove, and "+ Button" up to three. Automatic keeps the guess the page makes from the label (export/targets.ts).
 */
import { addButton, addressProblem, linkKind, linksOf, linkValue, makeLink, MAX_BUTTONS, removeButton, setLabel, setLink, type ButtonLink, type LinkBlock, type LinkKind } from '../model/buttonLinks';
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

export function ButtonsField({ block, choices, edits }: { block: LinkBlock; choices: LinkChoices; edits: ButtonEdits }) {
  const links = linksOf(block);
  const auto = choices.automatic.get(block.id) ?? [];
  const least = block.kind === 'buttons' ? 1 : 0;
  return (
    <fieldset className="fieldset" data-testid="buttons-field">
      <legend>Buttons</legend>
      {block.labels.map((label, i) => {
        const link = links[i] ?? null;
        return (
          <div className="button-row" key={i} data-testid={`button-row-${i}`}>
            <div className="bar-row">
              <input className="input bar-label" aria-label={`Button ${i + 1} label`} data-testid={`button-label-${i}`} value={label} onChange={(e) => edits.type(setLabel(block, i, e.target.value))} />
              <button type="button" className="btn icon-btn" aria-label={`Remove button ${i + 1}`} data-testid={`button-remove-${i}`} disabled={block.labels.length <= least} onClick={() => edits.choose(removeButton(block, i))}>×</button>
            </div>
            <LinkSelect link={link} index={i} auto={auto[i] ?? 'Nowhere'} choices={choices} onChange={(next) => edits.choose(setLink(block, i, next))} />
            {link && <AddressInput link={link} index={i} onChange={(next) => edits.type(setLink(block, i, next))} />}
          </div>
        );
      })}
      <button type="button" className="btn" data-testid="button-add" disabled={block.labels.length >= MAX_BUTTONS} onClick={() => edits.choose(addButton(block, `Button ${block.labels.length + 1}`))}>+ Button</button>
    </fieldset>
  );
}
