/**
 * Where a button goes when the merchant chooses it (docs/editor/buttons.md). A `buttons` or `hero` block may keep
 * `targets`, one entry per label by index; null (or no entry) is Automatic, the destination export/targets.ts
 * guesses from the label. The key is stored only once a link is chosen, so a page without one keeps its bytes.
 */
import type { DocComposite } from './compositeDoc';
import { normalizeText } from './normalize';

/** A page of the site, a section of this page (its first block), the cart, an email, a phone or a web address. */
export type ButtonLink = { page: string } | { anchor: string } | { action: 'add' } | { mail: string } | { tel: string } | { url: string };
export type LinkKind = 'page' | 'anchor' | 'add' | 'mail' | 'tel' | 'url';
export type LinkBlock = Extract<DocComposite, { kind: 'buttons' | 'hero' }>;

export const MAX_BUTTONS = 3;
const VALUE_KEYS = ['page', 'anchor', 'mail', 'tel', 'url'] as const;

export function hasButtonLinks(block: { kind: string } | undefined): block is LinkBlock {
  return block?.kind === 'buttons' || block?.kind === 'hero';
}

export function linkKind(link: ButtonLink): LinkKind {
  if ('action' in link) return 'add';
  return VALUE_KEYS.find((k) => k in link) ?? 'page';
}

/** The text of a link that holds one (a page id, a block id, an address); '' for Add to cart. */
export function linkValue(link: ButtonLink): string {
  return 'action' in link ? '' : Object.values(link)[0] ?? '';
}

export function makeLink(kind: LinkKind, value: string): ButtonLink {
  switch (kind) {
    case 'add': return { action: 'add' };
    case 'page': return { page: value };
    case 'anchor': return { anchor: value };
    case 'mail': return { mail: value };
    case 'tel': return { tel: value };
    case 'url': return { url: value };
  }
}

/** True for a stored value of the right shape (its address may still be invalid: that is flagged, not dropped). */
export function isButtonLink(value: unknown): value is ButtonLink {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  const [entry] = entries;
  if (entries.length !== 1 || !entry) return false;
  const [key, v] = entry;
  if (key === 'action') return v === 'add';
  return (VALUE_KEYS as readonly string[]).includes(key) && typeof v === 'string';
}

export function validMail(value: string): boolean {
  return value.length <= 254 && /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:.]+$/.test(value.trim());
}

/** A phone number: digits with optional +, spaces, dots, dashes and brackets; 5 to 15 digits. */
export function validTel(value: string): boolean {
  const digits = value.replace(/\D/g, '').length;
  return /^\+?[0-9 ().-]+$/.test(value.trim()) && digits >= 5 && digits <= 15;
}

export function validUrl(value: string): boolean {
  if (value.length > 2048) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && url.hostname.includes('.') && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Why an address cannot be used, or undefined when it can. */
export function addressProblem(link: ButtonLink): string | undefined {
  if ('mail' in link) return validMail(link.mail) ? undefined : 'Enter an email address, like hello@example.com.';
  if ('tel' in link) return validTel(link.tel) ? undefined : 'Enter a phone number, like +1 555 010 2030.';
  if ('url' in link) return validUrl(link.url) ? undefined : 'Enter a web address that starts with https://.';
  return undefined;
}

/** The address a valid email, phone or web link opens. */
export function addressHref(link: ButtonLink): string | undefined {
  if (addressProblem(link) !== undefined) return undefined;
  if ('mail' in link) return `mailto:${link.mail.trim()}`;
  if ('tel' in link) return `tel:${link.tel.replace(/[^0-9+]/g, '')}`;
  if ('url' in link) return new URL(link.url.trim()).href;
  return undefined;
}

/** Trailing Automatic entries dropped; undefined when nothing is chosen, so the key is left out. */
export function compactTargets(targets: readonly (ButtonLink | null | undefined)[]): (ButtonLink | null)[] | undefined {
  const out = targets.map((t) => t ?? null);
  while (out.length > 0 && out[out.length - 1] === null) out.pop();
  return out.length === 0 ? undefined : out;
}

/** A stored `targets` value made safe: wrong shapes become Automatic, entries past the labels are dropped. */
export function cleanTargets(value: unknown, labels: number): (ButtonLink | null)[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return compactTargets(value.slice(0, labels).map((t: unknown) => (isButtonLink(t) ? t : null)));
}

function withTargets(block: LinkBlock, targets: readonly (ButtonLink | null | undefined)[]): LinkBlock {
  const rest: Record<string, unknown> = { ...block };
  delete rest.targets;
  const clean = compactTargets(targets);
  return (clean ? { ...rest, targets: clean } : rest) as LinkBlock;
}

/** The chosen link of each label, Automatic as null. */
export function linksOf(block: LinkBlock): (ButtonLink | null)[] {
  return block.labels.map((_, i) => block.targets?.[i] ?? null);
}

export function setLink(block: LinkBlock, index: number, link: ButtonLink | null): LinkBlock {
  return withTargets(block, linksOf(block).map((t, i) => (i === index ? link : t)));
}

export function setLabel(block: LinkBlock, index: number, label: string): LinkBlock {
  return { ...block, labels: block.labels.map((l, i) => (i === index ? label : l)) };
}

export function removeButton(block: LinkBlock, index: number): LinkBlock {
  const labels = block.labels.filter((_, i) => i !== index);
  return withTargets({ ...block, labels }, linksOf(block).filter((_, i) => i !== index));
}

export function addButton(block: LinkBlock, label: string): LinkBlock {
  return block.labels.length >= MAX_BUTTONS ? block : { ...block, labels: [...block.labels, label] };
}

/** The index in the block's labels of each label the page lays out (an empty label is not laid out). */
export function laidOutIndices(block: LinkBlock): number[] {
  return block.labels.flatMap((label, i) => (normalizeText(label) === '' ? [] : [i]));
}

/** The chosen links lined up with the labels the page lays out, or undefined when none is chosen. */
export function layoutLinks(block: LinkBlock): (ButtonLink | null)[] | undefined {
  if (!block.targets) return undefined;
  const links = linksOf(block);
  return laidOutIndices(block).map((i) => links[i] ?? null);
}
