/**
 * The Style tab's Look cards (docs/editor/themes.md): one card per theme pack, drawn in the pack's own colours and
 * fonts, with its swatches and the names of its font pairing. Choosing a card recolours the page and sets its fonts;
 * the solver lays the page out again in the new fonts. The last card, "Your colour", derives a pack from a picked
 * colour (ui/CustomLook.tsx).
 */
import { cssFamily, fontName } from '../theme/fonts';
import { PACKS, packById, schemeColours, type Pack } from '../theme/packs';
import { CustomCard, CustomControls } from './CustomLook';

export interface LookCardsProps {
  packId: string;
  onPack(id: string): void;
}

const SWATCH_ROLES = ['background', 'soft', 'title', 'accent', 'inverse'] as const;

function LookCard({ pack, on, onPack }: { pack: Pack; on: boolean; onPack(id: string): void }) {
  const c = schemeColours(pack, 'background');
  const { display, body } = pack.fonts;
  const fonts = display === body ? fontName(display) : `${fontName(display)} · ${fontName(body)}`;
  return (
    <button
      type="button" role="radio" aria-checked={on} data-testid={`look-${pack.id}`} className={on ? 'look on' : 'look'}
      title={pack.description} onClick={() => onPack(pack.id)}
    >
      <span className="look-sample" style={{ background: c.bg, color: c.title, borderColor: c.line }} aria-hidden="true">
        <span className="look-aa" style={{ fontFamily: `'${cssFamily(display)}'` }}>Aa</span>
        <span className="look-body" style={{ fontFamily: `'${cssFamily(body)}'` }}>Text</span>
        <span className="look-bar" style={{ background: c.accent }} />
      </span>
      <span className="look-name">{pack.name}</span>
      <span className="look-fonts" data-testid={`look-fonts-${pack.id}`} title={fonts}>{fonts}</span>
      <span className="look-swatches" aria-hidden="true">
        {SWATCH_ROLES.map((role) => <i key={role} style={{ background: pack.roles[role] }} />)}
      </span>
    </button>
  );
}

export function LookCards({ packId, onPack }: LookCardsProps) {
  return (
    <section className="block-section">
      <h3 className="section-title">Look</h3>
      <p className="section-help">A colour pack and a font pairing. The page, its sections and its pictures use only the pack's colours; its headings and text use the pack's two fonts. Your colour derives a whole pack from one colour you pick.</p>
      <div className="looks" role="radiogroup" aria-label="Look" data-testid="looks">
        {PACKS.map((pack) => <LookCard key={pack.id} pack={pack} on={pack.id === packId} onPack={onPack} />)}
        <CustomCard current={packById(packId)} onPack={onPack} />
      </div>
      <CustomControls id={packId} onPack={onPack} />
    </section>
  );
}
