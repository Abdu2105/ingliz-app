/** For checks that shipped sentences and texts use only what the course has taught. */

/** Function words and names, allowed everywhere. */
export const functionWords = 'a an the is are am london tom anna sara sam ali mary'.split(' ');

/** Forms taught by a unit's grammar topic rather than its word list, by unit order. */
export const formsByGrammar: Record<number, string[]> = {
  1: ['my'],
  7: ['would', 'like'],
  10: ['in', 'on'],
  11: ['do', "don't"],
  12: ['be', "doesn't"],
  13: ['swimming'],
  16: ['wearing', 'dancing', 'studying', 'visiting', 'watching'],
  17: ['has'],
  20: ["brother's"],
  21: ["can't"],
  26: ['was', 'were'],
  27: ['went', 'took', 'gave', 'said', 'told', 'did', 'had'],
  28: ['mine', 'yours', 'hers', 'ours', 'theirs', 'whose', "that's"],
  30: ['became', 'broke', 'built', 'caught', 'fought', 'grew', 'held', 'hid'],
  33: ['leaves'],
  35: ['could'],
};

/** Unit whose grammar teaches the regular ending. */
const ENDINGS: readonly [ending: string, unit: number][] = [
  ['s', 0],
  ['es', 12],
  ['ing', 16],
  ['ed', 27],
  ['er', 32],
  ['est', 33],
];

/** True when the token, or the word it regularly comes from, is known by this unit. */
export function isTaught(token: string, known: ReadonlySet<string>, unit: number): boolean {
  if (known.has(token)) return true;
  return ENDINGS.some(([ending, from]) => {
    if (unit < from || !token.endsWith(ending)) return false;
    const stem = token.slice(0, -ending.length);
    // take → taking, live → lived, cry → cries, stop → stopped
    return [stem, `${stem}e`, stem.replace(/i$/, 'y'), stem.replace(/(.)\1$/, '$1')].some((w) => known.has(w));
  });
}
