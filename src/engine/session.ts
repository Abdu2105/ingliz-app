/** What the Boshlash button starts. See docs/LEARNING.md "Session". */
import type { Course } from '../content/loader';
import { parseItemKey, type ItemKey } from './items';
import { nextStep, type NextStep, type PathOptions } from './path';
import type { Progress } from './progress';
import { isDue, retrievability } from './srs';

export const REVIEW_LIMIT = 20;
export const PRACTICE_LIMIT = 10;

export interface SessionPlan {
  /** Due reviews, most overdue first (at most REVIEW_LIMIT). */
  reviews: ItemKey[];
  /** The next new lesson or unit test, played after the reviews. */
  next: NextStep | null;
  /** Free practice on the weakest items, only when nothing is due and nothing new is available. */
  practice: ItemKey[];
}

/** True when the item's content is still approved and playable. */
export function itemAvailable(course: Course, key: ItemKey): boolean {
  const { kind, id } = parseItemKey(key);
  switch (kind) {
    case 'word':
      return course.words.has(id);
    case 'exercise':
      return course.exercises.has(id);
    case 'letter':
      return course.letters.has(id);
    case 'sound':
      return course.sounds.has(id);
    case 'text':
      return false;
  }
}

export function dueItems(course: Course, p: Progress, now: number): ItemKey[] {
  return [...p.cards.values()]
    .filter((c) => isDue(c, now) && itemAvailable(course, c.key))
    .sort((a, b) => a.due - b.due)
    .map((c) => c.key);
}

export function weakestItems(course: Course, p: Progress, now: number, limit = PRACTICE_LIMIT): ItemKey[] {
  return [...p.cards.values()]
    .filter((c) => itemAvailable(course, c.key))
    .map((c) => ({ key: c.key, r: retrievability(c, now) }))
    .sort((a, b) => a.r - b.r)
    .slice(0, limit)
    .map((x) => x.key);
}

export function buildSession(course: Course, p: Progress, now: number, opts: PathOptions = {}): SessionPlan {
  const reviews = dueItems(course, p, now).slice(0, REVIEW_LIMIT);
  const next = nextStep(course, p, opts);
  const practice = reviews.length === 0 && next === null ? weakestItems(course, p, now) : [];
  return { reviews, next, practice };
}
