/**
 * "Bilaman": marking a lesson or a whole unit as known without playing it. See
 * docs/LEARNING.md "Curriculum". The daily budget is derived from the lesson and unit records,
 * so nothing new is stored.
 */
import type { Course } from '../content/loader';
import { dayKey } from './daily';
import { isKind, type ItemKey } from './items';
import { UNIT_TEST_PASS } from './lesson';
import { lessonState, type PathOptions } from './path';
import type { LessonRecord, Progress, UnitRecord } from './progress';
import { KNOWN_STABILITY_DAYS } from './results';
import { newCard, Rating, reviewCard, type CardRecord } from './srs';

/** Skips allowed per learning day: one unit, or up to three lessons. */
export const SKIP_BUDGET = 3;
export const SKIP_COST = { lesson: 1, unit: 3 } as const;

const DAY = 86_400_000;
/** First reviews of known cards are spread over this many days after KNOWN_STABILITY_DAYS. */
const SPREAD_DAYS = 14;

/** A card for an item the learner says they know: yodlangan, first review in 21–34 days. */
export function knownCard(key: ItemKey, now: number, spread: number, spreadDays = SPREAD_DAYS): CardRecord {
  const base = reviewCard(newCard(key, now), Rating.Easy, now);
  const scheduledDays = KNOWN_STABILITY_DAYS + (spread % spreadDays);
  return {
    ...base,
    stability: KNOWN_STABILITY_DAYS,
    scheduledDays,
    elapsedDays: 0,
    due: now + scheduledDays * DAY,
    lastReview: now,
  };
}

/** Cards and lesson records for skipping these lessons. Existing cards and done lessons are left alone. */
export function planSkip(
  course: Course,
  p: Progress,
  lessonIds: string[],
  now: number,
  spreadDays = SPREAD_DAYS,
): { cards: CardRecord[]; lessons: LessonRecord[] } {
  const cards: CardRecord[] = [];
  const lessons: LessonRecord[] = [];
  const seen = new Set<string>();
  for (const id of lessonIds) {
    const lesson = course.lessons.get(id);
    if (!lesson || p.lessons.has(id) || seen.has(id)) continue;
    seen.add(id);
    lessons.push({ id, doneAt: now, times: 0, bestAccuracy: 0 });
    for (const key of lesson.items) {
      if (p.cards.has(key) || seen.has(key)) continue;
      seen.add(key);
      cards.push(knownCard(key, now, cards.length, spreadDays));
    }
  }
  return { cards, lessons };
}

export function skippedUnitRecord(prev: UnitRecord | undefined, id: string, now: number): UnitRecord {
  return { id, passedAt: now, bestScore: prev?.bestScore ?? 0, attempts: prev?.attempts ?? 0 };
}

/** A unit passed without a passing score was skipped. */
function unitSkippedOn(u: UnitRecord, day: string): boolean {
  return u.passedAt !== undefined && u.bestScore < UNIT_TEST_PASS && dayKey(u.passedAt) === day;
}

/**
 * The unit-test score to show on the path. A skipped unit is ticked although its test was never
 * passed, so a failing score is hidden there: next to the tick it would read as a contradiction.
 */
export function testScoreToShow(u: UnitRecord | undefined): number | undefined {
  if (!u || u.attempts === 0) return undefined;
  if (u.passedAt !== undefined && u.bestScore < UNIT_TEST_PASS) return undefined;
  return u.bestScore;
}

/** `placementAt`: skips made at that moment came from the placement test and cost nothing. */
export function skipBudgetLeft(course: Course, p: Progress, now: number, placementAt?: number): number {
  const today = dayKey(now);
  const unitIds = new Set(course.units.map((u) => u.id));
  const unitsToday = new Set([...p.units.values()].filter((u) => unitIds.has(u.id) && u.passedAt !== placementAt && unitSkippedOn(u, today)).map((u) => u.id));
  let lessonsToday = 0;
  for (const l of p.lessons.values()) {
    const lesson = course.lessons.get(l.id);
    if (lesson && l.times === 0 && l.doneAt !== placementAt && dayKey(l.doneAt) === today && !unitsToday.has(lesson.unitId)) lessonsToday++;
  }
  return Math.max(0, SKIP_BUDGET - SKIP_COST.unit * unitsToday.size - SKIP_COST.lesson * lessonsToday);
}

/** The lesson "Bu darsni bilaman" would skip: the unit's first unfinished lesson, if it is open. */
export function lessonToSkip(course: Course, p: Progress, unitId: string, opts: PathOptions = {}): string | null {
  const unit = course.units.find((u) => u.id === unitId);
  const lesson = unit?.lessons.find((l) => !p.lessons.has(l.id));
  if (!lesson) return null;
  return lessonState(course, p, lesson.id, opts) === 'open' ? lesson.id : null;
}

export function canSkipUnit(course: Course, p: Progress, unitId: string): boolean {
  const unit = course.units.find((u) => u.id === unitId);
  return !!unit && unit.playable && p.units.get(unitId)?.passedAt === undefined;
}

export function skipCounts(cards: CardRecord[]): { words: number; letters: number; sounds: number } {
  const count = (kind: 'word' | 'letter' | 'sound') => cards.filter((c) => isKind(c.key, kind)).length;
  return { words: count('word'), letters: count('letter'), sounds: count('sound') };
}
