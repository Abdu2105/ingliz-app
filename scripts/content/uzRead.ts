/**
 * uzRead from US IPA, implementing the approved table in docs/CONTENT.md "uzRead mapping".
 * Throws on a symbol the table does not cover, so the entry is written by hand instead.
 */

/** Longest match first. */
const MAP: [string, string][] = [
  ['ɜːr', 'ər'],
  ['ŋɡ', 'ng'],
  ['ŋk', 'nk'],
  ['tʃ', 'ch'],
  ['dʒ', 'j'],
  ['eɪ', 'ey'],
  ['aɪ', 'ay'],
  ['ɔɪ', 'oy'],
  ['aʊ', 'au'],
  ['oʊ', 'ou'],
  ['əʊ', 'ou'],
  ['iː', 'ii'],
  ['uː', 'uu'],
  ['ɑː', 'o'],
  ['ɔː', 'o'],
  ['ɜː', 'ər'],
  ['ŋ', 'ng'],
  ['i', 'i'],
  ['ɪ', 'i'],
  ['ɛ', 'e'],
  ['e', 'e'],
  ['æ', 'æ'],
  ['ʌ', 'a'],
  ['ɑ', 'o'],
  ['ɔ', 'o'],
  ['ɒ', 'o'],
  ['ʊ', 'u'],
  ['u', 'u'],
  ['ə', 'ə'],
  ['a', 'a'],
  ['o', 'o'],
  ['θ', 'θ'],
  ['ð', 'ð'],
  ['ʃ', 'sh'],
  ['ʒ', 'j'],
  ['j', 'y'],
  ['ɡ', 'g'],
  ['g', 'g'],
  ...'bdfhklmnprstvwz'.split('').map((c): [string, string] => [c, c]),
  [' ', ' '],
];

export function uzReadFromIpa(ipa: string): string {
  const s = ipa.replace(/[ˈˌ]/g, '').trim();
  let out = '';
  let i = 0;
  outer: while (i < s.length) {
    for (const [from, to] of MAP) {
      if (s.startsWith(from, i)) {
        out += to;
        i += from.length;
        continue outer;
      }
    }
    throw new Error(`uzRead: no rule for "${s[i]}" in /${ipa}/`);
  }
  return out;
}
