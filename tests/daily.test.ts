import { describe, expect, it } from 'vitest';
import { ActiveTimer, addDays, dayKey, isoWeekKey, computeStreak, goalReached } from '../src/engine/daily';
import { XP, lessonXp } from '../src/engine/xp';

const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();

describe('day boundary at 04:00', () => {
  it('the day starts at 04:00 local time', () => {
    expect(dayKey(at(2026, 3, 10, 4, 0))).toBe('2026-03-10');
    expect(dayKey(at(2026, 3, 10, 23, 59))).toBe('2026-03-10');
    expect(dayKey(at(2026, 3, 11, 1, 30))).toBe('2026-03-10'); // late evening counts for that evening
    expect(dayKey(at(2026, 3, 11, 3, 59))).toBe('2026-03-10');
    expect(dayKey(at(2026, 3, 11, 4, 0))).toBe('2026-03-11');
  });

  it('crosses month and year boundaries', () => {
    expect(dayKey(at(2026, 1, 1, 2))).toBe('2025-12-31');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('ISO weeks start on Monday', () => {
    expect(isoWeekKey('2026-03-09')).toBe(isoWeekKey('2026-03-15')); // Mon..Sun
    expect(isoWeekKey('2026-03-15')).not.toBe(isoWeekKey('2026-03-16'));
    expect(isoWeekKey('2027-01-01')).toBe('2026-W53'); // Friday belongs to the last week of 2026
  });
});

describe('active time', () => {
  it('counts time between inputs', () => {
    const t = new ActiveTimer();
    t.start(0);
    t.input(10_000);
    t.input(25_000);
    expect(t.take(30_000)).toBe(30_000);
  });

  it('pauses after 60 s without input', () => {
    const t = new ActiveTimer();
    t.start(0);
    t.input(5_000);
    // nothing for 5 minutes: only 60 s after the last input count
    expect(t.take(305_000)).toBe(65_000);
    // input resumes counting from there
    t.input(310_000);
    expect(t.take(320_000)).toBe(10_000);
  });

  it('pauses while the page is hidden', () => {
    const t = new ActiveTimer();
    t.start(0);
    t.input(10_000);
    t.setHidden(true, 20_000);
    t.setHidden(false, 500_000);
    t.input(510_000);
    expect(t.take(510_000)).toBe(30_000);
  });

  it('stops counting after stop()', () => {
    const t = new ActiveTimer();
    t.start(0);
    t.input(10_000);
    t.stop(20_000);
    expect(t.take(50_000)).toBe(20_000);
    expect(t.take(60_000)).toBe(0);
  });

  it('take() returns time since the previous take', () => {
    const t = new ActiveTimer();
    t.start(0);
    t.input(10_000);
    expect(t.take(10_000)).toBe(10_000);
    t.input(15_000);
    expect(t.take(15_000)).toBe(5_000);
  });

  it('goal is reached at goal minutes of active time', () => {
    expect(goalReached(9 * 60_000 + 59_999, 10)).toBe(false);
    expect(goalReached(10 * 60_000, 10)).toBe(true);
  });
});

describe('streak with weekly muzlatish', () => {
  const met = (...days: string[]) => new Map(days.map((d) => [d, true]));

  it('counts consecutive days where the goal was met, including today', () => {
    expect(computeStreak(met('2026-03-10', '2026-03-11', '2026-03-12'), '2026-03-12').current).toBe(3);
  });

  it('today not yet met does not break the streak', () => {
    expect(computeStreak(met('2026-03-10', '2026-03-11'), '2026-03-12').current).toBe(2);
  });

  it('one missed day per ISO week is frozen automatically', () => {
    // Tue 10, Wed 11 missed, Thu 12
    const r = computeStreak(met('2026-03-10', '2026-03-12'), '2026-03-12');
    expect(r.current).toBe(2);
    expect(r.frozen).toEqual(['2026-03-11']);
  });

  it('a second missed day in the same ISO week breaks the streak', () => {
    // Mon 9, Tue 10 missed, Wed 11, Thu 12 missed, Fri 13
    const r = computeStreak(met('2026-03-09', '2026-03-11', '2026-03-13'), '2026-03-13');
    expect(r.current).toBe(2); // Wed + Fri, Thu frozen; Tue cannot be frozen
    expect(r.frozen).toEqual(['2026-03-12']);
  });

  it('freezes do not accumulate: two missed days in a row break it', () => {
    // Fri 6, Sat 7 + Sun 8 missed (same week), Mon 9
    expect(computeStreak(met('2026-03-06', '2026-03-09'), '2026-03-09').current).toBe(1);
    // Sun 15 (week 11) and Mon 16 (week 12) missed: a freeze covers a single missed day only
    expect(computeStreak(met('2026-03-14', '2026-03-17'), '2026-03-17').current).toBe(1);
  });

  it('each new ISO week gets its own freeze', () => {
    // missed Wed 11 (week 11) and Wed 18 (week 12)
    const days = met('2026-03-10', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15', '2026-03-16', '2026-03-17', '2026-03-19');
    const r = computeStreak(days, '2026-03-19');
    expect(r.current).toBe(8);
    expect(r.frozen).toEqual(['2026-03-18', '2026-03-11']);
  });

  it('yesterday missed and today pending is frozen, so the streak survives', () => {
    expect(computeStreak(met('2026-03-10'), '2026-03-12').current).toBe(1);
  });

  it('no days → 0', () => {
    expect(computeStreak(new Map(), '2026-03-12').current).toBe(0);
  });
});

describe('XP', () => {
  it('+1 per correct answer, +5 per finished lesson, +5 more with no mistakes', () => {
    expect(XP.correctAnswer).toBe(1);
    expect(lessonXp({ correct: 12, mistakes: 0 })).toBe(12 + 5 + 5);
    expect(lessonXp({ correct: 10, mistakes: 2 })).toBe(10 + 5);
  });
});
