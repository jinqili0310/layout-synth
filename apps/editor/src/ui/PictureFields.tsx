/**
 * Placeholder picture controls of an image block (docs/editor/themes.md): Shuffle for another seed, and the shape,
 * from portrait to panorama within SPEC 2.4. The picture is drawn in its section's colours.
 */
import type { DocImage } from '../model/doc';
import { withoutUndefined } from '../model/edits';
import { aspectProblem, defaultCropTolerance, type Aspect } from '../model/images';
import { parsePictureSrc, pictureFor, pictureSrc, shuffled } from '../theme/pictures';

/** Shapes offered for a placeholder picture; only those that pass aspectProblem (SPEC 2.4) are offered. */
const SHAPES: readonly { label: string; aspect: Aspect }[] = [
  { label: 'Portrait 2:3', aspect: [2, 3] },
  { label: 'Square 1:1', aspect: [1, 1] },
  { label: 'Photo 4:3', aspect: [4, 3] },
  { label: 'Photo 3:2', aspect: [3, 2] },
  { label: 'Wide 16:9', aspect: [16, 9] },
  { label: 'Cinema 21:9', aspect: [21, 9] },
  { label: 'Panorama 4:1', aspect: [4, 1] },
];

export const PICTURE_SHAPES = SHAPES.filter((shape) => aspectProblem(shape.aspect) === undefined);

export interface PictureFieldsProps {
  block: DocImage;
  onChange(block: DocImage): void;
}

function withShape(block: DocImage, aspect: Aspect): DocImage {
  return withoutUndefined({ ...block, aspect, cropTolerance: defaultCropTolerance(aspect) });
}

export function PictureFields({ block, onChange }: PictureFieldsProps) {
  const picture = parsePictureSrc(block.src);
  if (!picture) {
    const next = pictureFor(block.id);
    return (
      <div className="field-row">
        <button type="button" className="btn" data-testid="picture-use" onClick={() => onChange({ ...block, src: pictureSrc(next.scene, next.seed) })}>
          Use a placeholder picture
        </button>
      </div>
    );
  }
  const shape = PICTURE_SHAPES.findIndex((s) => s.aspect[0] === block.aspect[0] && s.aspect[1] === block.aspect[1]);
  return (
    <div className="field-row">
      <span className="grow">{`Placeholder picture: ${picture.scene}`}</span>
      <select className="input" aria-label="Picture shape" data-testid="picture-shape" value={shape < 0 ? '' : String(shape)}
        onChange={(e) => {
          const chosen = PICTURE_SHAPES[Number(e.target.value)];
          if (chosen) onChange(withShape(block, chosen.aspect));
        }}
      >
        {shape < 0 && <option value="">{`${block.aspect[0]}:${block.aspect[1]}`}</option>}
        {PICTURE_SHAPES.map((s, i) => <option key={s.label} value={String(i)}>{s.label}</option>)}
      </select>
      <button type="button" className="btn" data-testid="picture-shuffle-block"
        onClick={() => {
          const next = shuffled(picture.scene, picture.seed);
          onChange({ ...block, src: pictureSrc(next.scene, next.seed) });
        }}
      >Shuffle</button>
    </div>
  );
}
