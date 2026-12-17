/** The Block tab's caption of an image (SPEC 2.2): a switch to add or remove it, and its words. */
import type { DocImage } from '../model/doc';
import { finishCaption, hasCaption, withCaption } from '../model/captions';
import { LIMITS } from '../model/limits';

export function CaptionField({ block, onChange }: { block: DocImage; onChange(block: DocImage): void }) {
  const on = hasCaption(block);
  const length = block.caption?.length ?? 0;
  const limit = LIMITS.image.captionChars;
  return (
    <div className="caption-field">
      <label className="field-row small">
        <span className="grow">Caption</span>
        <input type="checkbox" role="switch" data-testid="image-caption-toggle" aria-checked={on} checked={on} onChange={(e) => onChange(withCaption(block, e.target.checked ? '' : undefined))} />
      </label>
      {on && (
        <div className="field-row">
          <textarea
            className="input grow"
            rows={2}
            placeholder="Words under the picture"
            aria-label="Caption"
            data-testid="image-caption"
            value={block.caption ?? ''}
            onChange={(e) => onChange(withCaption(block, e.target.value))}
            onBlur={() => {
              const finished = finishCaption(block);
              if (finished !== block) onChange(finished);
            }}
          />
        </div>
      )}
      {on && length > limit && <div className="hint" data-testid="image-caption-count">{`${length} of ${limit} characters`}</div>}
    </div>
  );
}
