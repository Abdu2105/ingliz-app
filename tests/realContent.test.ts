import { describe, expect, it } from 'vitest';
import { readRawContent } from '../scripts/content/fsContent';
import { loadCourse } from '../src/content/loader';
import type { RawContent } from '../src/content/schema';
import { composeLesson, composeUnitTest, type Step } from '../src/engine/lesson';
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

  it('the plan is fully built: units 0–27 in order', () => {
    expect(full.units.map((u) => u.order)).toEqual(Array.from({ length: 28 }, (_, i) => i));
    expect(full.units.every((u) => u.playable)).toBe(true);
  });

  it('once approved, every lesson composes 12–16 exercises', () => {
    const introduced = new Set<ItemKey>();
    for (const lesson of full.lessons.values()) {
      for (let seed = 1; seed <= 3; seed++) {
        const n = exercises(composeLesson(lesson.id, { course: full, introduced, rng: seededRng(seed), audio: true })).length;
        expect(n, `${lesson.id} seed ${seed}`).toBeGreaterThanOrEqual(12);
        expect(n, `${lesson.id} seed ${seed}`).toBeLessThanOrEqual(16);
      }
      lesson.items.forEach((i) => introduced.add(i));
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

  it('once approved, every unit test composes', () => {
    const introduced = new Set<ItemKey>([...full.lessons.values()].flatMap((l) => l.items));
    for (const u of full.units) {
      expect(composeUnitTest(u.id, { course: full, introduced, rng: seededRng(1), audio: true }).length, u.id).toBeGreaterThanOrEqual(10);
    }
  });
});
