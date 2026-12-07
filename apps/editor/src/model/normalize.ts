/**
 * Typed text to the word form of SPEC 2.2: words of supported characters separated by single spaces. Common
 * typographic characters outside Latin-1 (curly quotes, dashes, ellipsis) are replaced by their ASCII forms;
 * anything else the bundled font cannot draw is reported, not silently dropped.
 */

const REPLACEMENTS: readonly (readonly [RegExp, string])[] = [
  [/[\u2018\u2019\u201A\u201B\u2032]/g, "'"],
  [/[\u201C\u201D\u201E\u201F\u2033]/g, '"'],
  [/[\u2010\u2011\u2012\u2013\u2014\u2015\u2212]/g, '-'],
  [/\u2026/g, '...'],
  [/\u00AD/g, ''],
];

const SUPPORTED = /^[\u0021-\u007E\u00A1-\u00AC\u00AE-\u00FF]$/u;

export function normalizeText(raw: string): string {
  let text = raw;
  for (const [pattern, replacement] of REPLACEMENTS) text = text.replace(pattern, replacement);
  return text.replace(/\s+/gu, ' ').trim();
}

/** The distinct characters of normalised text that SPEC 2.2 does not allow, in order of first use. */
export function unsupportedCharacters(text: string): string[] {
  const found = new Set<string>();
  for (const char of text) {
    if (char !== ' ' && !SUPPORTED.test(char)) found.add(char);
  }
  return [...found];
}
