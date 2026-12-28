/**
 * Shapes of everything the app stores on the device. The same schemas validate backup files on import.
 */
import { z } from 'zod';
import type { CardRecord } from '../engine/srs';
import type { LessonRecord, UnitRecord } from '../engine/progress';

export const Settings = z.object({
  name: z.string().default(''),
  dailyGoalMin: z.union([z.literal(5), z.literal(10), z.literal(15)]).default(10),
  accent: z.enum(['us', 'gb']).default('us'),
  uzRead: z.boolean().default(true),
  theme: z.enum(['auto', 'light', 'dark']).default('auto'),
  sfx: z.boolean().default(true),
  onboarded: z.boolean().default(false),
  /** The hidden "Hammasini ochish" switch. */
  unlockAll: z.boolean().default(false),
});
export type Settings = z.infer<typeof Settings>;

export const Meta = z.object({
  createdAt: z.number(),
  xp: z.number().int().min(0).default(0),
  bestStreak: z.number().int().min(0).default(0),
  lastBackupAt: z.number().optional(),
  /** First finished or skipped lesson; the backup reminder counts from it. */
  firstLessonAt: z.number().optional(),
  persistRequested: z.boolean().default(false),
  /** uzRead was switched off once after the last A1 unit; never switched off automatically again. */
  uzReadAutoOffDone: z.boolean().default(false),
  /** The last placement test. `skippedAt` marks the skips made from it (they are outside the daily limit). */
  placement: z
    .object({
      at: z.number(),
      passed: z.number().int().min(0),
      total: z.number().int().min(1),
      skippedAt: z.number().optional(),
    })
    .optional(),
});
export type Meta = z.infer<typeof Meta>;

export const CardRecordSchema = z.object({
  key: z.string().regex(/^[wxls]:.+$/),
  due: z.number(),
  stability: z.number(),
  difficulty: z.number(),
  elapsedDays: z.number(),
  scheduledDays: z.number(),
  learningSteps: z.number(),
  reps: z.number().int(),
  lapses: z.number().int(),
  state: z.number().int().min(0).max(3),
  lastReview: z.number().optional(),
  introducedAt: z.number(),
});

export const LessonRecordSchema = z.object({
  id: z.string(),
  doneAt: z.number(),
  times: z.number().int(),
  bestAccuracy: z.number(),
});

export const UnitRecordSchema = z.object({
  id: z.string(),
  passedAt: z.number().optional(),
  bestScore: z.number(),
  attempts: z.number().int(),
});

export const DayRecordSchema = z.object({
  /** Learning day "YYYY-MM-DD" (starts 04:00). */
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  activeMs: z.number().min(0),
  goalMet: z.boolean(),
  xp: z.number().int().min(0),
  answers: z.number().int().min(0),
  correct: z.number().int().min(0),
});
export type DayRecord = z.infer<typeof DayRecordSchema>;

export const AppDataSchema = z.object({
  settings: Settings,
  meta: Meta,
  cards: z.array(CardRecordSchema),
  lessons: z.array(LessonRecordSchema),
  units: z.array(UnitRecordSchema),
  days: z.array(DayRecordSchema),
});


export interface AppData {
  settings: Settings;
  meta: Meta;
  cards: CardRecord[];
  lessons: LessonRecord[];
  units: UnitRecord[];
  days: DayRecord[];
}

export function defaultSettings(): Settings {
  return Settings.parse({});
}

export function defaultMeta(now: number): Meta {
  return Meta.parse({ createdAt: now });
}
