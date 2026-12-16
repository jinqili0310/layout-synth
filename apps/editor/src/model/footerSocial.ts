/**
 * The footer's social links (SPEC 2.5 footer `social`): a platform from a fixed set and the merchant's URL or
 * handle for it. The block holds only the platforms, in order; where each links to is the renderer's, made here.
 * A link is a plain anchor, design-only like the buy buttons: nothing is fetched and no platform is called.
 */
import limitsJson from '../../../../docs/layout/data/limits.json';

export const SOCIAL_KINDS = ['instagram', 'facebook', 'tiktok', 'x', 'youtube', 'pinterest', 'linkedin', 'email'] as const;
export type SocialKind = (typeof SOCIAL_KINDS)[number];

/** A social link as the site stores it. */
export interface SocialLink {
  kind: SocialKind;
  value: string;
}

/** A social link the footer shows: its platform and where it goes. */
export interface ShownSocial {
  kind: SocialKind;
  href: string;
  name: string;
}

export const MAX_SOCIAL = limitsJson.composite.kinds.footer.social[1] ?? 8;

export const SOCIAL_NAMES: Readonly<Record<SocialKind, string>> = {
  instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', x: 'X', youtube: 'YouTube', pinterest: 'Pinterest', linkedin: 'LinkedIn', email: 'Email',
};

const PROFILE: Readonly<Record<Exclude<SocialKind, 'email'>, (handle: string) => string>> = {
  instagram: (h) => `https://www.instagram.com/${h}`,
  facebook: (h) => `https://www.facebook.com/${h}`,
  tiktok: (h) => `https://www.tiktok.com/@${h}`,
  x: (h) => `https://x.com/${h}`,
  youtube: (h) => `https://www.youtube.com/@${h}`,
  pinterest: (h) => `https://www.pinterest.com/${h}`,
  linkedin: (h) => `https://www.linkedin.com/company/${h}`,
};

const HANDLE = /^@?([A-Za-z0-9][A-Za-z0-9._-]{0,59})$/;
const URL_TEXT = /^https?:\/\/[^\s/?#]+\.[^\s/?#]+(?:[/?#]\S*)?$/i;
const EMAIL = /^(?:mailto:)?([^\s@:/]+@[^\s@:/]+\.[^\s@:/]+)$/i;

export function isSocialKind(value: unknown): value is SocialKind {
  return typeof value === 'string' && (SOCIAL_KINDS as readonly string[]).includes(value);
}

/** Where a social link goes: an http(s) URL as given, a handle's profile URL, or a mailto: link; undefined when the value is none of those. */
export function socialHref(link: SocialLink): string | undefined {
  const value = link.value.trim();
  if (link.kind === 'email') {
    const address = EMAIL.exec(value)?.[1];
    return address === undefined ? undefined : `mailto:${address}`;
  }
  if (URL_TEXT.test(value)) return value;
  const handle = HANDLE.exec(value)?.[1];
  return handle === undefined ? undefined : PROFILE[link.kind](handle);
}

/** Why a social link's value can't be used; undefined when it can (and when it is still empty). */
export function socialProblem(link: SocialLink): string | undefined {
  if (link.value.trim() === '' || socialHref(link) !== undefined) return undefined;
  return link.kind === 'email'
    ? 'Write an email address, such as hello@example.com.'
    : `Write a link starting with https:// or a ${SOCIAL_NAMES[link.kind]} handle such as @yourshop.`;
}

/** The social links the footer shows: those with a valid value, one per platform, at most `MAX_SOCIAL`. */
export function shownSocial(links: readonly SocialLink[] | undefined): ShownSocial[] {
  const seen = new Set<SocialKind>();
  const out: ShownSocial[] = [];
  for (const link of links ?? []) {
    const href = socialHref(link);
    if (href === undefined || seen.has(link.kind) || out.length >= MAX_SOCIAL) continue;
    seen.add(link.kind);
    out.push({ kind: link.kind, href, name: SOCIAL_NAMES[link.kind] });
  }
  return out;
}

/** Platforms that can be added: those not in the list, while it has room. */
export function kindsOff(links: readonly SocialLink[] | undefined): SocialKind[] {
  const list = links ?? [];
  if (list.length >= MAX_SOCIAL) return [];
  return SOCIAL_KINDS.filter((kind) => !list.some((l) => l.kind === kind));
}

/** A stored social list: entries of a known platform with a string value, the first of each platform. */
export function readSocial(value: readonly unknown[]): SocialLink[] {
  const out: SocialLink[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { kind, value: text } = entry as Record<string, unknown>;
    if (isSocialKind(kind) && typeof text === 'string' && !out.some((l) => l.kind === kind)) out.push({ kind, value: text });
  }
  return out.slice(0, MAX_SOCIAL);
}

type Edit = (links: SocialLink[]) => SocialLink[];

/** A list edit as a function of the list: add, remove, move or set a value; each is one undo step. */
export const socialEdits = {
  add: (kind: SocialKind): Edit => (links) => (links.some((l) => l.kind === kind) || links.length >= MAX_SOCIAL ? links : [...links, { kind, value: '' }]),
  remove: (index: number): Edit => (links) => links.filter((_, i) => i !== index),
  move: (index: number, delta: number): Edit => (links) => {
    const to = index + delta;
    const link = links[index];
    if (!link || to < 0 || to >= links.length) return links;
    const rest = links.filter((_, i) => i !== index);
    return [...rest.slice(0, to), link, ...rest.slice(to)];
  },
  set: (index: number, value: string): Edit => (links) => links.map((l, i) => (i === index ? { ...l, value } : l)),
};
