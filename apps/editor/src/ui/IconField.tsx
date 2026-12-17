/**
 * A card's icon (SPEC 2.5 `card.icon`): None, or one of the bundled line drawings (theme/icons.ts), as a row of
 * radio buttons that each show the drawing. None takes the field away, so the card has no icon slot at all.
 */
import { CARD_ICONS, ICON_NAMES, ICON_PATHS } from '../theme/icons';

export interface IconFieldProps {
  value: string | undefined;
  onChange(icon: string | undefined): void;
}

function Drawing({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON_PATHS[name] ?? ''} />
    </svg>
  );
}

export function IconField({ value, onChange }: IconFieldProps) {
  const choices: (string | undefined)[] = [undefined, ...CARD_ICONS];
  return (
    <fieldset className="fieldset icon-field" data-testid="field-icon">
      <legend>Icon</legend>
      <div className="icon-choices" role="radiogroup" aria-label="Icon">
        {choices.map((name) => {
          const label = name === undefined ? 'None' : (ICON_NAMES[name] ?? name);
          return (
            <label key={name ?? 'none'} className={`icon-choice${value === name ? ' on' : ''}`} title={label}>
              <input type="radio" name="card-icon" className="visually-hidden" data-testid={`icon-${name ?? 'none'}`} aria-label={label} checked={value === name} onChange={() => onChange(name)} />
              {name === undefined ? <span className="icon-none">None</span> : <Drawing name={name} />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
