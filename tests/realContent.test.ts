import { describe, expect, it } from 'vitest';
import { readRawContent } from '../scripts/content/fsContent';
import { loadCourse } from '../src/content/loader';
import { composeLesson, composeUnitTest, type Step } from '../src/engine/lesson';
import { seededRng } from '../src/engine/rng';
import type { ItemKey } from '../src/engine/items';

const course = loadCourse(readRawContent());
const exercises = (steps: Step[]) => steps.flatMap((s) => (s.kind === 'exercise' ? [s.exercise] : []));

describe('shipped content (data/)', () => {
  it('unit 0 and unit 1 are playable; unit 2 is still being prepared', () => {
    expect(course.units.map((u) => [u.id, u.playable])).toEqual([
      ['u00', true],
      ['u01', true],
      ['u02', false],
    ]);
  });

  it('every playable lesson composes 12–16 exercises', () => {
    const introduced = new Set<ItemKey>();
    for (const lesson of course.lessons.values()) {
      for (let seed = 1; seed <= 5; seed++) {
        const n = exercises(composeLesson(lesson.id, { course, introduced, rng: seededRng(seed), audio: true })).length;
        expect(n, `${lesson.id} seed ${seed}`).toBeGreaterThanOrEqual(12);
        expect(n, `${lesson.id} seed ${seed}`).toBeLessThanOrEqual(16);
      }
      lesson.items.forEach((i) => introduced.add(i));
    }
  });

  it('the grammar lesson of unit 1 uses every word exercise type', () => {
    const introduced = new Set<ItemKey>(course.lessons.get('u01l1')!.items);
    for (let seed = 1; seed <= 5; seed++) {
      const steps = composeLesson('u01l2', { course, introduced, rng: seededRng(seed), audio: true });
      expect(steps[0]).toEqual({ kind: 'grammar', topicId: 'to-be-1' });
      expect(steps.some((s) => s.kind === 'flashcard')).toBe(true);
      expect(steps[steps.length - 1]!.kind).toBe('match');
      const types = new Set(exercises(steps).map((e) => e.type));
      for (const t of ['choiceEnUz', 'choiceUzEn', 'listen', 'typeUzEn', 'build']) expect(types.has(t as never)).toBe(true);
    }
  });

  it('the grammar topic has 3 build exercises', () => {
    expect(course.grammar.get('to-be-1')!.exercises.filter((e) => e.type === 'build')).toHaveLength(3);
  });

  it('unit tests compose for both playable units', () => {
    const introduced = new Set<ItemKey>([...course.lessons.values()].flatMap((l) => l.items));
    for (const u of ['u00', 'u01']) {
      expect(composeUnitTest(u, { course, introduced, rng: seededRng(1), audio: true }).length).toBeGreaterThanOrEqual(10);
    }
  });
});
