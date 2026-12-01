import { describe, expect, it } from 'vitest';
import { loadCourse } from '../src/content/loader';
import {
  composeLesson,
  composeReview,
  composeUnitTest,
  shareOut,
  pickDistractorWords,
  testPassed,
  UNIT_TEST_PASS,
  type ComposeContext,
  type Exercise,
  type Step,
} from '../src/engine/lesson';
import { seededRng } from '../src/engine/rng';
import { newCard, reviewCard, Rating, type CardRecord } from '../src/engine/srs';
import type { ItemKey } from '../src/engine/items';
import { validRaw, type Loose } from './fixtures/content';

const T0 = new Date(2026, 0, 5, 10).getTime();
const RECOGNITION = new Set(['choiceEnUz', 'choiceUzEn', 'listen']);
const RECALL = new Set(['typeUzEn', 'build']);

function ctx(raw: Loose = validRaw(), introduced: string[] = [], seed = 1, audio = true): ComposeContext {
  return { course: loadCourse(raw), introduced: new Set(introduced as ItemKey[]), rng: seededRng(seed), audio };
}

const exercisesOf = (steps: Step[]): Exercise[] =>
  steps.flatMap((s) => (s.kind === 'exercise' ? [s.exercise] : []));

describe('lesson composition (word lesson)', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    it(`flashcards first, 12–16 exercises recognition before recall, then a match round (seed ${seed})`, () => {
      const steps = composeLesson('u01l1', ctx(validRaw(), [], seed));
      const kinds = steps.map((s) => s.kind);
      // 1. flashcards for each new word, in order
      expect(steps.slice(0, 4)).toEqual(
        ['w:hello', 'w:goodbye', 'w:yes', 'w:no'].map((item) => ({ kind: 'flashcard', item })),
      );
      // 2. 12–16 exercises
      const ex = exercisesOf(steps);
      expect(ex.length).toBeGreaterThanOrEqual(12);
      expect(ex.length).toBeLessThanOrEqual(16);
      const lastRecognition = ex.map((e) => RECOGNITION.has(e.type)).lastIndexOf(true);
      const firstRecall = ex.findIndex((e) => RECALL.has(e.type));
      expect(lastRecognition).toBeLessThan(firstRecall);
      // 3. match round last
      expect(kinds[kinds.length - 1]).toBe('match');
      expect(kinds.filter((k) => k === 'match')).toHaveLength(1);
    });
  }

  it('every new word is practised at least twice and every hand-written exercise appears', () => {
    const ex = exercisesOf(composeLesson('u01l1', ctx()));
    for (const w of ['w:hello', 'w:goodbye', 'w:yes', 'w:no']) {
      expect(ex.filter((e) => e.item === w).length).toBeGreaterThanOrEqual(2);
    }
    expect(ex.filter((e) => e.item === 'x:u01l1b1')).toHaveLength(1);
  });

  it('uses each word exercise type, and no two consecutive exercises drill the same item', () => {
    const ex = exercisesOf(composeLesson('u01l1', ctx()));
    for (const t of ['choiceEnUz', 'choiceUzEn', 'listen', 'typeUzEn', 'build']) {
      expect(ex.map((e) => e.type)).toContain(t);
    }
    for (let i = 1; i < ex.length; i++) {
      if (ex[i]!.type !== 'build') expect(ex[i]!.item).not.toBe(ex[i - 1]!.item);
    }
  });

  it('choice exercises have 4 distinct options including the answer', () => {
    for (const e of exercisesOf(composeLesson('u01l1', ctx()))) {
      if (e.type === 'choiceEnUz' || e.type === 'choiceUzEn' || e.type === 'listen') {
        expect(e.options).toHaveLength(4);
        expect(new Set(e.options).size).toBe(4);
        expect(e.options).toContain(e.answer);
      }
    }
  });

  it('build tiles are the sentence words plus 2 distractor tiles', () => {
    const b = exercisesOf(composeLesson('u01l1', ctx())).find((e) => e.type === 'build')!;
    if (b.type !== 'build') throw new Error();
    expect(b.answerTiles).toEqual(['Hello', 'my', 'name', 'is', 'Ali']);
    expect(b.tiles).toHaveLength(7);
    expect([...b.tiles].sort()).toEqual(expect.arrayContaining([...b.answerTiles].sort()));
    expect(b.accepted).toContain('Hello, my name is Ali.');
  });

  it('typing exercises accept the word’s acceptEn list', () => {
    const raw: Loose = validRaw();
    raw.words[0].acceptEn = ['hello', 'hi'];
    const t = exercisesOf(composeLesson('u01l1', ctx(raw))).find((e) => e.type === 'typeUzEn' && e.item === 'w:hello')!;
    if (t.type !== 'typeUzEn') throw new Error();
    expect(t.accepted).toEqual(['hello', 'hi']);
    expect(t.uz).toBe('salom');
  });

  it('the match round has up to 5 EN↔UZ pairs', () => {
    const steps = composeLesson('u01l1', ctx(validRaw(), ['w:name']));
    const m = steps[steps.length - 1]!;
    if (m.kind !== 'match') throw new Error();
    expect(m.pairs.length).toBe(5);
    expect(m.pairs).toContainEqual({ en: 'hello', uz: 'salom' });
    expect(m.pairs).toContainEqual({ en: 'name', uz: 'ism' });
  });

  it('the match round is padded only with words met in the same unit', () => {
    const steps = composeLesson('u01l1', ctx(validRaw(), ['w:one']));
    const m = steps[steps.length - 1]!;
    if (m.kind !== 'match') throw new Error();
    expect(m.pairs.some((p) => p.en === 'one')).toBe(false);
  });

  it('a grammar lesson opens with its explanation card and drills the grammar exercises', () => {
    const steps = composeLesson('u01l2', ctx(validRaw(), ['w:hello', 'w:goodbye', 'w:yes', 'w:no']));
    expect(steps[0]).toEqual({ kind: 'grammar', topicId: 'to-be-1' });
    expect(steps[1]).toEqual({ kind: 'flashcard', item: 'w:name' });
    expect(exercisesOf(steps).some((e) => e.item === 'x:to-be-1-e1')).toBe(true);
  });

  it('without an English voice, listening exercises are replaced', () => {
    const ex = exercisesOf(composeLesson('u01l1', ctx(validRaw(), [], 1, false)));
    expect(ex.some((e) => e.type === 'listen')).toBe(false);
    expect(ex.length).toBeGreaterThanOrEqual(12);
  });
});

describe('distractors', () => {
  function richRaw(): Loose {
    const raw: Loose = validRaw();
    const add = (id: string, uz: string, pos: string) =>
      raw.words.push({ ...raw.words[0], id, en: id, uz: [uz], acceptEn: [id], pos });
    add('cat', 'mushuk', 'noun');
    add('dog', 'it', 'noun');
    add('red', 'qizil', 'adj');
    add('run', 'yugurmoq', 'verb');
    add('sun', 'quyosh', 'noun');
    raw.units['02-sonlar.json'].lessons[0].words.push('cat', 'dog', 'red', 'run', 'sun');
    return raw;
  }

  it('come only from already-introduced words when there are enough', () => {
    const c = ctx(richRaw(), ['w:cat', 'w:dog', 'w:red', 'w:run', 'w:sun', 'w:one']);
    const words = pickDistractorWords('one', 3, c);
    expect(words).toHaveLength(3);
    for (const w of words) expect(['cat', 'dog', 'red', 'run', 'sun']).toContain(w.id);
  });

  it('prefer the same unit and part of speech', () => {
    const raw = richRaw();
    // a noun in another unit, introduced
    raw.words.push({ ...raw.words[0], id: 'name2', en: 'name2', uz: ['nom'], acceptEn: ['name2'], pos: 'noun' });
    raw.units['01-salomlashish.json'].lessons[1].words.push('name2');
    const c = ctx(raw, ['w:cat', 'w:dog', 'w:red', 'w:run', 'w:sun', 'w:name2', 'w:hello']);
    for (let seed = 1; seed <= 10; seed++) {
      const words = pickDistractorWords('sun', 3, { ...c, rng: seededRng(seed) });
      // cat and dog are same unit + noun: always chosen first
      expect(words.map((w) => w.id).slice(0, 2).sort()).toEqual(['cat', 'dog']);
    }
  });

  it('never use a word whose Uzbek meaning collides with the answer', () => {
    const raw = richRaw();
    raw.words.find((w: Loose) => w.id === 'dog').uz = ['quyosh'];
    const c = ctx(raw, ['w:cat', 'w:dog', 'w:red', 'w:run', 'w:sun']);
    for (let seed = 1; seed <= 10; seed++) {
      expect(pickDistractorWords('sun', 3, { ...c, rng: seededRng(seed) }).map((w) => w.id)).not.toContain('dog');
    }
  });

  it('fall back to other approved words when too few are introduced', () => {
    expect(pickDistractorWords('hello', 3, ctx())).toHaveLength(3);
  });
});

describe('unit 0 lessons', () => {
  it('a letters lesson introduces letters and drills them with sound exercises', () => {
    const steps = composeLesson('u00l1', ctx());
    expect(steps.slice(0, 2)).toEqual([
      { kind: 'flashcard', item: 'l:a' },
      { kind: 'flashcard', item: 'l:b' },
    ]);
    const ex = exercisesOf(steps);
    expect(ex.length).toBeGreaterThanOrEqual(6);
    const s = ex.find((e) => e.type === 'sound')!;
    if (s.type !== 'sound') throw new Error();
    expect(s.options.length).toBe(4);
    expect(s.options).toContain(s.answer);
  });

  it('a sounds lesson drills minimal pairs: hear a word, pick it from the pair', () => {
    const ex = exercisesOf(composeLesson('u00l2', ctx()));
    const pairs = ex.filter((e) => e.type === 'sound' && e.prompt === 'pair');
    expect(pairs.length).toBeGreaterThan(0);
    for (const e of pairs) {
      if (e.type !== 'sound') throw new Error();
      expect([...e.options].sort()).toEqual(['sink', 'think']);
      expect(e.options).toContain(e.answer);
      expect(e.audio).toBe(e.answer);
    }
  });
});

describe('reviews follow the card direction', () => {
  const young = reviewCard(newCard('w:hello', T0), Rating.Good, T0);
  let stable: CardRecord = young;
  let t = T0;
  while (stable.stability < 7) {
    t = stable.due;
    stable = reviewCard(stable, Rating.Good, t);
  }

  it('young cards get recognition, stable cards get recall', () => {
    const c = ctx(validRaw(), ['w:hello', 'w:goodbye', 'w:yes', 'w:no']);
    const youngEx = composeReview(['w:hello'], new Map([['w:hello', young]]), c);
    expect(RECOGNITION.has(youngEx[0]!.type)).toBe(true);
    const stableEx = composeReview(['w:hello'], new Map([['w:hello', { ...stable }]]), c);
    expect(stableEx[0]!.type).toBe('typeUzEn');
  });

  it('a sentence item is always a build exercise; letters and sounds get sound exercises', () => {
    const c = ctx(validRaw(), ['w:hello', 'w:goodbye', 'w:yes', 'w:no', 'l:a', 'l:b', 's:th']);
    const ex = composeReview(['x:u01l1b1', 'l:a', 's:th'], new Map(), c);
    expect(ex.map((e) => e.type)).toEqual(['build', 'sound', 'sound']);
  });
});

describe('unit test', () => {
  it('mixes every word and hand-written exercise of the unit', () => {
    const c = ctx(validRaw(), ['w:hello', 'w:goodbye', 'w:yes', 'w:no', 'w:name']);
    const ex = composeUnitTest('u01', c);
    const items = new Set(ex.map((e) => e.item));
    for (const k of ['w:hello', 'w:goodbye', 'w:yes', 'w:no', 'w:name', 'x:u01l1b1', 'x:to-be-1-e1']) {
      expect(items.has(k as ItemKey)).toBe(true);
    }
  });

  it('shares the question slots by kind, at least one each', () => {
    expect(shareOut(20, [26, 12])).toEqual([14, 6]);
    expect(shareOut(20, [16, 3])).toEqual([16, 3]);
    expect(shareOut(20, [20, 6])).toEqual([15, 5]);
    expect(shareOut(20, [40, 1])).toEqual([19, 1]);
  });

  it('passing needs at least 80%', () => {
    expect(UNIT_TEST_PASS).toBe(0.8);
    expect(testPassed(8, 10)).toBe(true);
    expect(testPassed(7, 10)).toBe(false);
    expect(testPassed(12, 15)).toBe(true);
    expect(testPassed(0, 0)).toBe(false);
  });
});
