/** Backup files: export, validation and import summary. See docs/PRODUCT.md "Backup". */
import { z } from 'zod';
import { isKind } from '../engine/items';
import { AppDataSchema, type AppData, type Meta } from './schema';

export const BACKUP_FORMAT = 1;
export const BACKUP_REMINDER_DAYS = 14;
/**
 * The JSON is saved as a .txt file: Chrome on Android lets the Web Share API share only
 * allow-listed file types, and .json/application/json is not on the list, so a .json file
 * could only be downloaded, never sent to Telegram.
 */
export const BACKUP_MIME = 'text/plain';

export interface BackupFile {
  app: 'inglizcha';
  format: number;
  exportedAt: string;
  data: AppData;
}

const Envelope = z.object({
  app: z.literal('inglizcha'),
  format: z.number().int(),
  exportedAt: z.iso.datetime(),
  data: z.unknown(),
});

export interface BackupSummary {
  name: string;
  exportedAt: number;
  /** Words met. */
  words: number;
  /** All scheduled items (words, sentences, letters, sounds). */
  items: number;
  lessons: number;
  xp: number;
}

export type ParseResult =
  | { ok: true; data: AppData; summary: BackupSummary }
  | { ok: false; error: 'json' | 'notBackup' | 'newer' | 'invalid' };

export function createBackup(data: AppData, now: number): BackupFile {
  return { app: 'inglizcha', format: BACKUP_FORMAT, exportedAt: new Date(now).toISOString(), data };
}

const pad = (n: number) => String(n).padStart(2, '0');

export function backupFileName(now: number): string {
  const d = new Date(now);
  return `inglizcha-zaxira-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.txt`;
}

/**
 * Older backup formats are upgraded here, one step per format version, before validation.
 * Format 1 is the first, so there is nothing to upgrade yet.
 */
function upgrade(format: number, data: unknown): unknown {
  void format;
  return data;
}

export function parseBackup(text: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return { ok: false, error: 'json' };
  }
  const env = Envelope.safeParse(json);
  if (!env.success) return { ok: false, error: 'notBackup' };
  if (env.data.format > BACKUP_FORMAT) return { ok: false, error: 'newer' };
  const parsed = AppDataSchema.safeParse(upgrade(env.data.format, env.data.data));
  if (!parsed.success) return { ok: false, error: 'invalid' };
  const data = parsed.data as AppData;
  return {
    ok: true,
    data,
    summary: {
      name: data.settings.name,
      exportedAt: Date.parse(env.data.exportedAt),
      words: data.cards.filter((c) => isKind(c.key, 'word')).length,
      items: data.cards.length,
      lessons: data.lessons.length,
      xp: data.meta.xp,
    },
  };
}

export function daysSince(ts: number, now: number): number {
  return Math.floor((now - ts) / 86_400_000);
}

/** Gentle reminder when the last backup (or, with none yet, the first lesson) is 14+ days old. */
export function backupReminderDue(meta: Meta, now: number): boolean {
  const since = meta.lastBackupAt ?? meta.firstLessonAt;
  return since !== undefined && daysSince(since, now) >= BACKUP_REMINDER_DAYS;
}

/** navigator.storage.persist() is requested once, after the first finished lesson. */
export function shouldRequestPersist(meta: Meta, lessonsDone: number): boolean {
  return !meta.persistRequested && lessonsDone >= 1;
}
