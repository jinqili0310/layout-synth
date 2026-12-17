/**
 * The Add tab's "Placeholder picture": a generated picture (theme/pictures.ts) in the current pack's colours, with
 * Shuffle to try another seed. Adding it adds an image block showing exactly the previewed picture.
 */
import { useState } from 'react';
import { picturePalette, type Pack } from '../theme/packs';
import { pictureMarkup } from '../theme/pictureMarkup';
import { pictureFor, pictureSrc, shuffled } from '../theme/pictures';

export interface PictureCardProps {
  pack: Pack;
  onAdd(src: string): void;
}

const PREVIEW_ASPECT: readonly [number, number] = [16, 9];

export function PictureCard({ pack, onAdd }: PictureCardProps) {
  const [picture, setPicture] = useState(() => pictureFor('placeholder picture'));
  const src = pictureSrc(picture.scene, picture.seed);
  const markup = pictureMarkup(src, PREVIEW_ASPECT, picturePalette(pack, 'background'), 'background') ?? '';
  return (
    <section className="palette-group picture-card" data-testid="picture-card">
      <h3 className="palette-title">Placeholder picture</h3>
      <button
        type="button" className="picture-preview" data-testid="picture-preview" data-src={src}
        aria-label={`Add a placeholder picture (${picture.scene})`} title="Add this picture at the blue line"
        onClick={() => onAdd(src)} dangerouslySetInnerHTML={{ __html: markup }}
      />
      <div className="field-row">
        <span className="muted grow">{`Drawn in the ${pack.name} colours`}</span>
        <button type="button" className="btn" data-testid="picture-shuffle" onClick={() => setPicture(shuffled(picture.scene, picture.seed))}>Shuffle</button>
        <button type="button" className="btn primary" data-testid="picture-add" onClick={() => onAdd(src)}>Add</button>
      </div>
    </section>
  );
}
