import { describe, expect, it } from 'vitest';
import { checkAnswer, damerauLevenshtein, normalizeAnswer } from '../src/engine/answer';

describe('normalizeAnswer', () => {
  it('lowercases, trims and collapses spaces', () => {
    expect(normalizeAnswer('  Hello   World ')).toBe('hello world');
  });

  it('strips . , ! ? ; : and quotes', () => {
    expect(normalizeAnswer('Hello, Tom! How are you?')).toBe('hello tom how are you');
    expect(normalizeAnswer('"Yes"; no: «maybe» “ok”')).toBe('yes no maybe ok');
    // Single quotes too: an apostrophe at a word edge is a quote, inside a word it stays.
    expect(normalizeAnswer("'hello'")).toBe('hello');
    expect(normalizeAnswer('‘Hello, Tom’')).toBe('hello tom');
    expect(normalizeAnswer("'I'm Ali.'")).toBe('i am ali');
  });

  it('unifies apostrophes', () => {
    for (const a of ["'", '’', 'ʼ', 'ʻ', '`']) {
      expect(normalizeAnswer(`Ali${a}s book`)).toBe("ali's book");
    }
  });

  it('expands contractions from the table', () => {
    expect(normalizeAnswer("I'm Ali")).toBe('i am ali');
    expect(normalizeAnswer('I’m Ali')).toBe('i am ali');
    expect(normalizeAnswer("don't")).toBe('do not');
    expect(normalizeAnswer("You're, it's")).toBe('you are it is');
    expect(normalizeAnswer("can't")).toBe('can not');
    expect(normalizeAnswer('cannot')).toBe('can not');
    expect(normalizeAnswer("won't")).toBe('will not');
    expect(normalizeAnswer("let's go")).toBe('let us go');
  });
});

describe('damerauLevenshtein', () => {
  it('counts insertions, deletions, substitutions and adjacent transpositions as 1', () => {
    expect(damerauLevenshtein('hello', 'hello')).toBe(0);
    expect(damerauLevenshtein('hello', 'helo')).toBe(1);
    expect(damerauLevenshtein('hello', 'helllo')).toBe(1);
    expect(damerauLevenshtein('hello', 'hallo')).toBe(1);
    expect(damerauLevenshtein('hello', 'hlelo')).toBe(1);
    expect(damerauLevenshtein('hello', 'hlleo')).toBe(2);
    expect(damerauLevenshtein('', 'abc')).toBe(3);
  });
});

describe('checkAnswer', () => {
  it('exact match after normalisation is correct', () => {
    expect(checkAnswer('  HELLO! ', ['hello'])).toEqual({ result: 'correct', expected: 'hello' });
    expect(checkAnswer('I am Ali', ["I'm Ali."]).result).toBe('correct');
    expect(checkAnswer("I'm Ali", ['I am Ali.']).result).toBe('correct');
  });

  it('accepts any of the accepted answers and reports the one matched', () => {
    expect(checkAnswer('hi', ['hello', 'hi'])).toEqual({ result: 'correct', expected: 'hi' });
  });

  it('distance 1 on an answer of 4+ letters is almost', () => {
    expect(checkAnswer('helo', ['hello'])).toEqual({ result: 'almost', expected: 'hello' });
    expect(checkAnswer('nmae', ['name'])).toEqual({ result: 'almost', expected: 'name' });
  });

  it('distance 1 on a short answer is wrong', () => {
    expect(checkAnswer('ys', ['yes']).result).toBe('wrong');
    expect(checkAnswer('noo', ['no']).result).toBe('wrong');
  });

  it('distance 2+ is wrong and shows the first accepted answer', () => {
    expect(checkAnswer('hlleo', ['hello', 'hi'])).toEqual({ result: 'wrong', expected: 'hello' });
    expect(checkAnswer('', ['hello']).result).toBe('wrong');
  });

  it('prefers correct over almost when several answers are accepted', () => {
    expect(checkAnswer('good', ['god', 'good']).result).toBe('correct');
  });
});
