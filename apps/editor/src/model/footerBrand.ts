/**
 * The footer's branding (SPEC 2.5 footer): a brand mark, a tagline, contact lines, an arrangement and a copyright
 * line that fills in the site's name and year. site.ts maps them onto the footer block; a field the merchant has
 * not set adds nothing, so a footer saved before them makes the same block.
 */
import limitsJson from '../../../../docs/layout/data/limits.json';
import fontMetrics from '../../../../docs/layout/data/font-metrics.json';
import { widestWordAdvance } from '@layout-synth/layout';
import { readSocial, shownSocial, type SocialKind, type SocialLink } from './footerSocial';

const F = limitsJson.composite.kinds.footer;
const [WORD_N = 8, WORD_D = 1] = limitsJson.composite.maxWordEm;
const UNITS = fontMetrics.unitsPerEm;
const NOT_TEXT = /[^\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]+/g;

export const FOOTER_ARRANGEMENTS = ['columns', 'centred', 'row'] as const;
export type FooterArrangement = (typeof FOOTER_ARRANGEMENTS)[number];

export const CONTACT_FIELDS = ['address', 'hours', 'email', 'phone'] as const;
export type ContactField = (typeof CONTACT_FIELDS)[number];
export type FooterContact = Partial<Record<ContactField, string>>;

export const CONTACT_NAMES: Readonly<Record<ContactField, string>> = { address: 'Address', hours: 'Opening hours', email: 'Email', phone: 'Phone' };

/** The branding fields of a site footer (site.ts `SiteFooter`). */
export interface FooterBrand {
  /** Draw the brand's mark, its initial on a shape, before the site name. */
  mark?: boolean;
  tagline?: string;
  contact?: FooterContact;
  social?: SocialLink[];
  arrangement?: FooterArrangement;
}

/** In a note, `{name}` and `{year}` fill in the site's name and this year. */
export const NOTE_TOKENS = '\u00A9 {year} {name}';
const YEAR = new Date().getFullYear();

export function expandNote(note: string, name: string, year = YEAR): string {
  return note.replace(/\{year\}/g, String(year)).replace(/\{name\}/g, name.trim());
}

function words(text: string): string {
  return text.replace(NOT_TEXT, ' ').trim().split(/ +/).filter(Boolean).join(' ');
}

/** Why a line of footer words can't be used (SPEC 2.4: each word at most 8 em in every Look font); undefined when it can. */
export function lineProblem(text: string, chars: number): string | undefined {
  const clean = words(text);
  if (clean.length === 0) return undefined;
  if (clean.length > chars) return `At most ${chars} characters.`;
  const wide = clean.split(' ').find((word) => {
    const units = widestWordAdvance(word);
    return units < 0 || units * WORD_D > WORD_N * UNITS;
  });
  return wide === undefined ? undefined : `“${wide}” is too long for one line: split it, or shorten it.`;
}

function cleanLine(text: string | undefined, chars: number): string | undefined {
  if (text === undefined) return undefined;
  const clean = words(text);
  return clean.length > 0 && lineProblem(clean, chars) === undefined ? clean : undefined;
}

export const taglineProblem = (text: string): string | undefined => lineProblem(text, F.taglineChars);
export const contactProblem = (text: string): string | undefined => lineProblem(text, F.contactChars);

/** The contact lines the footer shows, in field order: those set and valid. */
export function contactLines(contact: FooterContact | undefined): string[] {
  return CONTACT_FIELDS.flatMap((field) => {
    const line = cleanLine(contact?.[field], F.contactChars);
    return line === undefined ? [] : [line];
  });
}

/** The footer block's branding fields, only those set: `mark` before the brand, the rest after the text. */
export function brandFields(footer: FooterBrand): { mark?: true; tagline?: string; contact?: string[]; social?: SocialKind[]; arrangement?: FooterArrangement } {
  const tagline = cleanLine(footer.tagline, F.taglineChars);
  const contact = contactLines(footer.contact);
  const social = shownSocial(footer.social).map((s) => s.kind);
  return {
    ...(footer.mark ? { mark: true as const } : {}),
    ...(tagline ? { tagline } : {}),
    ...(contact.length > 0 ? { contact } : {}),
    ...(social.length > 0 ? { social } : {}),
    ...(footer.arrangement && footer.arrangement !== 'columns' ? { arrangement: footer.arrangement } : {}),
  };
}

function isArrangement(value: unknown): value is FooterArrangement {
  return typeof value === 'string' && (FOOTER_ARRANGEMENTS as readonly string[]).includes(value);
}

function readContact(value: Record<string, unknown>): FooterContact {
  const out: FooterContact = {};
  for (const key of Object.keys(value)) {
    const field = CONTACT_FIELDS.find((f) => f === key);
    const text = value[key];
    if (field && typeof text === 'string') out[field] = text;
  }
  return out;
}

/** One stored branding field, or undefined when `key` is not one or its value has the wrong shape. */
export function readBrandField(key: string, value: unknown): Partial<FooterBrand> | undefined {
  if (key === 'mark' && typeof value === 'boolean') return { mark: value };
  if (key === 'tagline' && typeof value === 'string') return { tagline: value };
  if (key === 'contact' && typeof value === 'object' && value !== null && !Array.isArray(value)) return { contact: readContact(value as Record<string, unknown>) };
  if (key === 'social' && Array.isArray(value)) return { social: readSocial(value) };
  if (key === 'arrangement' && isArrangement(value)) return { arrangement: value };
  return undefined;
}
