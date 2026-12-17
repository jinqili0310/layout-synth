/**
 * An image's optional caption (SPEC 2.2): absent by default, so an image without one keeps its bytes. Adding it
 * starts it empty (on the canvas a placeholder, on the page nothing); finishing with no words removes it again.
 */
import type { DocImage } from './doc';
import { withoutUndefined } from './edits';
import { normalizeText } from './normalize';

export const hasCaption = (block: DocImage): boolean => block.caption !== undefined;

/** The image with its caption set to `text`, or without one for undefined. */
export function withCaption(block: DocImage, text: string | undefined): DocImage {
  return withoutUndefined({ ...block, caption: text });
}

/** The image once its caption is no longer being written: an empty caption is removed; else the block itself. */
export function finishCaption(block: DocImage): DocImage {
  return block.caption !== undefined && normalizeText(block.caption) === '' ? withCaption(block, undefined) : block;
}
