/**
 * A placeholder picture as markup for one image block, in the palette of its section (docs/editor/themes.md). The
 * editor and the downloaded page's runtime both draw pictures with this, so they are byte-identical.
 */
import { parsePictureSrc, pictureSvg, type PicturePalette } from './pictures';

/** The SVG for a `picture:` src, tagged with its section colour, or undefined for any other src. */
export function pictureMarkup(src: string, aspect: readonly [number, number], palette: PicturePalette, tone: string): string | undefined {
  const picture = parsePictureSrc(src);
  if (!picture) return undefined;
  return pictureSvg(picture.scene, picture.seed, aspect, palette).replace('<svg ', `<svg data-tone="${tone}" `);
}
