import { describe, expect, it } from 'vitest';
import { StaticExplainer } from '../src/ai/static';
import { loadCourse } from '../src/content/loader';
import { validRaw } from './fixtures/content';
import type { Exercise } from '../src/engine/lesson';

const course = loadCourse(validRaw());
const ex = new StaticExplainer(course);
const choice: Exercise = { type: 'choiceUzEn', item: 'w:hello', uz: 'salom', options: ['hello', 'yes'], answer: 'hello' };

describe('StaticExplainer', () => {
  it('explains a wrong pick that is another known word', async () => {
    expect(await ex.explainMistake({ exercise: choice, given: 'yes', expected: 'hello', outcome: 'wrong' })).toContain('ha');
  });

  it('points a grammar sentence back to its topic', async () => {
    const build: Exercise = { type: 'build', item: 'x:to-be-1-e1', uz: 'Men Aliman.', tiles: [], answerTiles: [], accepted: ['I am Ali.'] };
    expect(await ex.explainMistake({ exercise: build, given: 'I are Ali', expected: 'I am Ali.', outcome: 'wrong' })).toContain('I am, you are');
  });

  it('returns null when it has nothing useful to say', async () => {
    expect(await ex.explainMistake({ exercise: choice, given: 'zzz', expected: 'hello', outcome: 'wrong' })).toBeNull();
  });

  it('serves grammar explanations from the content', async () => {
    expect(await ex.explainGrammar('to-be-1')).toContain('-man');
  });
});
