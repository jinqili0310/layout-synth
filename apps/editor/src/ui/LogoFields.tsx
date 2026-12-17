/**
 * The site's logo (model/logo.ts): its mark as the site shows it, an upload that replaces the initial everywhere,
 * removing it, and whether the menu bar shows the mark before the name. Each change is one undo step.
 */
import { useState } from 'react';
import { LOGO_ACCEPT, readLogoFile } from '../io/logoFile';
import { withLogoImage, withoutLogoImage, withTopLogo } from '../model/logo';
import { markInitial } from '../model/logoMarks';
import type { Site } from '../model/site';
import { cssFamily } from '../theme/fonts';
import { markColours } from '../theme/markColours';
import { schemeColours, type Pack } from '../theme/packs';

interface LogoFieldsProps {
  site: Site;
  pack: Pack;
  onSite(update: (site: Site) => Site, coalesce?: string): void;
}

function LogoPreview({ site, pack }: Pick<LogoFieldsProps, 'site' | 'pack'>) {
  const image = site.logo?.image;
  if (image) return <img className="logo-preview" data-testid="logo-preview" src={image.src} alt="Your logo" />;
  const { mark, onMark } = markColours(schemeColours(pack, 'background'));
  const style = { background: mark, color: onMark, fontFamily: `'${cssFamily(pack.fonts.display)}'` };
  return <span className="logo-preview logo-initial" data-testid="logo-preview" role="img" aria-label={`The initial ${markInitial(site.name)}`} style={style}>{markInitial(site.name)}</span>;
}

export function LogoFields({ site, pack, onSite }: LogoFieldsProps) {
  const [error, setError] = useState<string | undefined>();
  const upload = (file: File | undefined): void => {
    if (!file) return;
    setError(undefined);
    readLogoFile(file).then((image) => onSite((s) => withLogoImage(s, image)), (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  return (
    <fieldset className="fieldset" data-testid="logo-fields">
      <legend>Logo</legend>
      <div className="logo-row">
        <LogoPreview site={site} pack={pack} />
        <span className="hint">{site.logo?.image ? 'Your logo, on every page.' : 'Your name’s initial on a theme colour, until you upload a logo.'}</span>
      </div>
      <div className="field-stack">
        <div className="field-row">
          <label className="btn logo-upload">
            {site.logo?.image ? 'Replace logo' : 'Upload a logo'}
            <input
              type="file" className="visually-hidden" data-testid="logo-file" accept={LOGO_ACCEPT}
              onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }}
            />
          </label>
          {site.logo?.image && <button type="button" className="btn" data-testid="logo-remove" onClick={() => onSite(withoutLogoImage)}>Remove logo</button>}
        </div>
        <span className="hint">PNG, JPEG, WebP or SVG; kept in this browser only.</span>
        {error && <span className="hint warn" role="alert" data-testid="logo-error">{error}</span>}
      </div>
      <label className="check-row">
        <input type="checkbox" data-testid="logo-top" checked={site.logo?.top === true} onChange={(e) => onSite((s) => withTopLogo(s, e.target.checked))} />
        Show the logo in the menu bar
      </label>
    </fieldset>
  );
}
