/** Turning answers into progress: ratings, cards, XP, day and lesson records. */
import type { Course, CourseLesson } from '../content/loader';
import type { DayRecord } from '../storage/schema';
import type { Outcome } from './answer';
import { goalReached } from './daily';
import { isKind, type ItemKey } from './items';
import type { LessonRecord, UnitRecord } from './progress';
import { UNIT_TEST_PASS } from './lesson';
import { newCard, Rating, ratingFor, reviewCard, SessionRatings, type CardRecord, type ExerciseType } from './srs';
import { lessonXp, XP } from './xp';

export interface Answer {
  item: ItemKey;
  type: ExerciseType;
  outcome: Outcome;
  /** Time from showing the exercise to answering. */
  ms: number;
}

export class SessionLog {
  readonly answers: Answer[] = [];
  readonly ratings = new SessionRatings();

  record(a: Answer): void {
    this.answers.push(a);
    this.ratings.record(a.item, ratingFor(a.outcome, a.type, a.ms));
  }

  /** Accepted answers (correct or almost). */
  get correct(): number {
    return this.answers.filter((a) => a.outcome !== 'wrong').length;
  }

  get mistakes(): number {
    return this.answers.filter((a) => a.outcome === 'wrong').length;
  }

  get accuracy(): number {
    return this.answers.length ? this.correct / this.answers.length : 1;
  }

  /** Items answered wrong or almost at least once, in first-seen order. */
  toWatch(): ItemKey[] {
    return [...new Set(this.answers.filter((a) => a.outcome !== 'correct').map((a) => a.item))];
  }
}

/**
 * A finished lesson: every introduced item gets a card, and every drilled item one rating (its worst
 * outcome). Items introduced but never drilled are rated Good. Nothing is written for an abandoned lesson.
 */
export function commitLesson(
  lesson: CourseLesson,
  log: SessionLog,
  cards: ReadonlyMap<ItemKey, CardRecord>,
  now: number,
): { cards: CardRecord[]; xp: number } {
  const keys = new Set<ItemKey>([...lesson.items, ...[...log.ratings.entries()].map(([k]) => k)]);
  const out: CardRecord[] = [];
  for (const key of keys) {
    if (isKind(key, 'text')) continue;
    const card = cards.get(key) ?? newCard(key, now);
    out.push(reviewCard(card, log.ratings.get(key) ?? Rating.Good, now));
  }
  return { cards: out, xp: lessonXp({ correct: log.correct, mistakes: log.mistakes }) };
}

/**
 * Reviews keep their ratings even if the learner leaves, so each answer is committed at once.
 * Only the first answer for an item rates it (it is also the worst, since a wrong answer is re-asked).
 * Returns the updated card, or null when this item was already rated in this session.
 */
export function commitReviewAnswer(card: CardRecord, log: SessionLog, answer: Answer, now: number): CardRecord | null {
  const alreadyRated = log.ratings.has(answer.item);
  log.record(answer);
  if (alreadyRated) return null;
  return reviewCard(card, ratingFor(answer.outcome, answer.type, answer.ms), now);
}

export function emptyDay(day: string): DayRecord {
  return { day, activeMs: 0, goalMet: false, xp: 0, answers: 0, correct: 0 };
}

export function addActiveTime(d: DayRecord, ms: number, goalMinutes: number): DayRecord {
  const activeMs = d.activeMs + ms;
  return { ...d, activeMs, goalMet: d.goalMet || goalReached(activeMs, goalMinutes) };
}

export function addAnswerToDay(d: DayRecord, outcome: Outcome): DayRecord {
  const ok = outcome !== 'wrong';
  return { ...d, answers: d.answers + 1, correct: d.correct + (ok ? 1 : 0), xp: d.xp + (ok ? XP.correctAnswer : 0) };
}

export function addXpToDay(d: DayRecord, xp: number): DayRecord {
  return { ...d, xp: d.xp + xp };
}

export function nextLessonRecord(prev: LessonRecord | undefined, id: string, accuracy: number, now: number): LessonRecord {
  return {
    id,
    doneAt: prev?.doneAt ?? now,
    times: (prev?.times ?? 0) + 1,
    bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracy),
  };
}

export function nextUnitRecord(prev: UnitRecord | undefined, id: string, score: number, now: number): UnitRecord {
  const rec: UnitRecord = {
    id,
    bestScore: Math.max(prev?.bestScore ?? 0, score),
    attempts: (prev?.attempts ?? 0) + 1,
  };
  const passedAt = prev?.passedAt ?? (score >= UNIT_TEST_PASS ? now : undefined);
  if (passedAt !== undefined) rec.passedAt = passedAt;
  return rec;
}

export type WordStatus = 'new' | 'learning' | 'known';
/** Stability (days) from which a word counts as yodlangan. */
export const KNOWN_STABILITY_DAYS = 21;

/** Stability comes first: a card marked known ("Bilaman") has one rep but is yodlangan. */
export function wordStatus(card: CardRecord): WordStatus {
  if (card.stability >= KNOWN_STABILITY_DAYS) return 'known';
  return card.reps <= 1 ? 'new' : 'learning';
}

/** uzRead switches off automatically, once, when the learner passes the last A1 unit. */
export function shouldAutoDisableUzRead(course: Course, passedUnitId: string, alreadyDone: boolean): boolean {
  if (alreadyDone) return false;
  const a1 = course.units.filter((u) => u.cefr === 'A1');
  return a1.length > 0 && a1[a1.length - 1]!.id === passedUnitId;
}
