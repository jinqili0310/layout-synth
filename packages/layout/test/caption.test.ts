/** Image captions (SPEC 2.2, 3.4): the box holds the picture and the caption's lines, broken at the box width. */
import { describe, expect, it } from 'vitest';
import { boxWidth, countLines, measureText, solveAt, validatePage, type Block, type LayoutPage } from '../src/index';

const IMAGE: Block = { id: 'i', kind: 'image', src: 'i.jpg', aspect: [4, 3] };
const LONG = 'Our single origin beans from the hills of Huila, roasted on Tuesday and posted the same day to your door';
const WIDTHS = [320, 390, 768, 1024, 1440, 2560];

function page(blocks: Block[]): LayoutPage {
  return { format: 'layout-page/1', heuristic: { kind: 'golden' }, blocks };
}

/** The image box at w: its row height, its box width and the tier's caption step. */
function imageAt(input: LayoutPage, w: number): { height: number; width: number; size: number; lineHeight: number } {
  const solution = solveAt(input, w);
  const row = solution.rows.find((r) => r.boxes.some((b) => b.block === 'i'));
  const box = row?.boxes.find((b) => b.block === 'i');
  if (!row || !box) throw new Error(`no image at ${w}`);
  const { tier } = solution.frame;
  return { height: row.height, width: boxWidth(solution.frame, box.col, box.span), size: tier.textSize, lineHeight: tier.textLineHeight };
}

describe('image captions', () => {
  it('adds the caption lines at the box width to the picture height, and keeps the same picture', () => {
    for (const caption of ['Hills at dusk', LONG]) {
      for (const w of WIDTHS) {
        const plain = imageAt(page([IMAGE]), w);
        const captioned = imageAt(page([{ ...IMAGE, caption }]), w);
        const lines = countLines(measureText(caption), captioned.size, captioned.width).lines;
        expect(captioned.width).toBe(plain.width);
        expect(captioned.height - plain.height, `${caption.length} chars at ${w}`).toBe(lines * captioned.lineHeight);
      }
    }
  });

  it('wraps a long caption onto more lines on a phone than on a desktop', () => {
    const input = page([{ ...IMAGE, caption: LONG }]);
    const extra = (w: number) => imageAt(input, w).height - imageAt(page([IMAGE]), w).height;
    expect(extra(320)).toBeGreaterThan(extra(1440));
  });

  it('rejects a caption over the character limit, a too-wide word and a malformed one', () => {
    const rules = (caption: string) => validatePage(page([{ ...IMAGE, caption }])).map((i) => i.rule);
    expect(rules('Hills at dusk')).toEqual([]);
    expect(rules(`${'word '.repeat(40)}x`)).toEqual(['caption.length']);
    expect(rules('W'.repeat(12))).toEqual(['caption.word-width']);
    expect(rules('two  spaces')).toEqual(['caption.words']);
  });
});
