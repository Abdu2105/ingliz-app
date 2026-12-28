/**
 * The placement test ("Daraja testi"): stages of 10 questions, from the easiest units up, ending at
 * the first stage that is not passed. See docs/LEARNING.md "Placement test".
 */
import type { Course } from '../content/loader';
import type { Word } from '../content/schema';
import { itemKey, type ItemKey } from './items';
import { buildExercise, OPTIONS, wordExercise, type ComposeContext, type Exercise } from './lesson';
import type { Progress } from './progress';
import { shuffle, type Rng } from './rng';

export type Skill = 'words' | 'listening' | 'grammar' | 'reading';
export const SKILLS: readonly Skill[] = ['words', 'listening', 'grammar', 'reading'];

export type PlacementQuestion =
  | { kind: 'exercise'; skill: Skill; exercise: Exercise }
  /** Hear a sentence, pick its Uzbek meaning. */
  | { kind: 'sentence'; skill: 'listening'; item: ItemKey; audio: string; options: string[]; answer: string }
  /** Read a passage, answer an Uzbek question about it. */
  | { kind: 'reading'; skill: 'reading'; text: string; question: string; options: string[]; answer: string };

const PLAN = { words: 3, listenWords: 1, listenSentences: 2, grammar: 2, reading: 2 } as const;
export const STAGE_QUESTIONS = 10;
/** A stage is passed with 8 of 10; the third mistake ends the test. */
export const STAGE_MAX_WRONG = 2;

const REVIEWS_PER_DAY = 10;
const MIN_SPREAD_DAYS = 14;

export interface PlacementOptions {
  rng: Rng;
  /** False when the device has no English voice: listening becomes word questions. */
  audio: boolean;
}

export interface PlacementResult {
  /** Stages passed, out of `total`. */
  passed: number;
  total: number;
  /** The unit to start from; null when the whole course is known. */
  startUnitId: string | null;
  /** Skills that were asked, in SKILLS order. */
  skills: { skill: Skill; correct: number; asked: number }[];
}

/** Orders of the first and last unit a stage asks about. Unit 0 (letters) is never asked. */
function stageRange(course: Course, stage: number): { from: number; to: number } {
  const orderOf = (i: number) => course.units.find((u) => u.id === course.placement[i]!.through)!.order;
  return { from: stage === 0 ? 1 : orderOf(stage - 1) + 1, to: orderOf(stage) };
}

/** Levels can only be measured when every unit can be played. */
export function placementAvailable(course: Course): boolean {
  return course.placement.length > 0 && course.units.every((u) => u.playable);
}

const FUNCTION_WORDS = "a an the is are am was were do does did don't isn't and or but not me him us them to of for with i'm it's he's she's".split(' ');
const tokens = (s: string) => s.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);

export function composeStage(course: Course, stage: number, { rng, audio }: PlacementOptions): PlacementQuestion[] {
  const { from, to } = stageRange(course, stage);
  const upTo = course.units.filter((u) => u.order <= to);
  const own = upTo.filter((u) => u.order >= from).flatMap((u) => u.lessons);
  const ctx: ComposeContext = { course, introduced: new Set(upTo.flatMap((u) => u.lessons.flatMap((l) => l.items))), rng, audio };

  const passage = course.placement[stage]!.passage;
  const reading: PlacementQuestion[] = (passage?.questions ?? []).slice(0, PLAN.reading).map((q) => ({
    kind: 'reading',
    skill: 'reading',
    text: passage!.text,
    question: q.uz,
    options: shuffle([q.answer, ...q.wrong], rng),
    answer: q.answer,
  }));
  const grammar: PlacementQuestion[] = shuffle(own.flatMap((l) => l.exercises), rng)
    .slice(0, PLAN.grammar)
    .map((e) => ({ kind: 'exercise', skill: 'grammar', exercise: buildExercise(e, ctx) }));

  const pool = shuffle([...new Set(own.flatMap((l) => l.words))], rng).map((id) => course.words.get(id)!);
  const listening: PlacementQuestion[] = [];
  if (audio) {
    const known = new Set([...FUNCTION_WORDS, ...upTo.flatMap((u) => u.lessons.flatMap((l) => l.words.flatMap((w) => tokens(course.words.get(w)!.en))))]);
    for (const w of takeSentences(pool, known)) listening.push(sentenceQuestion(w, own, ctx));
    const w = pool.shift()!;
    listening.unshift({ kind: 'exercise', skill: 'listening', exercise: wordExercise('listen', w, ctx) });
  }
  // Whatever could not be asked (no voice, passage not approved) becomes word questions.
  const wordCount = STAGE_QUESTIONS - listening.length - grammar.length - reading.length;
  const words: PlacementQuestion[] = pool
    .slice(0, wordCount)
    .map((w, i) => ({ kind: 'exercise', skill: 'words', exercise: wordExercise(i % 2 === 0 ? 'choiceEnUz' : 'choiceUzEn', w, ctx) }));
  return [...words, ...listening, ...grammar, ...reading];
}

/** Takes words out of the pool whose first example stays closest to the vocabulary taught so far. */
function takeSentences(pool: Word[], known: ReadonlySet<string>): Word[] {
  const unknown = (w: Word) => tokens(w.examples[0]!.en).filter((t) => !known.has(t) && !known.has(t.replace(/e?s$/, ''))).length;
  const picked = pool
    .map((w) => ({ w, n: unknown(w) }))
    .sort((a, b) => a.n - b.n)
    .slice(0, PLAN.listenSentences)
    .map((x) => x.w);
  for (const w of picked) pool.splice(pool.indexOf(w), 1);
  return picked;
}

function sentenceQuestion(word: Word, lessons: Course['units'][number]['lessons'], ctx: ComposeContext): PlacementQuestion {
  const { en, uz } = word.examples[0]!;
  const others = shuffle([...new Set(lessons.flatMap((l) => l.words).map((id) => ctx.course.words.get(id)!.examples[0]!.uz))], ctx.rng)
    .filter((s) => s !== uz)
    .slice(0, OPTIONS - 1);
  return { kind: 'sentence', skill: 'listening', item: itemKey('word', word.id), audio: en, options: shuffle([uz, ...others], ctx.rng), answer: uz };
}

/** One attempt at the test: ask `current`, report with `answer`, until `current` is null. */
export class PlacementRun {
  private stage = 0;
  private pos = 0;
  private wrong = 0;
  private questions: PlacementQuestion[];
  private readonly counts = new Map<Skill, { correct: number; asked: number }>();

  constructor(
    private readonly course: Course,
    private readonly options: PlacementOptions,
  ) {
    this.questions = composeStage(course, 0, options);
  }

  get current(): PlacementQuestion | null {
    return this.questions[this.pos] ?? null;
  }

  /** Where the learner is, for the progress bar. */
  get position(): { stage: number; stages: number; question: number; questions: number } {
    return { stage: this.stage, stages: this.course.placement.length, question: this.pos, questions: STAGE_QUESTIONS };
  }

  answer(correct: boolean): void {
    const q = this.current;
    if (!q) return;
    const c = this.counts.get(q.skill) ?? { correct: 0, asked: 0 };
    this.counts.set(q.skill, { correct: c.correct + (correct ? 1 : 0), asked: c.asked + 1 });
    if (!correct) this.wrong++;
    this.pos++;
    if (this.wrong > STAGE_MAX_WRONG) {
      this.questions = [];
    } else if (this.pos >= this.questions.length) {
      this.stage++;
      this.pos = 0;
      this.wrong = 0;
      this.questions = this.stage < this.course.placement.length ? composeStage(this.course, this.stage, this.options) : [];
    }
  }

  result(): PlacementResult {
    const total = this.course.placement.length;
    const from = this.stage === 0 ? 0 : this.stage < total ? stageRange(this.course, this.stage).from : null;
    return {
      passed: this.stage,
      total,
      startUnitId: from === null ? null : this.course.units.find((u) => u.order >= from)!.id,
      skills: SKILLS.flatMap((skill) => {
        const c = this.counts.get(skill);
        return c ? [{ skill, ...c }] : [];
      }),
    };
  }
}

/** Units before the starting unit that are not passed yet: what "skip" would mark as learned. */
export function placementUnits(course: Course, p: Progress, startUnitId: string | null): string[] {
  const start = startUnitId === null ? Infinity : course.units.find((u) => u.id === startUnitId)!.order;
  return course.units.filter((u) => u.order < start && p.units.get(u.id)?.passedAt === undefined).map((u) => u.id);
}

/** Days over which the first reviews of `cards` skipped items are spread. */
export function placementSpreadDays(cards: number): number {
  return Math.max(MIN_SPREAD_DAYS, Math.ceil(cards / REVIEWS_PER_DAY));
}
