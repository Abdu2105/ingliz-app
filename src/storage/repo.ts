/** Reads and writes the learner's data in IndexedDB. */
import type { AppDb } from './db';
import { AppDataSchema, defaultMeta, defaultSettings, Meta, Settings, type AppData, type DayRecord } from './schema';
import type { CardRecord } from '../engine/srs';
import type { LessonRecord, UnitRecord } from '../engine/progress';

const STORES = ['kv', 'cards', 'lessons', 'units', 'days'] as const;

export class Repo {
  constructor(private readonly db: AppDb) {}

  close(): void {
    this.db.close();
  }

  async loadAll(now: number): Promise<AppData> {
    const tx = this.db.transaction([...STORES], 'readonly');
    const [settings, meta, cards, lessons, units, days] = await Promise.all([
      tx.objectStore('kv').get('settings'),
      tx.objectStore('kv').get('meta'),
      tx.objectStore('cards').getAll(),
      tx.objectStore('lessons').getAll(),
      tx.objectStore('units').getAll(),
      tx.objectStore('days').getAll(),
    ]);
    await tx.done;
    return {
      settings: settings ? Settings.parse(settings) : defaultSettings(),
      meta: meta ? Meta.parse(meta) : defaultMeta(now),
      cards: cards as CardRecord[],
      lessons: lessons as LessonRecord[],
      units: units as UnitRecord[],
      days: days as DayRecord[],
    };
  }

  async saveSettings(s: Settings): Promise<void> {
    await this.db.put('kv', s, 'settings');
  }

  async saveMeta(m: Meta): Promise<void> {
    await this.db.put('kv', m, 'meta');
  }

  async putCards(cards: CardRecord[]): Promise<void> {
    const tx = this.db.transaction('cards', 'readwrite');
    await Promise.all([...cards.map((c) => tx.store.put(c)), tx.done]);
  }

  async putLesson(l: LessonRecord): Promise<void> {
    await this.db.put('lessons', l);
  }

  async putUnit(u: UnitRecord): Promise<void> {
    await this.db.put('units', u);
  }

  async putDay(d: DayRecord): Promise<void> {
    await this.db.put('days', d);
  }

  /** Replace all progress in one transaction (used by import). */
  async replaceAll(data: AppData): Promise<void> {
    const valid = AppDataSchema.parse(data);
    const tx = this.db.transaction([...STORES], 'readwrite');
    const ops: Promise<unknown>[] = STORES.map((s) => tx.objectStore(s).clear());
    ops.push(tx.objectStore('kv').put(valid.settings, 'settings'));
    ops.push(tx.objectStore('kv').put(valid.meta, 'meta'));
    for (const c of valid.cards) ops.push(tx.objectStore('cards').put(c));
    for (const l of valid.lessons) ops.push(tx.objectStore('lessons').put(l));
    for (const u of valid.units) ops.push(tx.objectStore('units').put(u));
    for (const d of valid.days) ops.push(tx.objectStore('days').put(d));
    await Promise.all([...ops, tx.done]);
  }

  async clearAll(): Promise<void> {
    const tx = this.db.transaction([...STORES], 'readwrite');
    await Promise.all([...STORES.map((s) => tx.objectStore(s).clear()), tx.done]);
  }
}
