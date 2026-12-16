/**
 * "Your colour" (docs/editor/themes.md, R38): the Look card that derives a pack from one picked colour, and its
 * controls: a native colour input or a typed hex, a light or dark base, and one of the bundled font pairings. Every
 * change is one pack id, so one undo step; the pick seeds the theme and never paints an element itself.
 */
import { useEffect, useRef, useState } from 'react';
import { customId, customResult, readCustomId, type Base, type CustomPick } from '../theme/customPack';
import { cssFamily, fontName } from '../theme/fonts';
import { PACKS, schemeColours, type Pack } from '../theme/packs';

const SWATCH_ROLES = ['background', 'soft', 'title', 'accent', 'inverse'] as const;

/** The pick a click on the card starts from: the current Look's accent, base and font pairing. */
export function startPick(pack: Pack): CustomPick {
  return readCustomId(pack.id) ?? { hex: pack.roles.accent ?? '#2563eb', base: pack.dark ? 'dark' : 'light', fonts: pack.id };
}

function pairingName(pack: Pack): string {
  const { display, body } = pack.fonts;
  return display === body ? fontName(display) : `${fontName(display)} · ${fontName(body)}`;
}

export function CustomCard({ current, onPack }: { current: Pack; onPack(id: string): void }) {
  const pick = readCustomId(current.id);
  const shown = pick ? current : (customResult(customId(startPick(current)))?.pack ?? current);
  const c = schemeColours(shown, 'background');
  return (
    <button
      type="button" role="radio" aria-checked={Boolean(pick)} data-testid="look-custom" className={pick ? 'look on' : 'look'}
      title="Pick any colour; the whole Look is derived from it" onClick={() => { if (!pick) onPack(shown.id); }}
    >
      <span className="look-sample" style={{ background: c.bg, color: c.title, borderColor: c.line }} aria-hidden="true">
        <span className="look-aa" style={{ fontFamily: `'${cssFamily(shown.fonts.display)}'` }}>Aa</span>
        <span className="look-body" style={{ fontFamily: `'${cssFamily(shown.fonts.body)}'` }}>Text</span>
        <span className="look-bar" style={{ background: c.accent }} />
      </span>
      <span className="look-name">Your colour</span>
      <span className="look-fonts" data-testid="look-fonts-custom" title={pairingName(shown)}>{pairingName(shown)}</span>
      <span className="look-swatches" aria-hidden="true">
        {SWATCH_ROLES.map((role) => <i key={role} style={{ background: shown.roles[role] }} />)}
      </span>
    </button>
  );
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `#rrggbb` of a typed `#rgb`/`#rrggbb` (with or without `#`), or undefined. */
export function typedHex(value: string): string | undefined {
  const m = HEX.exec(value.trim());
  if (!m?.[1]) return undefined;
  const h = m[1].length === 3 ? [...m[1]].map((ch) => ch + ch).join('') : m[1];
  return `#${h.toLowerCase()}`;
}

function HexField({ hex, onHex }: { hex: string; onHex(hex: string): void }) {
  const [text, setText] = useState(hex);
  useEffect(() => setText(hex), [hex]);
  const bad = typedHex(text) === undefined;
  const commit = () => {
    const next = typedHex(text);
    if (next && next !== hex) onHex(next);
    else if (!next) setText(hex);
  };
  return (
    <input
      className={bad ? 'custom-hex bad' : 'custom-hex'} data-testid="custom-hex" aria-label="Colour as hex" value={text} spellCheck={false}
      onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
    />
  );
}

/** The native picker commits on `change` (when the picker closes), not on every `input`, so a pick is one undo step. */
function ColourInput({ hex, onHex }: { hex: string; onHex(hex: string): void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = ref.current;
    if (!input) return undefined;
    input.value = hex;
    const commit = () => { const next = typedHex(input.value); if (next && next !== hex) onHex(next); };
    input.addEventListener('change', commit);
    return () => input.removeEventListener('change', commit);
  }, [hex, onHex]);
  return <input ref={ref} type="color" className="custom-swatch" data-testid="custom-colour" aria-label="Pick a colour" defaultValue={hex} />;
}

export function CustomControls({ id, onPack }: { id: string; onPack(id: string): void }) {
  const pick = readCustomId(id);
  const result = customResult(id);
  if (!pick || !result) return null;
  const set = (next: Partial<CustomPick>) => onPack(customId({ ...pick, ...next }));
  const bases: readonly Base[] = ['light', 'dark'];
  return (
    <div className="custom-look" data-testid="custom-look">
      <div className="custom-row">
        <ColourInput hex={pick.hex} onHex={(hex) => set({ hex })} />
        <HexField hex={pick.hex} onHex={(hex) => set({ hex })} />
        <div className="segmented custom-base" role="radiogroup" aria-label="Base">
          {bases.map((b) => (
            <button key={b} type="button" role="radio" aria-checked={b === pick.base} data-testid={`custom-base-${b}`} className={b === pick.base ? 'seg on' : 'seg'} onClick={() => set({ base: b })}>
              {b === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      </div>
      <label className="custom-fonts">
        <span>Fonts</span>
        <select data-testid="custom-fonts" value={pick.fonts} onChange={(e) => set({ fonts: e.target.value })}>
          {PACKS.map((p) => <option key={p.id} value={p.id}>{pairingName(p)}</option>)}
        </select>
      </label>
      {result.adjusted && (
        <p className="custom-note" data-testid="custom-note">
          Adjusted for readability: {result.adjusted.from} → {result.adjusted.to}
        </p>
      )}
    </div>
  );
}
