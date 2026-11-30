import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { openAppDb, MIGRATIONS, DB_VERSION, type Migration } from '../src/storage/db';
import { Repo } from '../src/storage/repo';
import {
  BACKUP_FORMAT,
  backupFileName,
  BACKUP_MIME,
  backupReminderDue,
  createBackup,
  parseBackup,
  shouldRequestPersist,
  BACKUP_REMINDER_DAYS,
} from '../src/storage/backup';
import { defaultMeta, defaultSettings, type AppData } from '../src/storage/schema';
import { newCard, reviewCard, Rating } from '../src/engine/srs';

let n = 0;
const dbName = () => `test-${Date.now()}-${n++}`;
const T0 = new Date(2026, 2, 10, 12).getTime();
const DAY = 86_400_000;

function sampleData(): AppData {
  return {
    settings: { ...defaultSettings(), name: 'Ali', dailyGoalMin: 15, onboarded: true },
    meta: { ...defaultMeta(T0), xp: 42, bestStreak: 3, firstLessonAt: T0, persistRequested: true },
    cards: [reviewCard(newCard('w:hello', T0), Rating.Good, T0), newCard('x:u01l1b1', T0)],
    lessons: [{ id: 'u01l1', doneAt: T0, times: 1, bestAccuracy: 0.9 }],
    units: [{ id: 'u00', passedAt: T0, bestScore: 0.95, attempts: 1 }],
    days: [{ day: '2026-03-10', activeMs: 600_000, goalMet: true, xp: 42, answers: 30, correct: 28 }],
  };
}

describe('IndexedDB storage', () => {
  it('opens at the current schema version with every store', async () => {
    const db = await openAppDb(dbName());
    expect(db.version).toBe(DB_VERSION);
    expect([...db.objectStoreNames].sort()).toEqual(['cards', 'days', 'kv', 'lessons', 'units']);
    db.close();
  });

  it('a fresh database loads defaults', async () => {
    const repo = new Repo(await openAppDb(dbName()));
    const data = await repo.loadAll(T0);
    expect(data.settings).toEqual(defaultSettings());
    expect(data.meta.createdAt).toBe(T0);
    expect(data.cards).toEqual([]);
  });

  it('saves and loads every kind of record', async () => {
    const repo = new Repo(await openAppDb(dbName()));
    const d = sampleData();
    await repo.saveSettings(d.settings);
    await repo.saveMeta(d.meta);
    await repo.putCards(d.cards);
    await repo.putLesson(d.lessons[0]!);
    await repo.putUnit(d.units[0]!);
    await repo.putDay(d.days[0]!);
    expect(await repo.loadAll(T0)).toEqual(d);
  });

  it('runs versioned migrations in order so an update never loses progress', async () => {
    const name = dbName();
    // Version 1 as shipped: write some progress.
    const v1 = MIGRATIONS.filter((m) => m.version === 1);
    const repo1 = new Repo(await openAppDb(name, v1));
    await repo1.putCards([newCard('w:hello', T0)]);
    await repo1.putDay({ day: '2026-03-10', activeMs: 1000, goalMet: false, xp: 1, answers: 1, correct: 1 });
    repo1.close();

    // A later version adds a store and rewrites existing records.
    const v2: Migration = {
      version: 2,
      async migrate(db, tx) {
        db.createObjectStore('notes', { keyPath: 'id' });
        const days = tx.objectStore('days');
        for (const d of await days.getAll()) await days.put({ ...d, migrated: true });
      },
    };
    const db2 = await openAppDb(name, [...v1, v2]);
    expect(db2.version).toBe(2);
    expect(await db2.getAll('cards')).toHaveLength(1);
    expect(await db2.get('days', '2026-03-10')).toMatchObject({ activeMs: 1000, migrated: true });
    db2.close();
  });
});

describe('backup export/import', () => {
  // Chrome on Android shares only allow-listed file types; .json is not one, .txt is.
  it('exports versioned JSON in a text file named inglizcha-zaxira-YYYY-MM-DD.txt', () => {
    const b = createBackup(sampleData(), T0);
    expect(b.app).toBe('inglizcha');
    expect(b.format).toBe(BACKUP_FORMAT);
    expect(b.exportedAt).toBe(new Date(T0).toISOString());
    expect(backupFileName(new Date(2026, 2, 5, 9).getTime())).toBe('inglizcha-zaxira-2026-03-05.txt');
    expect(BACKUP_MIME).toBe('text/plain');
  });

  it('round-trips exactly', () => {
    const d = sampleData();
    const r = parseBackup(JSON.stringify(createBackup(d, T0)));
    if (!r.ok) throw new Error(r.error);
    expect(r.data).toEqual(d);
  });

  it('shows what a file contains before importing', () => {
    const r = parseBackup(JSON.stringify(createBackup(sampleData(), T0)));
    if (!r.ok) throw new Error(r.error);
    expect(r.summary).toEqual({ name: 'Ali', exportedAt: T0, words: 1, items: 2, lessons: 1, xp: 42 });
  });

  it('rejects invalid files', () => {
    expect(parseBackup('not json')).toEqual({ ok: false, error: 'json' });
    expect(parseBackup('{"hello":1}')).toEqual({ ok: false, error: 'notBackup' });
    const b: Record<string, unknown> = { ...createBackup(sampleData(), T0) };
    expect(parseBackup(JSON.stringify({ ...b, format: BACKUP_FORMAT + 1 }))).toEqual({ ok: false, error: 'newer' });
    const broken = createBackup(sampleData(), T0) as unknown as { data: { cards: unknown[] } };
    broken.data.cards = [{ key: 'w:x' }];
    expect(parseBackup(JSON.stringify(broken))).toEqual({ ok: false, error: 'invalid' });
  });

  it('accepts a file with a BOM (re-saved by an editor)', () => {
    const r = parseBackup('﻿' + JSON.stringify(createBackup(sampleData(), T0)));
    expect(r.ok).toBe(true);
  });

  it('export, wipe storage, import: progress identical afterwards', async () => {
    const name = dbName();
    const repo = new Repo(await openAppDb(name));
    await repo.replaceAll(sampleData());
    const before = await repo.loadAll(T0);
    const file = JSON.stringify(createBackup(before, T0 + DAY));

    await repo.clearAll();
    expect((await repo.loadAll(T0 + 2 * DAY)).cards).toEqual([]);

    const parsed = parseBackup(file);
    if (!parsed.ok) throw new Error(parsed.error);
    await repo.replaceAll(parsed.data);
    expect(await repo.loadAll(T0 + 2 * DAY)).toEqual(before);
  });

  it('import replaces progress rather than merging', async () => {
    const repo = new Repo(await openAppDb(dbName()));
    await repo.putCards([newCard('w:extra', T0)]);
    await repo.replaceAll(sampleData());
    expect((await repo.loadAll(T0)).cards.map((c) => c.key).sort()).toEqual(['w:hello', 'x:u01l1b1']);
  });
});

describe('backup reminder and persistent storage', () => {
  it('reminds when the last backup is 14+ days old', () => {
    expect(BACKUP_REMINDER_DAYS).toBe(14);
    const meta = { ...defaultMeta(T0), firstLessonAt: T0, lastBackupAt: T0 };
    expect(backupReminderDue(meta, T0 + 13 * DAY)).toBe(false);
    expect(backupReminderDue(meta, T0 + 14 * DAY)).toBe(true);
  });

  it('with no backup yet, counts from the first finished lesson; nothing to back up → no reminder', () => {
    expect(backupReminderDue(defaultMeta(T0), T0 + 100 * DAY)).toBe(false);
    const meta = { ...defaultMeta(T0), firstLessonAt: T0 + DAY };
    expect(backupReminderDue(meta, T0 + 14 * DAY)).toBe(false);
    expect(backupReminderDue(meta, T0 + 15 * DAY)).toBe(true);
  });

  it('asks for persistent storage after the first finished lesson, once', () => {
    expect(shouldRequestPersist(defaultMeta(T0), 0)).toBe(false);
    expect(shouldRequestPersist(defaultMeta(T0), 1)).toBe(true);
    expect(shouldRequestPersist({ ...defaultMeta(T0), persistRequested: true }, 3)).toBe(false);
  });
});
