import { describe, expect, it } from 'vitest';
import { Rating, newCard, reviewCard, type CardRecord } from '../src/engine/srs';
import {
  SessionLog,
  commitLesson,
  commitReviewAnswer,
  addActiveTime,
  addAnswerToDay,
  emptyDay,
  nextLessonRecord,
  nextUnitRecord,
  wordStatus,
  shouldAutoDisableUzRead,
} from '../src/engine/results';
import { loadCourse } from '../src/content/loader';
import type { ItemKey } from '../src/engine/items';
import { validRaw } from './fixtures/content';

const T0 = new Date(2026, 2, 10, 12).getTime();
const DAY = 86_400_000;

describe('session log', () => {
  it('records one rating per item (worst outcome) and counts answers', () => {
    const log = new SessionLog();
    log.record({ item: 'w:hello', type: 'choiceEnUz', outcome: 'correct', ms: 1000 });
    log.record({ item: 'w:hello', type: 'typeUzEn', outcome: 'almost', ms: 9000 });
    log.record({ item: 'w:yes', type: 'choiceEnUz', outcome: 'wrong', ms: 9000 });
    log.record({ item: 'w:no', type: 'choiceEnUz', outcome: 'correct', ms: 9000 });
    expect(log.ratings.get('w:hello')).toBe(Rating.Hard);
    expect(log.ratings.get('w:yes')).toBe(Rating.Again);
    expect(log.correct).toBe(3); // almost is accepted
    expect(log.mistakes).toBe(1);
    expect(log.accuracy).toBeCloseTo(0.75);
    expect(log.toWatch()).toEqual(['w:hello', 'w:yes']);
  });
});

describe('committing a finished lesson', () => {
  const course = loadCourse(validRaw());
  const lesson = course.lessons.get('u01l1')!;

  it('creates a card per introduced item, rated by its worst outcome in the lesson', () => {
    const log = new SessionLog();
    for (const item of lesson.items) log.record({ item, type: 'choiceEnUz', outcome: 'correct', ms: 5000 });
    log.record({ item: 'w:yes', type: 'typeUzEn', outcome: 'wrong', ms: 5000 });
    const r = commitLesson(lesson, log, new Map(), T0);
    expect(r.cards.map((c) => c.key).sort()).toEqual([...lesson.items].sort());
    const yes = r.cards.find((c) => c.key === 'w:yes')!;
    const hello = r.cards.find((c) => c.key === 'w:hello')!;
    expect(yes.due).toBeLessThan(hello.due);
    for (const c of r.cards) expect(c.introducedAt).toBe(T0);
  });

  it('an introduced item with no exercise still gets a card (rated Good)', () => {
    const r = commitLesson(lesson, new SessionLog(), new Map(), T0);
    expect(r.cards).toHaveLength(lesson.items.length);
  });

  it('already-known items drilled in the lesson get a normal review and keep introducedAt', () => {
    const old = reviewCard(newCard('w:hello', T0 - 5 * DAY), Rating.Good, T0 - 5 * DAY);
    const log = new SessionLog();
    log.record({ item: 'w:hello', type: 'choiceEnUz', outcome: 'correct', ms: 5000 });
    const r = commitLesson(lesson, log, new Map<ItemKey, CardRecord>([['w:hello', old]]), T0);
    const hello = r.cards.find((c) => c.key === 'w:hello')!;
    expect(hello.reps).toBe(2);
    expect(hello.introducedAt).toBe(T0 - 5 * DAY);
  });

  it('awards lesson XP: +1 per correct, +5 finished, +5 no mistakes', () => {
    const clean = new SessionLog();
    for (let i = 0; i < 12; i++) clean.record({ item: 'w:hello', type: 'choiceEnUz', outcome: 'correct', ms: 5000 });
    expect(commitLesson(lesson, clean, new Map(), T0).xp).toBe(22);
    clean.record({ item: 'w:yes', type: 'choiceEnUz', outcome: 'wrong', ms: 5000 });
    expect(commitLesson(lesson, clean, new Map(), T0).xp).toBe(17);
  });
});

describe('reviews commit each answer immediately', () => {
  it('the first answer rates the card; a re-ask in the same session does not rate again', () => {
    const card = reviewCard(newCard('w:hello', T0 - 10 * DAY), Rating.Good, T0 - 10 * DAY);
    const log = new SessionLog();
    const first = commitReviewAnswer(card, log, { item: 'w:hello', type: 'choiceEnUz', outcome: 'wrong', ms: 4000 }, T0);
    expect(first).not.toBeNull();
    expect(first!.lapses).toBe(1);
    const again = commitReviewAnswer(first!, log, { item: 'w:hello', type: 'choiceEnUz', outcome: 'correct', ms: 4000 }, T0);
    expect(again).toBeNull();
    expect(log.correct).toBe(1);
  });
});

describe('day records', () => {
  it('accumulates active time and marks the goal met once reached', () => {
    let d = emptyDay('2026-03-10');
    d = addActiveTime(d, 9 * 60_000, 10);
    expect(d.goalMet).toBe(false);
    d = addActiveTime(d, 60_000, 10);
    expect(d.goalMet).toBe(true);
    // lowering activity later never un-meets the goal
    d = addActiveTime(d, 0, 15);
    expect(d.goalMet).toBe(true);
  });

  it('counts answers and XP', () => {
    let d = emptyDay('2026-03-10');
    d = addAnswerToDay(d, 'correct');
    d = addAnswerToDay(d, 'almost');
    d = addAnswerToDay(d, 'wrong');
    expect(d).toMatchObject({ answers: 3, correct: 2, xp: 2 });
  });
});

describe('lesson and unit records', () => {
  it('a lesson record keeps the first finish date and best accuracy', () => {
    const a = nextLessonRecord(undefined, 'u01l1', 0.8, T0);
    const b = nextLessonRecord(a, 'u01l1', 0.6, T0 + DAY);
    expect(b).toEqual({ id: 'u01l1', doneAt: T0, times: 2, bestAccuracy: 0.8 });
  });

  it('a unit is passed at ≥ 80% and stays passed; retries are unlimited', () => {
    const fail = nextUnitRecord(undefined, 'u01', 0.7, T0);
    expect(fail.passedAt).toBeUndefined();
    const pass = nextUnitRecord(fail, 'u01', 0.85, T0 + DAY);
    expect(pass).toEqual({ id: 'u01', passedAt: T0 + DAY, bestScore: 0.85, attempts: 2 });
    const later = nextUnitRecord(pass, 'u01', 0.5, T0 + 2 * DAY);
    expect(later.passedAt).toBe(T0 + DAY);
    expect(later.attempts).toBe(3);
  });
});

describe('word status in Lugʻat', () => {
  it('yangi → oʻrganilmoqda → yodlangan', () => {
    const fresh = reviewCard(newCard('w:hello', T0), Rating.Good, T0);
    expect(wordStatus(fresh)).toBe('new');
    let c = reviewCard(fresh, Rating.Good, fresh.due);
    expect(wordStatus(c)).toBe('learning');
    while (c.stability < 21) c = reviewCard(c, Rating.Good, c.due);
    expect(wordStatus(c)).toBe('known');
  });
});

describe('uzRead switches off after the last A1 unit', () => {
  it('only once, and only when the passed unit is the last A1 unit', () => {
    const course = loadCourse(validRaw());
    expect(shouldAutoDisableUzRead(course, 'u01', false)).toBe(false);
    expect(shouldAutoDisableUzRead(course, 'u02', false)).toBe(true);
    expect(shouldAutoDisableUzRead(course, 'u02', true)).toBe(false);
  });
});
