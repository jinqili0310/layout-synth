/** One palette entry as a tile: its glyph, name and one-line description, as the Add tab and "Turn into…" show it. */
import type { ButtonHTMLAttributes, Ref } from 'react';
import type { PaletteItem } from '../model/labels';

export interface PaletteTileProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  item: PaletteItem;
  /** A warning line under the description (what turning a block into this kind removes). */
  note?: string | undefined;
  ref?: Ref<HTMLButtonElement>;
}

export function PaletteTile({ item, note, className, ref, ...rest }: PaletteTileProps) {
  return (
    <button ref={ref} type="button" className={className === undefined ? 'palette-item' : `palette-item ${className}`} {...rest}>
      <span className="palette-glyph" aria-hidden="true">{item.glyph}</span>
      <span className="palette-text">
        <span className="palette-label">{item.label}</span>
        <span className="palette-desc">{item.description}</span>
        {note !== undefined && <span className="palette-note">{note}</span>}
      </span>
    </button>
  );
}
