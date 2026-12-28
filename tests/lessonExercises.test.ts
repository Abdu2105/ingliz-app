import { describe, expect, it } from 'vitest';
import { readRawContent } from '../scripts/content/fsContent';
import { applyReview, exportReview } from '../scripts/content/review';
import { loadCourse } from '../src/content/loader';
import { validateContent } from '../src/content/validate';
import { courseTokens } from '../src/engine/lesson';
import { clone, validRaw, type Loose } from './fixtures/content';
import { formsByGrammar, functionWords } from './fixtures/taughtForms';

const FILE = '01-salomlashish.json';
const exercise = (status?: string) => ({
  id: 'u01l1b9',
  type: 'build',
  uz: 'Salom, men Aliman.',
  en: 'Hello, I am Ali.',
  accept: ['I am Ali, hello.'],
  ...(status ? { status } : {}),
});
function rawWith(status?: string): Loose {
  const raw = clone(validRaw()) as Loose;
  raw.units[FILE].lessons[0].extra = [exercise(status)];
  return raw;
}
const row = (raw: Loose) => exportReview(raw).find((r) => r.kind === 'sentence')!;

describe('a lesson exercise', () => {
  it('needs a status', () => {
    expect(validateContent(rawWith()).errors.join()).toMatch(/status/);
    expect(validateContent(rawWith('draft')).errors).toEqual([]);
  });

  it('is hidden until approved, without closing its lesson or unit', () => {
    const draft = loadCourse(rawWith('draft'));
    expect(draft.exercises.has('u01l1b9')).toBe(false);
    expect(draft.lessons.get('u01l1')!.items).not.toContain('x:u01l1b9');
    expect(draft.units[1]!.playable).toBe(true);
    expect(loadCourse(rawWith('approved')).lessons.get('u01l1')!.items).toContain('x:u01l1b9');
  });

  it('is exported for review and approved with an edited translation', () => {
    const raw = rawWith('draft');
    expect(row(raw)).toMatchObject({ id: 'u01l1b9', en: 'Hello, I am Ali.', uz: 'Salom, men Aliman.', example_en: 'I am Ali, hello.' });
    const res = applyReview(raw, [{ ...row(raw), status: 'ok', uz: 'Salom! Men Aliman.' }]);
    expect(res).toEqual({ changed: ['sentence:u01l1b9'], warnings: [] });
    expect(raw.units[FILE].lessons[0].extra[0]).toMatchObject({ status: 'approved', uz: 'Salom! Men Aliman.' });
    expect(row(raw)).toBeUndefined();
  });

  it('keeps the comment of a fix', () => {
    const raw = rawWith('draft');
    applyReview(raw, [{ ...row(raw), status: 'fix', comment: 'gʻalati gap' }]);
    expect(raw.units[FILE].lessons[0].extra[0]).toMatchObject({ status: 'fix', note: 'gʻalati gap' });
  });
});

describe('shipped lesson exercises', () => {
  const raw = readRawContent() as Loose;
  const units = (Object.values(raw.units) as Loose[]).sort((a, b) => a.order - b.order);

  it('use only what is taught up to their lesson', () => {
    const en = new Map<string, string>(raw.words.map((w: Loose) => [w.id, w.en]));
    const known = new Set(functionWords);
    const unknown: Record<string, string[]> = {};
    for (const u of units) {
      for (const l of u.lessons) {
        for (const w of l.words ?? []) for (const t of courseTokens(en.get(w)!)) known.add(t);
        if (l.grammar) for (const t of formsByGrammar[u.order] ?? []) known.add(t);
        for (const e of l.extra ?? []) {
          const words = [e.en, ...(e.distractors ?? [])].flatMap(courseTokens).filter((t: string) => !known.has(t) && !known.has(t.replace(/s$/, '')) && !known.has(t.replace(/ies$/, 'y')));
          if (words.length) unknown[e.id] = words;
        }
      }
    }
    expect(unknown).toEqual({});
  });

  it('give every unit sentences to build', () => {
    const grammar = new Map(Object.values(raw.grammar).map((g: Loose) => [g.id, g.exercises.length]));
    const without = units.filter((u) => u.order > 0 && !u.lessons.some((l: Loose) => l.extra?.length || grammar.get(l.grammar)));
    expect(without.map((u) => u.order)).toEqual([]);
  });
});
