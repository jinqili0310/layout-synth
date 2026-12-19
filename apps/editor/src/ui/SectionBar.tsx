/** The floating bar over the page: the selected section's colour, and "Try another layout", which opens the picker. */
import type { RefObject } from 'react';
import type { SectionTone } from '../model/doc';
import { SECTION_TONES } from '../model/sections';
import { schemeColours, type Pack } from '../theme/packs';
import { Icon } from './icons';

export interface SectionBarProps {
  /** The section's name, as the outline shows it. */
  name: string;
  tone: SectionTone;
  pack: Pack;
  canTry: boolean;
  /** The picker is open; focus comes back to the button when it closes. */
  picking: boolean;
  opener: RefObject<HTMLButtonElement | null>;
  onTone(tone: SectionTone): void;
  onAnother(): void;
}

/** The swatch names: role names of the pack, never colour names, since the colours change with the pack. */
export function toneLabel(tone: SectionTone, pack: Pack): string {
  if (tone === 'inverse') return pack.dark ? 'Inverse (light)' : 'Inverse (dark)';
  return { background: 'Page background', soft: 'Soft', accent: 'Accent' }[tone];
}

export function SectionBar({ name, tone, pack, canTry, picking, opener, onTone, onAnother }: SectionBarProps) {
  return (
    <div className="section-bar" data-testid="section-bar" data-tip={`Section · ${name}`}>
      <span className="section-label" data-testid="section-bar-name">{`Section · ${name}`}</span>
      <div className="swatches" role="radiogroup" aria-label="Section colour">
        {SECTION_TONES.map((t) => (
          <button
            key={t} type="button" role="radio" aria-checked={t === tone} aria-label={toneLabel(t, pack)} data-tip={toneLabel(t, pack)}
            className={t === tone ? `swatch swatch-${t} on` : `swatch swatch-${t}`} data-testid={`swatch-${t}`} onClick={() => onTone(t)}
            style={{ background: schemeColours(pack, t).bg }}
          />
        ))}
      </div>
      <span className="section-sep" />
      <button ref={opener} type="button" className="btn ghost" data-testid="try-another" aria-label="Try another layout" aria-haspopup="dialog" aria-expanded={picking} data-tip="Try another layout" disabled={!canTry} onClick={onAnother}>
        <Icon name="shuffle" size={14} /><span className="try-label">Try another layout</span>
      </button>
    </div>
  );
}
