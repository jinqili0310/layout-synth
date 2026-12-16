/**
 * Where the site's "Back to top" button will sit (export/topButton.ts), drawn on the canvas as a still marker in the
 * chosen bottom corner of the part of the page in view; Preview and Download give it its scrolling.
 */
import type { TierData } from '@layout-synth/layout';
import { BACK_TO_TOP_LABEL, cornerOf, topButtonMetrics, type BackToTop } from '../model/backToTop';
import { topButtonHtml, topButtonVars } from '../export/topButton';

export interface BackToTopMarkerProps {
  setting: BackToTop;
  tier: TierData;
  /** The bottom of the page in view, in page pixels from the top of the page. */
  bottom: number;
}

export function BackToTopMarker({ setting, tier, bottom }: BackToTopMarkerProps) {
  const m = topButtonMetrics(tier);
  const side = cornerOf(setting) === 'left' ? { left: m.inset } : { right: m.inset };
  const style = { ...topButtonVars(m), ...side, top: Math.max(m.inset, bottom - m.inset - m.height) };
  return (
    <div
      className="lp-top lp-top-marker lp-top-shown" data-testid="back-to-top-marker" data-theme-skip="editor" data-style={setting.style} data-corner={cornerOf(setting)}
      role="img" aria-label={`${BACK_TO_TOP_LABEL} button`} title="Back to top: it shows here in Preview and Download once a visitor scrolls past one screen"
      style={style} dangerouslySetInnerHTML={{ __html: topButtonHtml(setting) }}
    />
  );
}
