/** Uzbek Latin text rules: Cyrillic detection and apostrophe normalisation. See docs/CONTENT.md. */

/** U+02BB MODIFIER LETTER TURNED COMMA: the mark in oʻ and gʻ. */
export const OKINA = 'ʻ';
/** U+02BC MODIFIER LETTER APOSTROPHE: tutuq belgisi. */
export const TUTUQ = 'ʼ';

/** Characters people type instead of ʻ / ʼ. */
const LOOSE_APOSTROPHES = new Set(["'", '’', '‘', '`']);
const OG = new Set(['o', 'O', 'g', 'G']);

export const CYRILLIC = /[Ѐ-ӿ]/;

export function hasCyrillic(text: string): boolean {
  return CYRILLIC.test(text);
}

function expectedMark(prev: string | undefined): string {
  return prev !== undefined && OG.has(prev) ? OKINA : TUTUQ;
}

/**
 * Rewrites apostrophes to their proper characters: after o/g → ʻ (U+02BB), elsewhere → ʼ (U+02BC).
 * Also repairs a ʻ/ʼ that sits in the wrong place.
 */
export function normalizeUzApostrophes(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (LOOSE_APOSTROPHES.has(ch) || ch === OKINA || ch === TUTUQ) {
      out += expectedMark(text[i - 1]);
    } else {
      out += ch;
    }
  }
  return out;
}

/** Returns a description of the first non-normalised apostrophe, or null when the text is clean. */
export function apostropheIssue(text: string): string | null {
  const fixed = normalizeUzApostrophes(text);
  if (fixed === text) return null;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== fixed[i]) {
      const code = text.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0');
      return `non-normalised apostrophe U+${code} at position ${i} in "${text}" (run npm run content:normalize)`;
    }
  }
  return null;
}
