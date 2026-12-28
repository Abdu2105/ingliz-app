import { describe, expect, it } from 'vitest';
import { applyReview, exportReview } from '../scripts/content/review';
import { readRawContent } from '../scripts/content/fsContent';
import { loadCourse } from '../src/content/loader';
import { validateContent } from '../src/content/validate';
import { composeLesson, courseTokens, linesToSay, requeueStep, type Step } from '../src/engine/lesson';
import { lessonState } from '../src/engine/path';
import { emptyProgress } from '../src/engine/progress';
import { commitLesson, SessionLog } from '../src/engine/results';
import { seededRng } from '../src/engine/rng';
import { clone, validRaw, type Loose } from './fixtures/content';
import { formsByGrammar, functionWords } from './fixtures/taughtForms';

const reading = (status = 'approved') => ({
  status,
  lines: [{ who: 'Ali', en: 'Hello, my name is Ali.', uz: 'Salom, mening ismim Ali.' }, { en: 'Goodbye!', uz: 'Xayr!' }],
  questions: ['Kim?', 'Nima?', 'Qayerda?', 'Qachon?'].map((uz) => ({ uz, answer: 'a', wrong: ['b', 'c', 'd'] })),
});
function rawWith(r: Loose): Loose {
  const raw = clone(validRaw()) as Loose;
  raw.units['01-salomlashish.json'].lessons.push({ id: 'u01r', title: 'Oʻqish', reading: r });
  return raw;
}
const course = loadCourse(rawWith(reading()));
const compose = (audio: boolean) => composeLesson('u01r', { course, introduced: new Set(), rng: seededRng(1), audio });
const types = (steps: Step[]) => steps.map((s) => (s.kind === 'exercise' ? (s.exercise.type === 'passage' ? s.exercise.mode : s.exercise.type) : s.kind));

describe('reading and listening lesson', () => {
  it('goes from sentences to listening, reading and the translation', () => {
    expect(types(compose(true))).toEqual([...Array(5).fill('sentence'), 'listen', 'listen', 'text', 'read', 'read', 'text']);
    const texts = compose(true).filter((s) => s.kind === 'text');
    expect(texts.map((s) => s.translated)).toEqual([false, true]);
  });

  it('shows everything in writing when there is no voice', () => {
    const steps = compose(false);
    expect(types(steps)).toEqual([...Array(5).fill('sentence'), 'text', 'read', 'read', 'read', 'read', 'text']);
    expect(steps.every((s) => s.kind !== 'exercise' || s.exercise.type !== 'sentence' || !s.exercise.audio)).toBe(true);
  });

  it('ends with three lines to say aloud when the learner can hear and record', () => {
    const steps = composeLesson('u01r', { course, introduced: new Set(), rng: seededRng(1), audio: true, record: true });
    expect(types(steps).slice(-2)).toEqual(['text', 'speak']);
    expect(types(composeLesson('u01r', { course, introduced: new Set(), rng: seededRng(1), audio: false, record: true }))).not.toContain('speak');
    const missed = steps[5]!;
    requeueStep(steps, missed);
    expect(types(steps).slice(-3)).toEqual(['listen', 'text', 'speak']);
  });

  it('picks short lines that are more than a word or two, in the order of the text', () => {
    const line = (en: string) => ({ en, uz: en });
    const lines = ['Hello!', 'I am at home with my family today.', 'I am happy.', 'Yes, I am.', 'We drink tea with milk.'].map(line);
    expect(linesToSay(lines).map((l) => l.en)).toEqual(['I am happy.', 'Yes, I am.', 'We drink tea with milk.']);
    expect(linesToSay(lines.slice(0, 2)).map((l) => l.en)).toEqual(['Hello!', 'I am at home with my family today.']);
  });

  it('rates no cards but counts the answers', () => {
    const log = new SessionLog();
    for (const s of compose(true)) if (s.kind === 'exercise') log.record({ item: s.exercise.item, type: s.exercise.type, outcome: 'wrong', ms: 1 });
    expect(commitLesson(course.lessons.get('u01r')!, log, new Map(), 0).cards).toEqual([]);
    expect(log.mistakes).toBe(9);
    expect(new Set(log.answers.map((a) => a.item)).size).toBe(9);
  });

  it('is hidden while its text is not approved, and the unit stays playable', () => {
    const draft = loadCourse(rawWith(reading('draft')));
    expect(draft.lessons.has('u01r')).toBe(false);
    expect(draft.units[1]!.playable).toBe(true);
    expect(draft.units[1]!.lessons.map((l) => l.id)).toEqual(['u01l1', 'u01l2']);
  });

  it('is rejected with repeated options or anything else to teach', () => {
    const r = reading() as Loose;
    r.questions[0].wrong[0] = 'a';
    expect(validateContent(rawWith(r)).errors.join()).toMatch(/u01r: repeated options/);
    const raw = rawWith(reading());
    raw.units['01-salomlashish.json'].lessons.at(-1).words = ['one'];
    expect(validateContent(raw).errors.join()).toMatch(/reading lesson/);
  });
});

describe('a reading lesson in a unit already passed', () => {
  it('is open even when a newer lesson before it is not done', () => {
    const p = { ...emptyProgress(), units: new Map([['u01', { id: 'u01', passedAt: 1, bestScore: 1, attempts: 1 }]]) };
    expect(lessonState(course, p, 'u01r')).toBe('open');
    expect(lessonState(course, emptyProgress(), 'u01r')).toBe('locked');
  });
});

describe('requeueStep', () => {
  it('asks a missed question again before the translation or the match round, else at the end', () => {
    const steps = compose(true);
    const missed = steps[5]!;
    requeueStep(steps, missed);
    expect(steps.at(-2)).toBe(missed);
    expect(steps.at(-1)).toMatchObject({ kind: 'text', translated: true });
    const lesson: Step[] = [missed, { kind: 'match', pairs: [] }];
    requeueStep(lesson, missed);
    expect(lesson.map((s) => s.kind)).toEqual(['exercise', 'exercise', 'match']);
    const review: Step[] = [missed];
    requeueStep(review, missed);
    expect(review).toHaveLength(2);
  });
});

describe('reviewing a text', () => {
  it('exports a draft and approves it, taking edited translations', () => {
    const raw = rawWith(reading('draft'));
    const row = exportReview(raw).find((r) => r.kind === 'text')!;
    expect(row.id).toBe('u01r');
    expect(row.example_en).toBe('Ali: Hello, my name is Ali.\nGoodbye!');
    expect(row.uz).toContain('✓ a');
    const res = applyReview(raw, [{ ...row, status: 'ok', example_uz: 'Ali: Salom, ismim Ali.\nXayr!' }]);
    expect(res).toEqual({ changed: ['text:u01r'], warnings: [] });
    const r = raw.units['01-salomlashish.json'].lessons.at(-1).reading;
    expect(r.status).toBe('approved');
    expect(r.lines[0].uz).toBe('Salom, ismim Ali.');
  });
  it('keeps the comment of a fix', () => {
    const raw = rawWith(reading('draft'));
    const row = exportReview(raw).find((r) => r.kind === 'text')!;
    applyReview(raw, [{ ...row, status: 'fix', comment: '2-savol oson' }]);
    expect(raw.units['01-salomlashish.json'].lessons.at(-1).reading).toMatchObject({ status: 'fix', note: '2-savol oson' });
  });
});

describe('shipped texts', () => {
  it('use only vocabulary taught up to their unit', () => {
    const raw = readRawContent() as Loose;
    const en = new Map<string, string>(raw.words.map((w: Loose) => [w.id, w.en]));
    const known = new Set(functionWords);
    let texts = 0;
    const unknown: Record<string, string[]> = {};
    for (const u of (Object.values(raw.units) as Loose[]).sort((a, b) => a.order - b.order)) {
      for (const l of u.lessons) for (const w of l.words ?? []) for (const t of courseTokens(en.get(w)!)) known.add(t);
      for (const t of formsByGrammar[u.order] ?? []) known.add(t);
      for (const l of u.lessons) {
        if (!l.reading) continue;
        texts++;
        const words = l.reading.lines.flatMap((x: Loose) => courseTokens(x.en)).filter((t: string) => !known.has(t) && !known.has(t.replace(/s$/, '')));
        if (words.length) unknown[l.id] = words;
      }
    }
    expect(unknown).toEqual({});
    expect(texts).toBeGreaterThanOrEqual(9);
  });
});
