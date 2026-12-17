/**
 * The per-width rules of a centred row (SPEC 2.8, 6.5): dead.centre and align.needless. A centred row skips
 * dead.slack; these say when centring left too much space, and when the row did not need it.
 */
import type { Emit, RowState } from './geometry';

/** What a box's slack is judged by: its content height's state at this width (SPEC 6.5 dead.slack). */
interface Measured {
  need: unknown;
  lineHeight: number;
  last: { lines: number };
}

/** Height left below a text, heading or composite box's content, or undefined for images and unknown blocks. */
export function slackBelow(box: Measured, height: number): number | undefined {
  return box.need === undefined ? undefined : height - box.last.lines * box.lineHeight;
}

/** True when a box with content has more than `lines` of its lines empty below it (dead.slack, drawn from the top). */
export function isSlack(box: Measured, height: number, lines = 1): boolean {
  const slack = slackBelow(box, height);
  return slack !== undefined && slack > lines * box.lineHeight;
}

/** dead.centre and align.needless for a row with `align`, once its boxes are measured at this width. */
export function checkCentred(state: RowState, height: number, emit: Emit): void {
  const first = state.row.boxes[0]?.block;
  const hasImage = state.boxes.some((box) => box.block?.kind === 'image');
  if (!hasImage && state.boxes.every((box) => isSlack(box, height))) {
    emit('dead.centre', first, `every box has more than one line of space in the ${height} px centred row`);
  }
  if (state.baselinesAgree && !state.boxes.some((box) => isSlack(box, height))) {
    emit('align.needless', first, `the ${height} px row passes align.firstBaseline and dead.slack drawn from the top`);
  }
}
