/**
 * Spaced repetition: a thin wrapper over ts-fsrs. See docs/LEARNING.md "Items and spaced repetition".
 * Cards are stored as plain objects with epoch-millisecond dates so they go straight into
 * IndexedDB and backup files.
 */
import { createEmptyCard, forgetting_curve, fsrs, generatorParameters, Rating, State, type Card, type Grade } from 'ts-fsrs';
import type { Outcome } from './answer';
import type { ItemKey } from './items';

export type ExerciseType = 'choiceEnUz' | 'choiceUzEn' | 'listen' | 'typeUzEn' | 'build' | 'sound' | 'sentence' | 'passage';

export const SRS_CONFIG = {
  desiredRetention: 0.9,
  /** Stability (days) at which recall exercises take over from recognition. */
  recallStabilityDays: 7,
  /** Lapses at which an item is marked qiyin. */
  qiyinLapses: 3,
  /** A correct answer faster than this is rated Easy. */
  fastMs: {
    choiceEnUz: 3000,
    choiceUzEn: 3000,
    listen: 3000,
    sound: 3000,
    // Reading lessons rate no cards.
    sentence: 0,
    passage: 0,
    typeUzEn: 6000,
    build: 6000,
  } satisfies Record<ExerciseType, number>,
} as const;

/**
 * Short-term (minute) learning steps are off: in-lesson repetition covers the first exposures,
 * and a learner who studies once a day should not get reviews due ten minutes later.
 */
const scheduler = fsrs(
  generatorParameters({
    request_retention: SRS_CONFIG.desiredRetention,
    enable_short_term: false,
    enable_fuzz: false,
  }),
);

export { Rating };
export type { Grade };

export interface CardRecord {
  key: ItemKey;
  due: number;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  state: State;
  lastReview?: number;
  /** When the item was first introduced in a lesson. */
  introducedAt: number;
}

function toFsrs(c: CardRecord): Card {
  const card: Card = {
    due: new Date(c.due),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsedDays,
    scheduled_days: c.scheduledDays,
    learning_steps: c.learningSteps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
  };
  if (c.lastReview !== undefined) card.last_review = new Date(c.lastReview);
  return card;
}

function fromFsrs(key: ItemKey, introducedAt: number, card: Card): CardRecord {
  const rec: CardRecord = {
    key,
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    introducedAt,
  };
  if (card.last_review) rec.lastReview = card.last_review.getTime();
  return rec;
}

export function newCard(key: ItemKey, now: number): CardRecord {
  return fromFsrs(key, now, createEmptyCard(new Date(now)));
}

export function reviewCard(card: CardRecord, rating: Grade, now: number): CardRecord {
  const { card: next } = scheduler.next(toFsrs(card), new Date(now), rating);
  return fromFsrs(card.key, card.introducedAt, next);
}

export function isDue(card: CardRecord, now: number): boolean {
  return card.due <= now;
}

/**
 * Probability of recall now (0–1), using fractional days so items reviewed the same day still
 * differ. A never-reviewed card counts as 0.
 */
export function retrievability(card: CardRecord, now: number): number {
  if (card.state === State.New || card.lastReview === undefined) return 0;
  const elapsedDays = Math.max(0, (now - card.lastReview) / 86_400_000);
  return forgetting_curve(scheduler.parameters.w, elapsedDays, card.stability);
}

export function ratingFor(outcome: Outcome, type: ExerciseType, elapsedMs: number): Grade {
  if (outcome === 'wrong') return Rating.Again;
  if (outcome === 'almost') return Rating.Hard;
  return elapsedMs < SRS_CONFIG.fastMs[type] ? Rating.Easy : Rating.Good;
}

export function worstRating(a: Grade, b: Grade): Grade {
  return a < b ? a : b;
}

export type Direction = 'recognition' | 'recall';

export function directionOf(card: CardRecord | undefined): Direction {
  return card && card.stability >= SRS_CONFIG.recallStabilityDays ? 'recall' : 'recognition';
}

export function isQiyin(card: CardRecord): boolean {
  return card.lapses >= SRS_CONFIG.qiyinLapses;
}

/** Collects one rating per item for a session: the worst outcome seen. Insertion order is kept. */
export class SessionRatings {
  private readonly ratings = new Map<ItemKey, Grade>();

  record(item: ItemKey, rating: Grade): void {
    const prev = this.ratings.get(item);
    this.ratings.set(item, prev === undefined ? rating : worstRating(prev, rating));
  }

  get(item: ItemKey): Grade | undefined {
    return this.ratings.get(item);
  }

  has(item: ItemKey): boolean {
    return this.ratings.has(item);
  }

  entries(): IterableIterator<[ItemKey, Grade]> {
    return this.ratings.entries();
  }

  get size(): number {
    return this.ratings.size;
  }
}
