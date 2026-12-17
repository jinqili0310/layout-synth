/**
 * What a block says, by role, and a picker that hands it out to the fields of another kind (convert.ts). A text
 * is handed out only when it fits the field's character limit, so a conversion never makes a field too long;
 * the picker records what it handed out, and what it did not is reported as lost.
 */

/** A block's texts by role. */
export interface Content {
  /** Short and title-like: a heading, a card title, a question, a brand, a plan, a big value. */
  title?: string;
  /** A sentence or a paragraph: body text, a quote, an answer, a caption, a footer line. */
  body?: string;
  /** A byline: who said a quote. */
  note?: string;
  /** Entries: list items, button labels, links, steps, fields, bar labels, banner messages, features. */
  lines: string[];
}

export type Role = 'title' | 'body' | 'note';
/** Whether a text fits a field: its character limit, and for labels and big values their width (SPEC 2.5). */
export type Fits = (text: string) => boolean;
export const ROLES: readonly Role[] = ['title', 'body', 'note'];

export interface Taken {
  /** Roles handed out in full. */
  roles: Set<Role>;
  /** Roles of which only some sentences were handed out. */
  partial: Set<Role>;
  /** How many of `lines` were handed out, and whether they were the first ones. */
  lines: number;
  prefix: boolean;
}

export interface Picker {
  taken: Taken;
  /** The first of `roles` that is still unused and fits. */
  take(roles: readonly Role[], fits: Fits): string | undefined;
  /** The lines joined into sentences, when there are lines and the result fits `cap`. */
  joined(cap: number): string | undefined;
  /** Entries for a list field of `count` = [min, max] entries that fit; `defaults` fill gaps. */
  lines(count: readonly [number, number], fits: Fits, defaults: readonly string[]): string[];
  /** Everything still unused, as sentences of one paragraph. */
  everything(): string;
}

/** Collapses white space; an empty text is no text. */
export function clean(text: string | undefined): string | undefined {
  const one = (text ?? '').replace(/\s+/g, ' ').trim();
  return one === '' ? undefined : one;
}

export function isBlank(content: Content): boolean {
  return content.lines.length === 0 && ROLES.every((role) => content[role] === undefined);
}

/** A paragraph split after each full stop, question or exclamation mark. */
export function sentences(text: string): string[] {
  return text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s !== '');
}

/** Texts joined into one paragraph, each ending with a full stop unless it already ends a sentence. */
export function asParagraph(texts: readonly string[]): string {
  return texts.map((t) => (/[.!?:;]$/.test(t) ? t : `${t}.`)).join(' ');
}

function fromLines(content: Content, taken: Taken, max: number, fits: Fits): string[] {
  const out: string[] = [];
  content.lines.forEach((line) => {
    if (out.length < max && fits(line)) out.push(line);
    else if (out.length < max) taken.prefix = false;
  });
  taken.lines = out.length;
  return out;
}

function fromRoles(content: Content, taken: Taken, max: number, fits: Fits): string[] {
  const out: string[] = [];
  for (const role of ROLES) {
    const text = content[role];
    if (text === undefined || taken.roles.has(role)) continue;
    const parts = role === 'body' ? sentences(text) : [text];
    const fit = parts.filter(fits).slice(0, Math.max(0, max - out.length));
    if (fit.length === 0) continue;
    out.push(...fit);
    (fit.length === parts.length ? taken.roles : taken.partial).add(role);
  }
  return out;
}

function padded(out: string[], count: readonly [number, number], defaults: readonly string[]): string[] {
  const [min, max] = count;
  if (out.length === 0) return min === 0 ? [] : defaults.slice(0, max);
  const extra = defaults.filter((d) => !out.includes(d));
  return [...out, ...extra.slice(0, Math.max(0, min - out.length))];
}

export function picker(content: Content): Picker {
  const taken: Taken = { roles: new Set(), partial: new Set(), lines: 0, prefix: true };
  const take = (roles: readonly Role[], fits: Fits) => {
    const role = roles.find((r) => {
      const text = content[r];
      return text !== undefined && !taken.roles.has(r) && fits(text);
    });
    if (role === undefined) return undefined;
    taken.roles.add(role);
    return content[role];
  };
  const joined = (cap: number) => {
    if (content.lines.length === 0 || taken.lines > 0) return undefined;
    const text = asParagraph(content.lines);
    if (text.length > cap) return undefined;
    taken.lines = content.lines.length;
    return text;
  };
  const lines = (count: readonly [number, number], fits: Fits, defaults: readonly string[]) => {
    const out = content.lines.length > 0 ? fromLines(content, taken, count[1], fits) : fromRoles(content, taken, count[1], fits);
    return padded(out, count, defaults);
  };
  const everything = () => {
    const parts = ROLES.filter((r) => !taken.roles.has(r)).map((r) => content[r]).filter((t): t is string => t !== undefined);
    ROLES.forEach((r) => { if (content[r] !== undefined) taken.roles.add(r); });
    const rest = taken.lines === 0 ? content.lines : [];
    taken.lines = content.lines.length;
    return asParagraph([...parts, ...rest]);
  };
  return { taken, take, joined, lines, everything };
}
