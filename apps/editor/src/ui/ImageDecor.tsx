/**
 * An image's composition choices (SPEC 2.8): whether it runs to the page edge and whether one edge is cut on a
 * slant. "Page" leaves the choice to the page's composition (both on in Daring). Bleeding asks for the full
 * width (span 12), since a picture only bleeds where it touches the content's outer columns.
 */
import type { DocImage } from '../model/doc';
import { withoutUndefined } from '../model/edits';
import { SPAN_COLUMNS } from '../model/hints';

type Choice = 'page' | 'on' | 'off';

const CHOICES: readonly { key: Choice; label: string }[] = [{ key: 'page', label: 'Page' }, { key: 'on', label: 'On' }, { key: 'off', label: 'Off' }];

const choiceOf = (value: boolean | undefined): Choice => (value === undefined ? 'page' : value ? 'on' : 'off');
const valueOf = (choice: Choice): boolean | undefined => (choice === 'page' ? undefined : choice === 'on');

export function withBleed(block: DocImage, choice: Choice): DocImage {
  const bleed = valueOf(choice);
  const span = bleed === true ? SPAN_COLUMNS : block.bleed === true && block.span === SPAN_COLUMNS ? undefined : block.span;
  return withoutUndefined({ ...block, bleed, span });
}

function Row({ label, name, value, onPick }: { label: string; name: string; value: Choice; onPick(choice: Choice): void }) {
  return (
    <div className="field-row small">
      <span className="grow">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {CHOICES.map((c) => (
          <button key={c.key} type="button" role="radio" aria-checked={c.key === value} data-testid={`${name}-${c.key}`} className={c.key === value ? 'seg on' : 'seg'} onClick={() => onPick(c.key)}>
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ImageDecor({ block, onChange }: { block: DocImage; onChange(block: DocImage): void }) {
  return (
    <>
      <Row label="Run to the page edge" name="image-bleed" value={choiceOf(block.bleed)} onPick={(c) => onChange(withBleed(block, c))} />
      <Row label="Slanted edge" name="image-slant" value={choiceOf(block.slant)} onPick={(c) => onChange(withoutUndefined({ ...block, slant: valueOf(c) }))} />
    </>
  );
}
