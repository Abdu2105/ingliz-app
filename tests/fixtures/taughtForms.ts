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
  27: ['went', 'took', 'gave', 'called'],
};
