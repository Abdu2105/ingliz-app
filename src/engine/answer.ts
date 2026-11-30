/** Checking typed and built English answers. See docs/LEARNING.md "Answer checking". */

export type Outcome = 'correct' | 'almost' | 'wrong';

export interface CheckResult {
  result: Outcome;
  /** The accepted answer to show the learner (the one matched, or the first one). */
  expected: string;
}

/** Contractions are expanded so "I'm" and "I am" compare equal. Keys are lowercase with a plain apostrophe. */
export const CONTRACTIONS: Record<string, string> = {
  "i'm": 'i am',
  "you're": 'you are',
  "we're": 'we are',
  "they're": 'they are',
  "he's": 'he is',
  "she's": 'she is',
  "it's": 'it is',
  "that's": 'that is',
  "what's": 'what is',
  "where's": 'where is',
  "who's": 'who is',
  "how's": 'how is',
  "there's": 'there is',
  "here's": 'here is',
  "isn't": 'is not',
  "aren't": 'are not',
  "wasn't": 'was not',
  "weren't": 'were not',
  "don't": 'do not',
  "doesn't": 'does not',
  "didn't": 'did not',
  "can't": 'can not',
  cannot: 'can not',
  "couldn't": 'could not',
  "won't": 'will not',
  "wouldn't": 'would not',
  "shouldn't": 'should not',
  "haven't": 'have not',
  "hasn't": 'has not',
  "hadn't": 'had not',
  "i've": 'i have',
  "you've": 'you have',
  "we've": 'we have',
  "they've": 'they have',
  "i'll": 'i will',
  "you'll": 'you will',
  "he'll": 'he will',
  "she'll": 'she will',
  "it'll": 'it will',
  "we'll": 'we will',
  "they'll": 'they will',
  "i'd": 'i would',
  "you'd": 'you would',
  "he'd": 'he would',
  "she'd": 'she would',
  "we'd": 'we would',
  "they'd": 'they would',
  "let's": 'let us',
};

const APOSTROPHES = /['’‘ʼʻ`]/g;
const PUNCTUATION = /[.,!?;:"«»“”„]/g;

export function normalizeAnswer(text: string): string {
  const words = text
    .toLowerCase()
    .replace(APOSTROPHES, "'")
    .replace(PUNCTUATION, ' ')
    .trim()
    .split(/\s+/)
    // An apostrophe at a word's edge is a single quote ('hello'); inside a word it stays (don't).
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean);
  return words.map((w) => CONTRACTIONS[w] ?? w).join(' ');
}

/** Optimal string alignment distance (Damerau–Levenshtein with adjacent transpositions). */
export function damerauLevenshtein(a: string, b: string): number {
  const n = a.length;
  const m = b.length;
  if (n === 0) return m;
  if (m === 0) return n;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => {
    const row = new Array<number>(m + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= m; j++) d[0]![j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = v;
    }
  }
  return d[n]![m]!;
}

/** Number of letters (a–z) in a normalised answer; spaces and apostrophes do not count. */
function letterCount(normalised: string): number {
  return normalised.replace(/[^a-z]/g, '').length;
}

export const ALMOST_MIN_LETTERS = 4;

export function checkAnswer(input: string, accepted: readonly string[]): CheckResult {
  if (accepted.length === 0) throw new Error('checkAnswer needs at least one accepted answer');
  const given = normalizeAnswer(input);
  let almost: string | undefined;
  for (const answer of accepted) {
    const target = normalizeAnswer(answer);
    if (given === target) return { result: 'correct', expected: answer };
    if (
      almost === undefined &&
      given.length > 0 &&
      letterCount(target) >= ALMOST_MIN_LETTERS &&
      damerauLevenshtein(given, target) === 1
    ) {
      almost = answer;
    }
  }
  if (almost !== undefined) return { result: 'almost', expected: almost };
  return { result: 'wrong', expected: accepted[0]! };
}
