/**
 * A real preview of a menu bar or footer arrangement (NavbarStyles.tsx, FooterStyles.tsx): the block drawn by the
 * same marks as the canvas, in the Look's colours and fonts, at a desktop width on a 12-column grid, scaled down to
 * its card's width (thumbWidth.ts) so it fills the card at every panel width and never runs past it.
 */
import { compositeNeed, compositeParts, type CompositeBlock, type PartGrid } from '@layout-synth/layout';
import { compositeMarks } from '../model/compositeMarks';
import { markStyle } from '../model/markHelpers';
import { packPageFonts } from '../theme/fonts';
import type { Pack } from '../theme/packs';
import { useThumbWidth } from './thumbWidth';

/** The preview's page: a desktop box on a 12-column grid, at the editor's body size, with a margin either side. */
const W = 1104;
const PAD = 24;
const GRID: PartGrid = { columns: 12, gutter: 24 };
const SIZE = 16;
const L = 24;

export interface ArrangementThumbProps {
  block: CompositeBlock;
  pack: Pack;
  /** The band's tone (lp-tone-*). */
  tone: string;
}

export function ArrangementThumb({ block, pack, tone }: ArrangementThumbProps) {
  const [ref, width] = useThumbWidth();
  const fonts = packPageFonts(pack);
  const height = compositeNeed(compositeParts(block, fonts.body, fonts.display), SIZE, L, W, GRID);
  const marks = compositeMarks(block, SIZE, L, W, height, fonts, { grid: GRID });
  const scale = width / (W + 2 * PAD);
  return (
    <span className="footer-thumb" ref={ref} style={{ height: Math.ceil(height * scale) }} aria-hidden="true">
      <span className="lp-page footer-thumb-page" data-theme={pack.id} style={{ width: W + 2 * PAD, height, transform: `scale(${scale})` }}>
        <span className={`footer-thumb-tone lp-tone-${tone}`}>
          <span className="footer-thumb-box" style={{ left: PAD, top: 0, width: W, height, fontSize: `${SIZE}px`, lineHeight: `${L}px` }}>
            {marks.map((m, i) => <span key={i} className={`lc ${m.cls}`} style={markStyle(m)}>{m.text}</span>)}
          </span>
        </span>
      </span>
    </span>
  );
}

/** A card's text: the arrangement's short name and the line that says what it does. */
export function ChoiceText({ name, note }: { name: string; note: string }) {
  return (
    <span className="style-text">
      <span className="style-name">{name}</span>
      <span className="style-note">{note}</span>
    </span>
  );
}
