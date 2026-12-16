/**
 * "Turn into…" (docs/editor/turn-into.md): a block rebuilt as another kind, keeping what it says. Its texts are
 * read by role (convertPick.ts) and handed to the new kind's fields (convertBuild.ts); entries become entries
 * (list items, buttons, links, steps, form fields, banner messages). The id stays, and so do the width limits
 * and layout preferences wherever the new kind has them. `losses` says, in plain words, what will not survive.
 */
import { buildFrom, blockOfKind } from './convertBuild';
import { clean, isBlank, picker, ROLES, type Content, type Taken } from './convertPick';
import type { DocBlock } from './doc';
import { withoutUndefined } from './edits';
import { entryLabel } from './formLogic';
import type { AddKind } from './labels';

export interface Conversion {
  block: DocBlock;
  /** What the conversion removes, one plain sentence each; empty when nothing is lost. */
  losses: string[];
}

/** The palette kind a block is. */
export function addKindOf(block: DocBlock): AddKind {
  if (block.kind === 'heading') return block.level === 1 ? 'h1' : block.level === 2 ? 'h2' : 'h3';
  if (block.kind === 'list') return block.style;
  return block.kind;
}

const lines = (values: readonly (string | undefined)[]): string[] => values.map(clean).filter((v): v is string => v !== undefined);

/** A block's texts by role (see Content). */
export function contentOf(block: DocBlock): Content {
  switch (block.kind) {
    case 'text': return { body: clean(block.text), lines: [] };
    case 'heading': return { title: clean(block.text), lines: [] };
    case 'image': return { body: clean(block.alt) ?? clean(block.caption), lines: [] };
    case 'list': return { lines: lines(block.items) };
    case 'quote': return { body: clean(block.text), note: clean(block.cite), lines: [] };
    case 'qa': return { title: clean(block.question), body: clean(block.answer), lines: [] };
    case 'divider': return { lines: [] };
    case 'buttons': return { lines: lines(block.labels) };
    case 'menu': return { title: clean(block.brand), lines: lines(block.links) };
    case 'card': return { title: clean(block.title), body: clean(block.text), lines: [] };
    case 'number': return { title: clean(block.value), body: clean(block.label), lines: [] };
    case 'price': return { title: clean(block.plan), lines: lines(block.features) };
    case 'chart': return { title: clean(block.title), lines: lines(block.bars.map((bar) => bar.label)) };
    case 'rating': return { title: clean(block.question), lines: [] };
    case 'steps': return { title: clean(block.title), lines: lines(block.steps) };
    case 'form': return { title: clean(block.title), lines: lines(block.fields.map(entryLabel)) };
    case 'footer': return { body: clean(block.text), lines: lines(block.links) };
    case 'banner': return { lines: lines(block.items) };
    case 'hero': return { title: clean(block.title), body: clean(block.text), lines: lines(block.labels) };
  }
}

const QUOTE_CHARS = 24;

function quoted(text: string): string {
  return `"${text.length > QUOTE_CHARS ? `${text.slice(0, QUOTE_CHARS - 1)}…` : text}"`;
}

/** What only the old kind can hold: a picture, bar values, a price, a submit button. */
function kindLosses(block: DocBlock): string[] {
  if (block.kind === 'image') return block.src === '' ? [] : ['Picture will be removed'];
  if (block.kind === 'chart') return ['Bar values will be removed'];
  if (block.kind === 'price') return clean(block.amount) === undefined ? [] : [`The price ${quoted(block.amount)} will be removed`];
  if (block.kind === 'form') return clean(block.submit) === undefined ? [] : [`The ${quoted(block.submit)} button will be removed`];
  return [];
}

function lineLosses(content: Content, taken: Taken): string[] {
  const total = content.lines.length;
  if (total === 0 || taken.lines >= total) return [];
  if (taken.lines === 0) return [total === 1 ? 'Its one line will be removed' : `Its ${total} lines will be removed`];
  if (taken.prefix) return [taken.lines === 1 ? 'Only the first line is kept' : `Only the first ${taken.lines} lines are kept`];
  return [`Only ${taken.lines} of ${total} lines are kept (the others are too long)`];
}

function textLosses(content: Content, taken: Taken): string[] {
  return ROLES.flatMap((role) => {
    const text = content[role];
    if (text === undefined || taken.roles.has(role)) return [];
    return [taken.partial.has(role) ? `Part of ${quoted(text)} will be removed` : `${quoted(text)} will be removed`];
  });
}

const hasWidths = (block: DocBlock) => block.kind === 'text' || block.kind === 'image';

/** Copies the width limits and layout preferences that the new kind can hold too. */
function keepSettings(from: DocBlock, to: DocBlock): { block: DocBlock; losses: string[] } {
  const losses: string[] = [];
  const widths = hasWidths(from) ? { minWidth: from.minWidth, maxWidth: from.maxWidth } : {};
  const hints = from.kind === 'heading' ? {} : { beside: from.beside, span: from.span };
  const anyWidth = widths.minWidth !== undefined || widths.maxWidth !== undefined;
  if (anyWidth && !hasWidths(to)) losses.push('Width limits will be removed');
  if ((hints.beside !== undefined || hints.span !== undefined) && to.kind === 'heading') losses.push('Layout preferences will be removed');
  const kept = { ...(hasWidths(to) ? widths : {}), ...(to.kind === 'heading' ? {} : hints) };
  return { block: withoutUndefined({ ...to, ...kept } as DocBlock), losses };
}

/** `block` as a `target` block, with what it loses. Turning a block into its own kind changes nothing. */
export function convertBlock(block: DocBlock, target: AddKind): Conversion {
  if (addKindOf(block) === target) return { block, losses: [] };
  const content = contentOf(block);
  const pick = picker(content);
  const built = isBlank(content) ? blockOfKind(block.id, target) : buildFrom(pick, block.id, target);
  const settings = keepSettings(block, built);
  const lost = isBlank(content) ? [] : [...textLosses(content, pick.taken), ...lineLosses(content, pick.taken)];
  return { block: settings.block, losses: [...kindLosses(block), ...lost, ...settings.losses] };
}
