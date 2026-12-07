/**
 * A mixed page for the layout e2e scripts (e2e/layout-*.cjs): headings, paragraphs and images of several
 * shapes. Plain data in the page format of docs/layout/SPEC.md section 2; it imports neither the solver nor
 * the verifier, so both sides of a check can use it.
 */
export type HeuristicKey = 'golden' | 'minor-third' | 'major-third' | 'perfect-fourth' | 'augmented-fourth' | 'perfect-fifth';

type Block =
  | { id: string; kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { id: string; kind: 'text'; text: string; minWidth?: number; maxWidth?: number }
  | { id: string; kind: 'image'; src: string; alt: string; aspect: [number, number]; cropTolerance?: number };

export interface SamplePage {
  format: 'layout-page/1';
  heuristic: { kind: 'golden' } | { kind: 'modular'; ratio: Exclude<HeuristicKey, 'golden'> };
  blocks: Block[];
}

export const SAMPLE_BLOCKS: Block[] = [
  { id: 'title', kind: 'heading', level: 1, text: 'A neat page without writing CSS' },
  { id: 'intro', kind: 'text', text: 'Every block on this page is placed by the layout synthesizer. It picks the row breaks and the sizes by a minimum-cost search, the way a typesetter breaks a paragraph into lines, but for boxes.' },
  { id: 'hills', kind: 'image', src: 'hills.jpg', alt: 'Hills at dusk', aspect: [16, 9] },
  { id: 'rows', kind: 'text', text: 'Rows always fill their lane, every gap comes from one spacing scale, and every font size from one type scale.' },
  { id: 'side', kind: 'heading', level: 2, text: 'Pictures and words side by side' },
  { id: 'square', kind: 'image', src: 'square.jpg', alt: 'A square picture', aspect: [1, 1], cropTolerance: 20 },
  { id: 'wide', kind: 'text', text: 'On a wide screen a short paragraph can sit next to a picture. On a phone each block takes the whole width.' },
  { id: 'note', kind: 'text', text: 'Short notes pair up.', maxWidth: 720 },
  { id: 'photo', kind: 'image', src: 'photo.jpg', alt: 'A landscape photo', aspect: [3, 2] },
  { id: 'portrait', kind: 'image', src: 'portrait.jpg', alt: 'A portrait cropped to square', aspect: [3, 4], cropTolerance: 40 },
  { id: 'more', kind: 'heading', level: 3, text: 'Every width from 320 to 2560 pixels' },
  { id: 'close', kind: 'text', text: 'Drag the width from a small phone to a wide monitor and the same page stays aligned, without clipping, overlap or dead space.' },
];

export function samplePage(key: HeuristicKey = 'golden'): SamplePage {
  const heuristic: SamplePage['heuristic'] = key === 'golden' ? { kind: 'golden' } : { kind: 'modular', ratio: key };
  return { format: 'layout-page/1', heuristic, blocks: SAMPLE_BLOCKS.map((b) => ({ ...b })) };
}
