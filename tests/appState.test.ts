import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app/state';
import { loadCourse } from '../src/content/loader';
import type { ItemKey } from '../src/engine/items';
import { SessionLog } from '../src/engine/results';
import { lessonXp } from '../src/engine/xp';
import { openAppDb } from '../src/storage/db';
import { Repo } from '../src/storage/repo';
import { defaultMeta, defaultSettings, type AppData } from '../src/storage/schema';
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
