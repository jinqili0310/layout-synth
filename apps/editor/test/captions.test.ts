/** Image captions in the editor (SPEC 2.2, 5.1): what goes on the page, and where the canvas draws them. */
import { countLines, createSolver, frameAt, measureText, pageFonts, presetFor, type Block } from '@layout-synth/layout';
import { verify } from '@layout-synth/layout-verify';
import { describe, expect, it } from 'vitest';
import { finishCaption, withCaption } from '../src/model/captions';
import { emptyDoc, type DocImage, type EditorDoc } from '../src/model/doc';
import { drawnRect, pictureHeight, placeLayout } from '../src/model/geometry';
import { LIMITS } from '../src/model/limits';
import { CAPTION_PLACEHOLDER, derivePage } from '../src/model/page';

const picture: DocImage = { id: 'pic', kind: 'image', src: 'https://example.com/a.jpg', aspect: [3, 2] };
const words = 'Morning light over the roastery yard, where the first beans of the season are spread out to rest';

function docWith(...blocks: EditorDoc['blocks']): EditorDoc {
  return { ...emptyDoc('p', 'Captions'), blocks: [{ id: 't', kind: 'text', text: 'Intro words for the page.' }, ...blocks] };
}

const imageOf = (blocks: readonly Block[]): Block | undefined => blocks.find((b) => b.id === 'pic');

describe('caption status', () => {
  it('leaves an image without a caption as it was', () => {
    const { page } = derivePage(docWith(picture));
    expect(imageOf(page.blocks)).toEqual(picture);
    expect(Object.keys(imageOf(page.blocks) ?? {})).not.toContain('caption');
  });

  it('puts a normalised caption on the page', () => {
    const { page, drawn, problems } = derivePage(docWith(withCaption(picture, '  Beans   drying ')));
    expect(imageOf(page.blocks)).toMatchObject({ caption: 'Beans drying' });
    expect(imageOf(drawn.blocks)).toMatchObject({ caption: 'Beans drying' });
    expect(problems.size).toBe(0);
  });

  it('keeps an empty caption off the page and draws a placeholder on the canvas', () => {
    const { page, drawn, captions } = derivePage(docWith(withCaption(picture, ' ')));
    expect(imageOf(page.blocks)).toEqual(picture);
    expect(imageOf(drawn.blocks)).toMatchObject({ caption: CAPTION_PLACEHOLDER });
    expect(captions.get('pic')).toBe('empty');
  });

  it('keeps an over-limit caption in the document, flags it, and lays the picture out without it', () => {
    const long = 'word '.repeat(LIMITS.image.captionChars).trim();
    const doc = docWith(withCaption(picture, long));
    const { page, captions, problems } = derivePage(doc);
    expect(imageOf(page.blocks)).toEqual(picture);
    expect(captions.get('pic')).toBe('problem');
    expect(problems.get('pic')?.message).toMatch(/^Caption too long/u);
    expect(doc.blocks[1]).toMatchObject({ caption: long });
    expect(verify(page, createSolver(page).layout()).violations).toEqual([]);
  });

  it('gives back the same image after adding and removing a caption', () => {
    const added = withCaption(picture, '');
    expect(finishCaption(added)).toEqual(picture);
    expect(withCaption(withCaption(picture, 'Some words'), undefined)).toEqual(picture);
    expect(finishCaption(withCaption(picture, 'Kept'))).toEqual(withCaption(picture, 'Kept'));
  });
});

describe('caption geometry', () => {
  const { page } = derivePage(docWith(withCaption(picture, words)));
  const layout = createSolver(page).layout();
  const blocks = new Map(page.blocks.map((b) => [b.id, b]));

  it('passes the verifier', () => {
    expect(verify(page, layout).violations).toEqual([]);
  });

  it.each([320, 390, 820, 1440, 2560])('puts the caption lines under the picture, inside the box, at %i px', (w) => {
    const box = placeLayout(layout, blocks, page, w).boxes.find((b) => b.id === 'pic');
    const tier = frameAt(presetFor(page.heuristic), w).tier;
    if (!box?.caption) throw new Error('no caption placed');
    const lines = countLines(measureText(words, pageFonts(undefined).body), tier.textSize, box.width).lines;
    expect(box.caption).toEqual({ height: lines * tier.textLineHeight, fontSize: tier.textSize, lineHeight: tier.textLineHeight });
    expect(pictureHeight(box)).toBe(box.height - box.caption.height);
    expect(pictureHeight(box)).toBeGreaterThan(0);
    expect(drawnRect(box).height).toBe(pictureHeight(box));
  });
});
