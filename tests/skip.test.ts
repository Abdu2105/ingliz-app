import { describe, expect, it } from 'vitest';
import { State } from 'ts-fsrs';
import { loadCourse } from '../src/content/loader';
import type { ItemKey } from '../src/engine/items';
import type { LessonRecord, Progress, UnitRecord } from '../src/engine/progress';
import { emptyProgress } from '../src/engine/progress';
import { wordStatus } from '../src/engine/results';
import {
  canSkipUnit,
  knownCard,
  lessonToSkip,
  planSkip,
  SKIP_BUDGET,
  skipBudgetLeft,
  skipCounts,
  skippedUnitRecord,
  testScoreToShow,
} from '../src/engine/skip';
import { newCard, Rating, reviewCard, type CardRecord } from '../src/engine/srs';
import { validRaw, type Loose } from './fixtures/content';

const T0 = new Date(2026, 2, 10, 12).getTime();
const DAY = 86_400_000;
const course = loadCourse(validRaw());

function progress(o: { cards?: CardRecord[]; lessons?: LessonRecord[]; units?: UnitRecord[] } = {}): Progress {
  return {
    cards: new Map((o.cards ?? []).map((c) => [c.key, c])),
    lessons: new Map((o.lessons ?? []).map((l) => [l.id, l])),
    units: new Map((o.units ?? []).map((u) => [u.id, u])),
  };
}

const skipped = (id: string, at = T0): LessonRecord => ({ id, doneAt: at, times: 0, bestAccuracy: 0 });
const played = (id: string, at = T0): LessonRecord => ({ id, doneAt: at, times: 1, bestAccuracy: 1 });

describe('known card', () => {
  it('is a review card with 21 days of stability, due in 21 days', () => {
    const c = knownCard('w:hello', T0, 0);
    expect(c.state).toBe(State.Review);
    expect(c.stability).toBe(21);
    expect(c.reps).toBe(1);
    expect(c.lapses).toBe(0);
    expect(c.lastReview).toBe(T0);
    expect(c.introducedAt).toBe(T0);
    expect(c.due).toBe(T0 + 21 * DAY);
    expect(wordStatus(c)).toBe('known');
  });

  it('spreads the first review over 21–34 days', () => {
    expect(knownCard('w:hello', T0, 13).due).toBe(T0 + 34 * DAY);
    expect(knownCard('w:hello', T0, 14).due).toBe(T0 + 21 * DAY);
  });

  it('can be reviewed later like any card', () => {
    const next = reviewCard(knownCard('w:hello', T0, 0), Rating.Good, T0 + 21 * DAY);
    expect(next.stability).toBeGreaterThan(21);
  });

  it('leaves the status of a real card after one rating at yangi', () => {
    expect(wordStatus(reviewCard(newCard('w:hello', T0), Rating.Easy, T0))).toBe('new');
  });
});

describe('planSkip', () => {
  it('makes a known card per lesson item and a lesson record played 0 times', () => {
    const plan = planSkip(course, emptyProgress(), ['u01l1'], T0);
    const items = course.lessons.get('u01l1')!.items;
    expect(plan.cards.map((c) => c.key)).toEqual(items);
    plan.cards.forEach((c, i) => expect(c).toEqual(knownCard(items[i]!, T0, i)));
    expect(plan.lessons).toEqual([{ id: 'u01l1', doneAt: T0, times: 0, bestAccuracy: 0 }]);
  });

  it('never touches an item that already has a card, nor a lesson already done', () => {
    const own = reviewCard(newCard('w:hello', T0 - DAY), Rating.Again, T0 - DAY);
    const plan = planSkip(course, progress({ cards: [own], lessons: [played('u01l2')] }), ['u01l1', 'u01l2'], T0);
    expect(plan.cards.map((c) => c.key)).not.toContain('w:hello');
    expect(plan.lessons.map((l) => l.id)).toEqual(['u01l1']);
  });

  it('makes one card for an item shared by two lessons', () => {
    const plan = planSkip(course, emptyProgress(), ['u01l1', 'u01l1'], T0);
    const keys = plan.cards.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(plan.lessons).toHaveLength(1);
  });
});

describe('skippedUnitRecord', () => {
  it('passes a unit with no attempts', () => {
    expect(skippedUnitRecord(undefined, 'u01', T0)).toEqual({ id: 'u01', passedAt: T0, bestScore: 0, attempts: 0 });
  });

  it('keeps an earlier failed attempt', () => {
    expect(skippedUnitRecord({ id: 'u01', bestScore: 0.5, attempts: 2 }, 'u01', T0)).toEqual({
      id: 'u01',
      passedAt: T0,
      bestScore: 0.5,
      attempts: 2,
    });
  });
});

describe('testScoreToShow', () => {
  it('shows nothing before the first attempt', () => {
    expect(testScoreToShow(undefined)).toBeUndefined();
    expect(testScoreToShow({ id: 'u01', passedAt: T0, bestScore: 0, attempts: 0 })).toBeUndefined();
  });

  it('shows the best score of a passed or a failed test', () => {
    expect(testScoreToShow({ id: 'u01', passedAt: T0, bestScore: 0.9, attempts: 1 })).toBe(0.9);
    expect(testScoreToShow({ id: 'u01', bestScore: 0.5, attempts: 1 })).toBe(0.5);
  });

  it('hides a failing score on a skipped unit, which already shows a tick', () => {
    expect(testScoreToShow({ id: 'u01', passedAt: T0, bestScore: 0.5, attempts: 1 })).toBeUndefined();
  });
});

describe('skip budget', () => {
  const unitSkip = (at = T0) => ({
    units: [skippedUnitRecord(undefined, 'u01', at)],
    lessons: [skipped('u01l1', at), skipped('u01l2', at)],
  });

  it('is 3 a day', () => {
    expect(SKIP_BUDGET).toBe(3);
    expect(skipBudgetLeft(course, emptyProgress(), T0)).toBe(3);
  });

  it('costs 1 per lesson skipped today', () => {
    expect(skipBudgetLeft(course, progress({ lessons: [skipped('u00l1')] }), T0)).toBe(2);
  });

  it('costs 3 per unit, its lessons included', () => {
    expect(skipBudgetLeft(course, progress(unitSkip()), T0)).toBe(0);
  });

  it('comes back the next learning day', () => {
    expect(skipBudgetLeft(course, progress(unitSkip(T0 - DAY)), T0)).toBe(3);
  });

  it('ignores lessons really played and units really passed', () => {
    const p = progress({ lessons: [played('u01l1'), played('u01l2')], units: [{ id: 'u01', passedAt: T0, bestScore: 0.9, attempts: 1 }] });
    expect(skipBudgetLeft(course, p, T0)).toBe(3);
  });

  it('counts a skip at 03:30 for the day before (the day starts at 04:00)', () => {
    const night = new Date(2026, 2, 10, 3, 30).getTime();
    const morning = new Date(2026, 2, 10, 5, 0).getTime();
    expect(skipBudgetLeft(course, progress({ lessons: [skipped('u00l1', night)] }), morning)).toBe(3);
  });

  it('ignores records of lessons and units no longer in the course', () => {
    const p = progress({ lessons: [skipped('gone')], units: [skippedUnitRecord(undefined, 'u99', T0)] });
    expect(skipBudgetLeft(course, p, T0)).toBe(3);
  });

  it('still counts a unit skipped after a failed test', () => {
    const p = progress({ units: [skippedUnitRecord({ id: 'u01', bestScore: 0.5, attempts: 2 }, 'u01', T0)] });
    expect(skipBudgetLeft(course, p, T0)).toBe(0);
  });

  it('never goes below 0', () => {
    const p = progress({ units: [skippedUnitRecord(undefined, 'u01', T0), skippedUnitRecord(undefined, 'u02', T0)] });
    expect(skipBudgetLeft(course, p, T0)).toBe(0);
  });
});

describe('lessonToSkip', () => {
  it('is the first open lesson of the unit', () => {
    expect(lessonToSkip(course, emptyProgress(), 'u00')).toBe('u00l1');
    expect(lessonToSkip(course, progress({ lessons: [skipped('u00l1')] }), 'u00')).toBe('u00l2');
  });

  it('is null in a locked unit, unless everything is unlocked', () => {
    expect(lessonToSkip(course, emptyProgress(), 'u01')).toBeNull();
    expect(lessonToSkip(course, emptyProgress(), 'u01', { unlockAll: true })).toBe('u01l1');
  });

  it('is null when every lesson is done', () => {
    expect(lessonToSkip(course, progress({ lessons: [played('u00l1'), played('u00l2')] }), 'u00')).toBeNull();
  });
});

describe('canSkipUnit', () => {
  it('allows a locked unit', () => {
    expect(canSkipUnit(course, emptyProgress(), 'u01')).toBe(true);
  });

  it('refuses a passed unit', () => {
    expect(canSkipUnit(course, progress({ units: [{ id: 'u00', passedAt: T0, bestScore: 1, attempts: 1 }] }), 'u00')).toBe(false);
  });

  it('refuses a unit still being prepared', () => {
    const raw: Loose = validRaw();
    raw.words.find((w: Loose) => w.id === 'one').status = 'draft';
    const preparing = loadCourse(raw);
    expect(preparing.units.find((u) => u.id === 'u02')!.playable).toBe(false);
    expect(canSkipUnit(preparing, emptyProgress(), 'u02')).toBe(false);
  });
});

describe('skipCounts', () => {
  it('counts words, letters and sounds, not sentences', () => {
    const keys: ItemKey[] = ['w:hello', 'w:yes', 'l:a', 's:th', 'x:u01l1b1'];
    expect(skipCounts(keys.map((k) => knownCard(k, T0, 0)))).toEqual({ words: 2, letters: 1, sounds: 1 });
  });
});
