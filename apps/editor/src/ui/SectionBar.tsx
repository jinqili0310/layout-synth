/** The floating bar over the page: the selected section's colour, and "Try another layout". */
import type { SectionTone } from '../model/doc';
import { SECTION_TONES } from '../model/sections';
import { Icon } from './icons';

export interface SectionBarProps {
  tone: SectionTone;
  canTry: boolean;
  onTone(tone: SectionTone): void;
  onAnother(): void;
}

const TONE_LABEL: Readonly<Record<SectionTone, string>> = { white: 'White', grey: 'Light grey', dark: 'Black', accent: 'Orange' };

export function SectionBar({ tone, canTry, onTone, onAnother }: SectionBarProps) {
  return (
    <div className="section-bar" data-testid="section-bar">
      <span className="section-label">Section</span>
      <div className="swatches" role="radiogroup" aria-label="Section colour">
        {SECTION_TONES.map((t) => (
          <button
            key={t} type="button" role="radio" aria-checked={t === tone} aria-label={TONE_LABEL[t]} title={TONE_LABEL[t]}
            className={t === tone ? `swatch swatch-${t} on` : `swatch swatch-${t}`} data-testid={`swatch-${t}`} onClick={() => onTone(t)}
          />
        ))}
      </div>
      <span className="section-sep" />
      <button type="button" className="btn ghost" data-testid="try-another" disabled={!canTry} onClick={onAnother}>
        <Icon name="shuffle" size={14} />Try another layout
      </button>
    </div>
  );
}
