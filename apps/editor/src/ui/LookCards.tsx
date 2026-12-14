/**
 * The Style tab's Look cards (docs/editor/themes.md): one card per theme pack, drawn in the pack's own colours with
 * its swatches. Choosing a card recolours the page; nothing else about the page changes.
 */
import { PACKS, schemeColours, type Pack } from '../theme/packs';

export interface LookCardsProps {
  packId: string;
  onPack(id: string): void;
}

const SWATCH_ROLES = ['background', 'soft', 'title', 'accent', 'inverse'] as const;

function LookCard({ pack, on, onPack }: { pack: Pack; on: boolean; onPack(id: string): void }) {
  const c = schemeColours(pack, 'background');
  return (
    <button
      type="button" role="radio" aria-checked={on} data-testid={`look-${pack.id}`} className={on ? 'look on' : 'look'}
      title={pack.description} onClick={() => onPack(pack.id)}
    >
      <span className="look-sample" style={{ background: c.bg, color: c.title, borderColor: c.line }} aria-hidden="true">
        <span className="look-aa">Aa</span>
        <span className="look-bar" style={{ background: c.accent }} />
      </span>
      <span className="look-name">{pack.name}</span>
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
      <p className="section-help">A colour pack. The page, its sections and its pictures use only the pack's colours.</p>
      <div className="looks" role="radiogroup" aria-label="Look" data-testid="looks">
        {PACKS.map((pack) => <LookCard key={pack.id} pack={pack} on={pack.id === packId} onPack={onPack} />)}
      </div>
    </section>
  );
}
