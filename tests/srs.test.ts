import { describe, expect, it } from 'vitest';
import { Rating } from 'ts-fsrs';
import {
  SRS_CONFIG,
  SessionRatings,
  directionOf,
  isDue,
  isQiyin,
  newCard,
  ratingFor,
  retrievability,
  reviewCard,
  worstRating,
} from '../src/engine/srs';

const DAY = 86_400_000;
const T0 = new Date(2026, 0, 5, 10, 0).getTime();

describe('rating mapping', () => {
  it('wrong → Again, almost → Hard, correct → Good', () => {
    expect(ratingFor('wrong', 'choiceEnUz', 10_000)).toBe(Rating.Again);
    expect(ratingFor('almost', 'typeUzEn', 10_000)).toBe(Rating.Hard);
    expect(ratingFor('correct', 'choiceEnUz', 10_000)).toBe(Rating.Good);
  });

  it('correct and fast → Easy, with per-type thresholds (3 s choice/listen, 6 s typing)', () => {
    expect(ratingFor('correct', 'choiceEnUz', 2_900)).toBe(Rating.Easy);
    expect(ratingFor('correct', 'choiceUzEn', 3_100)).toBe(Rating.Good);
    expect(ratingFor('correct', 'listen', 2_000)).toBe(Rating.Easy);
    expect(ratingFor('correct', 'typeUzEn', 5_900)).toBe(Rating.Easy);
    expect(ratingFor('correct', 'typeUzEn', 6_100)).toBe(Rating.Good);
    expect(ratingFor('correct', 'build', 5_000)).toBe(Rating.Easy);
    // Fast but almost stays Hard; fast but wrong stays Again.
    expect(ratingFor('almost', 'typeUzEn', 1_000)).toBe(Rating.Hard);
    expect(ratingFor('wrong', 'listen', 500)).toBe(Rating.Again);
  });

  it('thresholds live in one config object', () => {
    expect(SRS_CONFIG.fastMs.choiceEnUz).toBe(3000);
    expect(SRS_CONFIG.fastMs.typeUzEn).toBe(6000);
    expect(SRS_CONFIG.desiredRetention).toBe(0.9);
  });
});

describe('per-session worst outcome', () => {
  it('worstRating picks the lowest', () => {
    expect(worstRating(Rating.Good, Rating.Again)).toBe(Rating.Again);
    expect(worstRating(Rating.Easy, Rating.Hard)).toBe(Rating.Hard);
  });

  it('an item seen several times in one session gets one rating: its worst', () => {
    const s = new SessionRatings();
    s.record('w:hello', Rating.Easy);
    s.record('w:hello', Rating.Again);
    s.record('w:hello', Rating.Good);
    s.record('w:yes', Rating.Good);
    expect(s.get('w:hello')).toBe(Rating.Again);
    expect([...s.entries()]).toEqual([
      ['w:hello', Rating.Again],
      ['w:yes', Rating.Good],
    ]);
  });
});

describe('FSRS wrapper', () => {
  it('creates a new card when an item is introduced', () => {
    const c = newCard('w:hello', T0);
    expect(c.key).toBe('w:hello');
    expect(c.reps).toBe(0);
    expect(c.introducedAt).toBe(T0);
  });

  it('schedules days ahead on Good (no same-day learning steps)', () => {
    const c = reviewCard(newCard('w:hello', T0), Rating.Good, T0);
    expect(c.due - T0).toBeGreaterThanOrEqual(DAY);
    expect(isDue(c, T0 + DAY / 2)).toBe(false);
    expect(isDue(c, c.due)).toBe(true);
  });

  it('Easy schedules later than Good, Again sooner', () => {
    const good = reviewCard(newCard('w:a', T0), Rating.Good, T0);
    const easy = reviewCard(newCard('w:a', T0), Rating.Easy, T0);
    const again = reviewCard(newCard('w:a', T0), Rating.Again, T0);
    expect(easy.due).toBeGreaterThan(good.due);
    expect(again.due).toBeLessThan(good.due);
  });

  it('round-trips through plain numbers (storable in IndexedDB and JSON)', () => {
    const c = reviewCard(newCard('w:hello', T0), Rating.Good, T0);
    expect(typeof c.due).toBe('number');
    expect(typeof c.lastReview).toBe('number');
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });

  it('retrievability falls over time', () => {
    const c = reviewCard(newCard('w:hello', T0), Rating.Good, T0);
    expect(retrievability(c, T0 + DAY)).toBeGreaterThan(retrievability(c, T0 + 30 * DAY));
  });
});

describe('direction by stability', () => {
  it('a young card is drilled with recognition, a stable one with recall', () => {
    const young = reviewCard(newCard('w:hello', T0), Rating.Good, T0);
    expect(young.stability).toBeLessThan(SRS_CONFIG.recallStabilityDays);
    expect(directionOf(young)).toBe('recognition');

    let c = young;
    let t = T0;
    while (c.stability < SRS_CONFIG.recallStabilityDays) {
      t = c.due;
      c = reviewCard(c, Rating.Good, t);
    }
    expect(directionOf(c)).toBe('recall');
    expect(SRS_CONFIG.recallStabilityDays).toBe(7);
  });
});

describe('lapses and qiyin', () => {
  it('an item with 3 or more lapses is qiyin', () => {
    let c = reviewCard(newCard('w:hard', T0), Rating.Good, T0);
    expect(isQiyin(c)).toBe(false);
    let t = T0;
    for (let i = 0; i < 3; i++) {
      t = c.due;
      c = reviewCard(c, Rating.Again, t); // lapse
      expect(c.lapses).toBe(i + 1);
      t = c.due;
      c = reviewCard(c, Rating.Good, t); // relearned
    }
    expect(isQiyin(c)).toBe(true);
  });
});
