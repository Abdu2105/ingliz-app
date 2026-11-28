import { describe, expect, it } from 'vitest';
import { loadCourse } from '../src/content/loader';
import { lessonState, nextStep, unitState, testState } from '../src/engine/path';
import { buildSession, REVIEW_LIMIT } from '../src/engine/session';
import { newCard, reviewCard, Rating, type CardRecord } from '../src/engine/srs';
import type { Progress, LessonRecord, UnitRecord } from '../src/engine/progress';
import type { ItemKey } from '../src/engine/items';
import { validRaw, type Loose } from './fixtures/content';

const DAY = 86_400_000;
const T0 = new Date(2026, 0, 5, 10).getTime();

function progress(opts: { lessons?: string[]; passed?: string[]; cards?: CardRecord[] } = {}): Progress {
  return {
    lessons: new Map((opts.lessons ?? []).map((id): [string, LessonRecord] => [id, { id, doneAt: T0, times: 1, bestAccuracy: 1 }])),
    units: new Map(
      (opts.passed ?? []).map((id): [string, UnitRecord] => [id, { id, passedAt: T0, bestScore: 1, attempts: 1 }]),
    ),
    cards: new Map((opts.cards ?? []).map((c): [ItemKey, CardRecord] => [c.key, c])),
  };
}

const learned = (key: ItemKey, reviewedAt = T0) => reviewCard(newCard(key, reviewedAt), Rating.Good, reviewedAt);

describe('linear unlocking', () => {
  const course = loadCourse(validRaw());

  it('only the first lesson is open at the start', () => {
    const p = progress();
    expect(lessonState(course, p, 'u00l1')).toBe('open');
    expect(lessonState(course, p, 'u00l2')).toBe('locked');
    expect(lessonState(course, p, 'u01l1')).toBe('locked');
    expect(nextStep(course, p)).toEqual({ kind: 'lesson', lessonId: 'u00l1' });
  });

  it('a lesson opens when the previous one is done', () => {
    const p = progress({ lessons: ['u00l1'] });
    expect(lessonState(course, p, 'u00l1')).toBe('done');
    expect(lessonState(course, p, 'u00l2')).toBe('open');
  });

  it('after the last lesson the unit test is next; the next unit stays locked until it is passed', () => {
    const p = progress({ lessons: ['u00l1', 'u00l2'] });
    expect(testState(course, p, 'u00')).toBe('open');
    expect(nextStep(course, p)).toEqual({ kind: 'test', unitId: 'u00' });
    expect(lessonState(course, p, 'u01l1')).toBe('locked');
    const passed = progress({ lessons: ['u00l1', 'u00l2'], passed: ['u00'] });
    expect(unitState(course, passed, 'u00')).toBe('done');
    expect(lessonState(course, passed, 'u01l1')).toBe('open');
    expect(nextStep(course, passed)).toEqual({ kind: 'lesson', lessonId: 'u01l1' });
  });

  it('the unit test is locked until every lesson of the unit is done', () => {
    expect(testState(course, progress({ lessons: ['u00l1'] }), 'u00')).toBe('locked');
  });

  it('a unit waiting for approval reads Tayyorlanmoqda and offers no lesson', () => {
    const raw: Loose = validRaw();
    raw.words[5].status = 'draft';
    const c = loadCourse(raw);
    const p = progress({ lessons: ['u00l1', 'u00l2', 'u01l1', 'u01l2'], passed: ['u00', 'u01'] });
    expect(unitState(c, p, 'u02')).toBe('preparing');
    expect(nextStep(c, p)).toBeNull();
  });

  it('the hidden unlock opens every playable lesson', () => {
    const p = progress();
    expect(lessonState(course, p, 'u01l2', { unlockAll: true })).toBe('open');
    expect(testState(course, p, 'u01', { unlockAll: true })).toBe('open');
    expect(nextStep(course, p, { unlockAll: true })).toEqual({ kind: 'lesson', lessonId: 'u00l1' });
  });
});

describe('session builder', () => {
  const course = loadCourse(validRaw());

  it('with nothing due, the session is the next new lesson', () => {
    const s = buildSession(course, progress(), T0);
    expect(s.reviews).toEqual([]);
    expect(s.next).toEqual({ kind: 'lesson', lessonId: 'u00l1' });
    expect(s.practice).toEqual([]);
  });

  it('due reviews come first, most overdue first, then the next lesson', () => {
    const cards = [learned('w:hello', T0), learned('w:yes', T0 - 3 * DAY), learned('w:no', T0 - DAY)];
    const now = T0 + 30 * DAY;
    const s = buildSession(course, progress({ lessons: ['u00l1', 'u00l2', 'u01l1'], passed: ['u00'], cards }), now);
    expect(s.reviews).toEqual(['w:yes', 'w:no', 'w:hello']);
    expect(s.next).toEqual({ kind: 'lesson', lessonId: 'u01l2' });
  });

  it('caps reviews at 20 items', () => {
    const raw: Loose = validRaw();
    for (let i = 0; i < 30; i++) {
      raw.words.push({ ...raw.words[0], id: `w${i}`, en: `w${i}`, acceptEn: [`w${i}`] });
    }
    raw.units['02-sonlar.json'].lessons[0].words.push(...Array.from({ length: 30 }, (_, i) => `w${i}`));
    const c = loadCourse(raw);
    const cards = Array.from({ length: 30 }, (_, i) => learned(`w:w${i}` as ItemKey, T0 - i * 1000));
    const s = buildSession(c, progress({ cards }), T0 + 60 * DAY);
    expect(REVIEW_LIMIT).toBe(20);
    expect(s.reviews).toHaveLength(20);
    expect(s.reviews[0]).toBe('w:w29');
  });

  it('ignores cards whose content is no longer approved', () => {
    const raw: Loose = validRaw();
    raw.words[0].status = 'fix';
    const c = loadCourse(raw);
    const s = buildSession(c, progress({ cards: [learned('w:hello'), learned('w:yes')] }), T0 + 30 * DAY);
    expect(s.reviews).toEqual(['w:yes']);
  });

  it('with nothing due and no lesson available, free practice on the weakest items', () => {
    const raw: Loose = validRaw();
    raw.words[5].status = 'draft'; // unit 2 not playable → no next lesson
    const c = loadCourse(raw);
    const weak = reviewCard(learned('w:yes'), Rating.Again, T0 + DAY); // lapsed → low stability
    const strong = reviewCard(learned('w:hello'), Rating.Easy, T0 + 3 * DAY);
    const mid = learned('w:no', T0);
    const p = progress({
      lessons: ['u00l1', 'u00l2', 'u01l1', 'u01l2'],
      passed: ['u00', 'u01'],
      cards: [strong, weak, mid],
    });
    const now = Math.min(weak.due, strong.due, mid.due) - 1;
    const s = buildSession(c, p, now);
    expect(s.reviews).toEqual([]);
    expect(s.next).toBeNull();
    expect(s.practice[0]).toBe('w:yes');
    expect(s.practice).toContain('w:hello');
  });
});
