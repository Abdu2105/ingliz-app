import { describe, expect, it } from 'vitest';
import { readRawContent } from '../scripts/content/fsContent';
import { loadCourse } from '../src/content/loader';
import type { RawContent } from '../src/content/schema';
import { composeLesson, composeUnitTest, UNIT_TEST_MAX, type Step } from '../src/engine/lesson';
import { seededRng } from '../src/engine/rng';
import type { ItemKey } from '../src/engine/items';

/* eslint-disable @typescript-eslint/no-explicit-any */
const raw = readRawContent();
const course = loadCourse(raw);

/** The same content with every draft/fix entry treated as approved: the course as it will ship once reviewed. */
function allApproved(r: RawContent): RawContent {
  const c = structuredClone(r) as any;
  for (const w of c.words) w.status = 'approved';
  for (const g of Object.values(c.grammar) as any[]) g.status = 'approved';
  for (const l of c.sounds.letters) l.status = 'approved';
  for (const s of c.sounds.sounds) s.status = 'approved';
  for (const u of Object.values(c.units) as any[]) for (const l of u.lessons) {
    if (l.reading) l.reading.status = 'approved';
    for (const e of l.extra ?? []) e.status = 'approved';
  }
  return c;
}
const full = loadCourse(allApproved(raw));

const exercises = (steps: Step[]) => steps.flatMap((s) => (s.kind === 'exercise' ? [s.exercise] : []));

describe('shipped content (data/)', () => {
  it('a unit is playable exactly when everything it teaches is approved', () => {
    const approved = (list: any[]) => new Set(list.filter((x) => x.status === 'approved').map((x) => x.id));
    const words = approved(raw.words as any[]);
    const grammar = approved(Object.values(raw.grammar));
    const letters = approved((raw.sounds as any).letters);
    const sounds = approved((raw.sounds as any).sounds);
    for (const u of Object.values(raw.units) as any[]) {
      const ready =
        u.lessons.every(
          (l: any) =>
            (l.words ?? []).every((id: string) => words.has(id)) &&
            (l.letters ?? []).every((id: string) => letters.has(id)) &&
            (l.sounds ?? []).every((id: string) => sounds.has(id)),
        ) && (u.grammar ?? []).every((id: string) => grammar.has(id));
      expect(course.units.find((x) => x.id === u.id)?.playable, u.id).toBe(ready);
    }
  });

  it('has no gap: units 0–27 are A1, the ones after them A2', () => {
    expect(full.units.length).toBeGreaterThanOrEqual(28);
    expect(full.units.map((u) => u.order)).toEqual(full.units.map((_, i) => i));
    expect(full.units.map((u) => u.cefr)).toEqual(full.units.map((u) => (u.order <= 27 ? 'A1' : 'A2')));
    expect(full.units.every((u) => u.playable)).toBe(true);
  });

  it('once approved, every lesson composes 12–16 exercises', () => {
    const introduced = new Set<ItemKey>();
    for (const lesson of full.lessons.values()) {
      if (lesson.reading) continue; // 5 sentences and 4 questions, see reading.test.ts
      for (let seed = 1; seed <= 3; seed++) {
        const n = exercises(composeLesson(lesson.id, { course: full, introduced, rng: seededRng(seed), audio: true })).length;
        expect(n, `${lesson.id} seed ${seed}`).toBeGreaterThanOrEqual(12);
        expect(n, `${lesson.id} seed ${seed}`).toBeLessThanOrEqual(16);
      }
      lesson.items.forEach((i) => introduced.add(i));
    }
  });

  it('a sound lesson drills every minimal pair from both sides', () => {
    const soundLessons = [...full.lessons.values()].filter((l) => l.sounds.length);
    expect(soundLessons.length).toBeGreaterThan(0);
    for (const lesson of soundLessons) {
      const asked = new Set(
        exercises(composeLesson(lesson.id, { course: full, introduced: new Set(), rng: seededRng(1), audio: true })).map((e) =>
          e.type === 'sound' ? e.answer : '',
        ),
      );
      for (const id of lesson.sounds) {
        for (const [a, b] of full.sounds.get(id)!.pairs) {
          expect(asked.has(a.en) && asked.has(b.en), `${lesson.id} ${id} ${a.en}/${b.en}`).toBe(true);
        }
      }
    }
  });

  it('the grammar lesson of unit 1 uses every word exercise type', () => {
    const introduced = new Set<ItemKey>(full.lessons.get('u01l1')!.items);
    for (let seed = 1; seed <= 5; seed++) {
      const steps = composeLesson('u01l2', { course: full, introduced, rng: seededRng(seed), audio: true });
      expect(steps[0]).toEqual({ kind: 'grammar', topicId: 'to-be-1' });
      expect(steps.some((s) => s.kind === 'flashcard')).toBe(true);
      expect(steps[steps.length - 1]!.kind).toBe('match');
      const types = new Set(exercises(steps).map((e) => e.type));
      for (const t of ['choiceEnUz', 'choiceUzEn', 'listen', 'typeUzEn', 'build']) expect(types.has(t as never)).toBe(true);
    }
  });

  it('every grammar topic has 3 build exercises', () => {
    for (const g of full.grammar.values()) expect(g.exercises.filter((e) => e.type === 'build'), g.id).toHaveLength(3);
  });

  it('a unit test asks at most 20 questions, each about a different item, mixing every kind the unit teaches', () => {
    expect(UNIT_TEST_MAX).toBe(20);
    const introduced = new Set<ItemKey>([...full.lessons.values()].flatMap((l) => l.items));
    for (const u of full.units) {
      for (let seed = 1; seed <= 3; seed++) {
        const test = composeUnitTest(u.id, { course: full, introduced, rng: seededRng(seed), audio: true });
        const where = `${u.id} seed ${seed}`;
        expect(test.length, where).toBeLessThanOrEqual(UNIT_TEST_MAX);
        expect(new Set(test.map((e) => e.item)).size, where).toBe(test.length);
        const kinds = new Set(test.map((e) => e.item.split(':')[0]));
        if (u.lessons.some((l) => l.exercises.length)) expect(kinds.has('x'), where).toBe(true);
        if (u.lessons.some((l) => l.letters.length)) expect(kinds.has('l'), where).toBe(true);
        if (u.lessons.some((l) => l.sounds.length)) expect(kinds.has('s'), where).toBe(true);
      }
    }
    const unit0 = composeUnitTest(full.units[0]!.id, { course: full, introduced, rng: seededRng(1), audio: true });
    expect(unit0).toHaveLength(UNIT_TEST_MAX);
  });

  it('once approved, every unit test composes', () => {
    const introduced = new Set<ItemKey>([...full.lessons.values()].flatMap((l) => l.items));
    for (const u of full.units) {
      expect(composeUnitTest(u.id, { course: full, introduced, rng: seededRng(1), audio: true }).length, u.id).toBeGreaterThanOrEqual(10);
    }
  });
});
