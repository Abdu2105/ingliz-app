/** The learner's progress as the engine sees it. Storage keeps the same records. */
import type { ItemKey } from './items';
import type { CardRecord } from './srs';

export interface LessonRecord {
  id: string;
  doneAt: number;
  /** How many times the lesson was finished. */
  times: number;
  bestAccuracy: number;
}

export interface UnitRecord {
  id: string;
  /** Set once the unit test is passed. */
  passedAt?: number;
  bestScore: number;
  attempts: number;
}

export interface Progress {
  cards: ReadonlyMap<ItemKey, CardRecord>;
  lessons: ReadonlyMap<string, LessonRecord>;
  units: ReadonlyMap<string, UnitRecord>;
}

export function emptyProgress(): Progress {
  return { cards: new Map(), lessons: new Map(), units: new Map() };
}
