/** The site's "Back to top" setting (model/backToTop.ts): off, or a round icon or the icon and "Top", in a bottom corner. */
import { cornerOf, withBackToTop, type BackToTop, type BackToTopCorner } from '../model/backToTop';
import type { Site } from '../model/site';

export interface BackToTopFieldsProps {
  site: Site;
  onSite(update: (site: Site) => Site): void;
}

type Choice = 'off' | BackToTop['style'];

function chosen(choice: Choice, corner: BackToTopCorner): BackToTop | undefined {
  if (choice === 'off') return undefined;
  return corner === 'left' ? { style: choice, corner } : { style: choice };
}

export function BackToTopFields({ site, onSite }: BackToTopFieldsProps) {
  const setting = site.backToTop;
  const corner = setting ? cornerOf(setting) : 'right';
  const set = (choice: Choice, at: BackToTopCorner): void => onSite((s) => withBackToTop(s, chosen(choice, at)));
  return (
    <fieldset className="fieldset" data-testid="site-back-to-top-fields">
      <legend>Back to top</legend>
      <label className="field-label">
        Button
        <select className="input" data-testid="site-back-to-top" value={setting?.style ?? 'off'} onChange={(e) => set(e.target.value as Choice, corner)}>
          <option value="off">Off</option>
          <option value="icon">On: a round icon button</option>
          <option value="label">On: an icon and &ldquo;Top&rdquo;</option>
        </select>
      </label>
      {setting && (
        <div className="check-row" role="radiogroup" aria-label="Corner" data-testid="site-back-to-top-corner">
          {(['right', 'left'] as const).map((at) => (
            <label key={at} className="check-row">
              <input type="radio" name="back-to-top-corner" value={at} data-testid={`site-back-to-top-${at}`} checked={corner === at} onChange={() => set(setting.style, at)} />
              {at === 'right' ? 'Bottom right' : 'Bottom left'}
            </label>
          ))}
        </div>
      )}
      {setting && <span className="hint">Shows in Preview and Download once a visitor scrolls past one screen.</span>}
    </fieldset>
  );
}
