import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/state';
import { loadCourse } from '../src/content/loader';
import type { ItemKey } from '../src/engine/items';
import { SessionLog } from '../src/engine/results';
import { lessonXp } from '../src/engine/xp';
import { backupReminderDue } from '../src/storage/backup';
import { openAppDb } from '../src/storage/db';
import { Repo } from '../src/storage/repo';
import { AppDataSchema, defaultMeta, defaultSettings, type AppData } from '../src/storage/schema';
import { knownCard } from '../src/engine/skip';
import { validRaw } from './fixtures/content';

let n = 0;
const T0 = new Date(2026, 2, 10, 12).getTime();
const DAY = 86_400_000;
const MIN = 60_000;

function data(patch: Partial<AppData> = {}): AppData {
  return {
    settings: { ...defaultSettings(), onboarded: true, dailyGoalMin: 10 },
    meta: { ...defaultMeta(T0 - 30 * DAY), persistRequested: true },
    cards: [],
    lessons: [],
    units: [],
    days: [],
    ...patch,
  };
}

async function makeApp(start: AppData = data()): Promise<{ app: App; repo: Repo }> {
  const repo = new Repo(await openAppDb(`app-${n++}`));
  await repo.replaceAll(start);
  return { app: new App(loadCourse(validRaw()), repo, await repo.loadAll(Date.now())), repo };
}

/** A session log; `wrong` holds the positions of the wrong answers. */
function log(items: string[], wrong: number[] = []): SessionLog {
  const l = new SessionLog();
  items.forEach((item, i) => {
    l.record({ item: item as ItemKey, type: 'choiceEnUz', outcome: wrong.includes(i) ? 'wrong' : 'correct', ms: 3000 });
  });
  return l;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe('App.finishLesson', () => {
  it('adds the lesson XP once to the total and to today, and saves the lesson', async () => {
    const { app, repo } = await makeApp(data({ meta: { ...defaultMeta(T0), xp: 10 } }));
    const l = log(['w:hello', 'w:goodbye', 'w:yes', 'w:no'], [3]);
    const out = await app.finishLesson('u01l1', l);

    const xp = lessonXp({ correct: 3, mistakes: 1 });
    expect(out.xp).toBe(xp);
    expect(app.meta.xp).toBe(10 + xp);
    expect(app.today().xp).toBe(xp);
    expect(app.today().answers).toBe(4);
    expect(app.today().correct).toBe(3);
    expect(out.toWatch).toEqual(['w:no']);

    const saved = await repo.loadAll(T0);
    expect(saved.meta.xp).toBe(10 + xp);
    expect(saved.meta.firstLessonAt).toBe(T0);
    expect(saved.lessons.map((r) => r.id)).toEqual(['u01l1']);
    expect(saved.cards.map((c) => c.key).sort()).toEqual(['w:goodbye', 'w:hello', 'w:no', 'w:yes', 'x:u01l1b1']);
    expect(saved.days[0]!.xp).toBe(xp);
  });

  it('keeps the first lesson time on later lessons', async () => {
    const { app } = await makeApp(data({ meta: { ...defaultMeta(T0), firstLessonAt: T0 - DAY } }));
    await app.finishLesson('u01l1', log(['w:hello']));
    expect(app.meta.firstLessonAt).toBe(T0 - DAY);
  });

  it('reports the goal as just met once, and raises the best streak', async () => {
    const yesterday = { day: '2026-03-09', activeMs: 10 * MIN, goalMet: true, xp: 5, answers: 5, correct: 5 };
    const { app, repo } = await makeApp(data({ days: [yesterday], meta: { ...defaultMeta(T0), bestStreak: 1 } }));
    expect(await app.addActiveTime(9 * MIN)).toBe(false);
    expect(await app.addActiveTime(2 * MIN)).toBe(true);
    expect(app.meta.bestStreak).toBe(2);
    expect(await app.addActiveTime(5 * MIN)).toBe(false);
    expect((await repo.loadAll(T0)).meta.bestStreak).toBe(2);
  });
});

describe('App.recordReviewAnswer', () => {
  it('gives +1 XP per accepted answer and counts every answer', async () => {
    const { app } = await makeApp();
    await app.recordReviewAnswer('correct');
    await app.recordReviewAnswer('almost');
    await app.recordReviewAnswer('wrong');
    expect(app.meta.xp).toBe(2);
    expect(app.today()).toMatchObject({ answers: 3, correct: 2, xp: 2 });
  });
});

describe('App.finishTest', () => {
  const ten = ['w:hello', 'w:goodbye', 'w:yes', 'w:no', 'w:name', 'w:hello', 'w:goodbye', 'w:yes', 'w:no', 'w:name'];

  it('passes at 80% and saves the unit record', async () => {
    const { app, repo } = await makeApp();
    const out = await app.finishTest('u01', log(ten, [3, 4]));
    expect(out.score).toBe(0.8);
    expect(out.passed).toBe(true);
    expect((await repo.loadAll(T0)).units[0]).toMatchObject({ id: 'u01', passedAt: T0, attempts: 1 });
  });

  it('fails below 80% without marking the unit passed', async () => {
    const { app } = await makeApp();
    const out = await app.finishTest('u01', log(ten.slice(0, 5), [3, 4]));
    expect(out.passed).toBe(false);
    expect(app.units.get('u01')?.passedAt).toBeUndefined();
  });

  it('adds test XP to the total and today without double counting', async () => {
    const { app } = await makeApp();
    const out = await app.finishTest('u01', log(ten.slice(0, 5)));
    expect(out.xp).toBe(lessonXp({ correct: 5, mistakes: 0 }));
    expect(app.meta.xp).toBe(out.xp);
    expect(app.today().xp).toBe(out.xp);
  });

  it('turns uzRead off once, on first passing the last A1 unit', async () => {
    const { app } = await makeApp();
    const first = await app.finishTest('u02', log(ten));
    expect(first.uzReadTurnedOff).toBe(true);
    expect(app.settings.uzRead).toBe(false);
    expect(app.meta.uzReadAutoOffDone).toBe(true);

    await app.updateSettings({ uzRead: true });
    const again = await app.finishTest('u02', log(ten));
    expect(again.uzReadTurnedOff).toBe(false);
    expect(app.settings.uzRead).toBe(true);
  });

  it('leaves uzRead alone when passing an earlier unit', async () => {
    const { app } = await makeApp();
    const out = await app.finishTest('u01', log(ten));
    expect(out.uzReadTurnedOff).toBe(false);
    expect(app.settings.uzRead).toBe(true);
  });
});

describe('App skipping ("Bilaman")', () => {
  it('skips the open lesson: known cards, a record played 0 times, no XP or study time', async () => {
    const { app, repo } = await makeApp();
    expect(await app.skipLesson('u00l1')).toBe(true);
    expect(app.lessons.get('u00l1')).toEqual({ id: 'u00l1', doneAt: T0, times: 0, bestAccuracy: 0 });
    expect(app.cards.get('l:a')!.stability).toBe(21);
    expect(app.cards.get('l:b')!.stability).toBe(21);
    expect(app.meta.xp).toBe(0);
    expect(app.today()).toEqual(emptyDayFor(app));
    expect(app.skipBudgetLeft()).toBe(2);

    const saved = await repo.loadAll(T0);
    expect(saved.lessons).toEqual([{ id: 'u00l1', doneAt: T0, times: 0, bestAccuracy: 0 }]);
    expect(saved.cards.map((c) => c.key).sort()).toEqual(['l:a', 'l:b']);
    expect(saved.days).toEqual([]);
  });

  it('refuses a lesson that is not the next open one', async () => {
    const { app, repo } = await makeApp();
    expect(await app.skipLesson('u00l2')).toBe(false);
    expect(await app.skipLesson('u01l1')).toBe(false);
    expect(app.lessons.size).toBe(0);
    expect((await repo.loadAll(T0)).cards).toEqual([]);
  });

  it('allows three lessons a day', async () => {
    const { app } = await makeApp(data({ settings: { ...defaultSettings(), onboarded: true, unlockAll: true } }));
    expect(await app.skipLesson('u00l1')).toBe(true);
    expect(await app.skipLesson('u00l2')).toBe(true);
    expect(await app.skipLesson('u01l1')).toBe(true);
    expect(app.skipBudgetLeft()).toBe(0);
    expect(await app.skipLesson('u01l2')).toBe(false);
    expect(app.lessons.has('u01l2')).toBe(false);
  });

  it('skips a locked unit with all its lessons, then nothing more that day', async () => {
    const { app, repo } = await makeApp();
    expect(await app.skipUnit('u01')).toBe(true);
    expect(app.lessons.get('u01l1')!.times).toBe(0);
    expect(app.lessons.get('u01l2')!.times).toBe(0);
    expect(app.units.get('u01')).toEqual({ id: 'u01', passedAt: T0, bestScore: 0, attempts: 0 });
    expect(app.wordsMet().map((w) => w.id).sort()).toEqual(['goodbye', 'hello', 'name', 'no', 'yes']);
    expect(app.skipBudgetLeft()).toBe(0);
    expect(await app.skipUnit('u02')).toBe(false);
    expect(await app.skipLesson('u00l1')).toBe(false);
    expect((await repo.loadAll(T0)).units.map((u) => u.id)).toEqual(['u01']);
  });

  it('refuses a unit after a lesson was skipped today, and allows it the next day', async () => {
    const { app } = await makeApp();
    await app.skipLesson('u00l1');
    expect(await app.skipUnit('u01')).toBe(false);
    vi.setSystemTime(T0 + DAY);
    expect(await app.skipUnit('u01')).toBe(true);
  });

  it('starts the backup reminder clock with the first skip, and keeps it on later ones', async () => {
    const { app, repo } = await makeApp();
    await app.skipLesson('u00l1');
    vi.setSystemTime(T0 + DAY);
    await app.skipUnit('u01');
    expect(app.meta.firstLessonAt).toBe(T0);
    const saved = await repo.loadAll(T0);
    expect(saved.meta.firstLessonAt).toBe(T0);
    expect(backupReminderDue(saved.meta, T0 + 14 * DAY)).toBe(true);
  });

  it('refuses a unit already passed', async () => {
    const { app } = await makeApp(data({ units: [{ id: 'u00', passedAt: T0 - DAY, bestScore: 1, attempts: 1 }] }));
    expect(await app.skipUnit('u00')).toBe(false);
    expect(app.skipBudgetLeft()).toBe(3);
  });

  it('counts a unit skipped after a failed test', async () => {
    const { app } = await makeApp(data({ units: [{ id: 'u00', bestScore: 0.5, attempts: 1 }] }));
    expect(await app.skipUnit('u00')).toBe(true);
    expect(app.units.get('u00')).toEqual({ id: 'u00', passedAt: T0, bestScore: 0.5, attempts: 1 });
    expect(app.skipBudgetLeft()).toBe(0);
  });

  it('leaves existing cards as they are', async () => {
    const own = { ...knownCard('w:hello', T0 - 5 * DAY, 0), stability: 3, lapses: 2 };
    const { app } = await makeApp(data({ cards: [own] }));
    await app.skipUnit('u01');
    expect(app.cards.get('w:hello')).toEqual(own);
  });

  it('never switches uzRead off, even for the last A1 unit', async () => {
    const { app } = await makeApp();
    expect(await app.skipUnit('u02')).toBe(true);
    expect(app.settings.uzRead).toBe(true);
    expect(app.meta.uzReadAutoOffDone).toBe(false);
  });

  it('switches uzRead off when the last A1 unit is really passed after a skip', async () => {
    const { app } = await makeApp();
    await app.skipUnit('u02');
    const out = await app.finishTest('u02', log(['w:one', 'w:one', 'w:one', 'w:one', 'w:one']));
    expect(out.uzReadTurnedOff).toBe(true);
    expect(app.settings.uzRead).toBe(false);
  });

  it('previews what a skip marks', async () => {
    const { app } = await makeApp();
    expect(app.skipPreview(['u01l1', 'u01l2'])).toEqual({ words: 5, letters: 0, sounds: 0 });
    expect(app.skipPreview(['u00l1'])).toEqual({ words: 0, letters: 2, sounds: 0 });
  });

  it('exports skip records that a backup import accepts', async () => {
    const { app } = await makeApp();
    await app.skipUnit('u01');
    expect(() => AppDataSchema.parse(app.exportData())).not.toThrow();
  });
});

function emptyDayFor(app: App) {
  return { day: app.todayKey(), activeMs: 0, goalMet: false, xp: 0, answers: 0, correct: 0 };
}

describe('backup reminder start', () => {
  const lesson = (id: string, doneAt: number) => ({ id, doneAt, times: 0, bestAccuracy: 0 });
  const lessons = [lesson('u00l2', T0 - 3 * DAY), lesson('u00l1', T0 - 20 * DAY)];

  it('is taken from the earliest lesson when older data lacks it', async () => {
    const { app } = await makeApp(data({ lessons }));
    expect(app.meta.firstLessonAt).toBe(T0 - 20 * DAY);
    expect(backupReminderDue(app.meta, T0)).toBe(true);
  });

  it('is also filled in for an imported backup', async () => {
    const { app } = await makeApp();
    await app.replaceAll(data({ lessons }));
    expect(app.meta.firstLessonAt).toBe(T0 - 20 * DAY);
  });
});

describe('App.applyPlacement', () => {
  const result = { passed: 1, total: 3, startUnitId: 'u02', skills: [] };

  it('skips every earlier unit at once, beyond the daily limit and without using it up', async () => {
    const { app, repo } = await makeApp();
    await app.applyPlacement(result, true);
    expect([...app.units.keys()].sort()).toEqual(['u00', 'u01']);
    expect([...app.lessons.keys()].sort()).toEqual(['u00l1', 'u00l2', 'u01l1', 'u01l2']);
    expect(app.meta.xp).toBe(0);
    expect(app.today()).toEqual(emptyDayFor(app));
    expect(app.skipBudgetLeft()).toBe(3);
    const saved = await repo.loadAll(T0);
    expect(saved.meta.placement).toEqual({ at: T0, passed: 1, total: 3, skippedAt: T0 });
    expect(saved.meta.firstLessonAt).toBe(T0);
    expect(saved.units.map((u) => u.id)).toEqual(['u00', 'u01']);
    expect(AppDataSchema.safeParse(app.exportData()).success).toBe(true);
  });

  it('still counts a "Bilaman" skip made the same day', async () => {
    const { app } = await makeApp();
    await app.applyPlacement(result, true);
    vi.setSystemTime(T0 + MIN);
    expect(await app.skipLesson('u02l1')).toBe(true);
    expect(app.skipBudgetLeft()).toBe(2);
  });

  it('keeps lessons, units and cards the learner already has', async () => {
    const own = { ...knownCard('w:hello', T0 - 5 * DAY, 0), stability: 3 };
    const lesson = { id: 'u01l1', doneAt: T0 - DAY, times: 2, bestAccuracy: 1 };
    const { app } = await makeApp(data({ cards: [own], lessons: [lesson] }));
    await app.applyPlacement(result, true);
    expect(app.cards.get('w:hello')).toEqual(own);
    expect(app.lessons.get('u01l1')).toEqual(lesson);
  });

  it('does not charge the first test when it is retaken the same day', async () => {
    const { app } = await makeApp();
    await app.applyPlacement({ ...result, startUnitId: 'u01' }, true);
    vi.setSystemTime(T0 + 60 * MIN);
    await app.applyPlacement(result, true);
    expect([...app.units.keys()].sort()).toEqual(['u00', 'u01']);
    expect(app.meta.placement!.at).toBe(T0 + 60 * MIN);
    expect(app.skipBudgetLeft()).toBe(3);
  });

  it('dates skips made on a later day to that day', async () => {
    const { app } = await makeApp();
    await app.applyPlacement({ ...result, startUnitId: 'u01' }, true);
    vi.setSystemTime(T0 + DAY);
    await app.applyPlacement(result, true);
    expect(app.units.get('u01')!.passedAt).toBe(T0 + DAY);
    expect(app.skipBudgetLeft()).toBe(3);
  });

  it('only remembers the result when the learner wants to study everything', async () => {
    const { app } = await makeApp();
    await app.applyPlacement(result, false);
    expect(app.meta.placement).toEqual({ at: T0, passed: 1, total: 3 });
    expect(app.lessons.size + app.units.size + app.cards.size).toBe(0);
    expect(app.meta.firstLessonAt).toBeUndefined();
  });
});
