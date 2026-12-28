/**
 * Lesson, review and unit-test composition, and exercise generation with distractors.
 * See docs/LEARNING.md "Lesson composition" and "Exercise types".
 */
import type { Course, CourseLesson } from '../content/loader';
import type { HandExercise, Letter, Reading, Sound, SoundWord, Word } from '../content/schema';
import { itemKey, parseItemKey, type ItemKey } from './items';
import { shuffle, type Rng } from './rng';
import { directionOf, type CardRecord, type ExerciseType } from './srs';

export type Exercise =
  | { type: 'choiceEnUz'; item: ItemKey; en: string; options: string[]; answer: string }
  | { type: 'choiceUzEn'; item: ItemKey; uz: string; options: string[]; answer: string }
  | { type: 'listen'; item: ItemKey; audio: string; options: string[]; answer: string }
  | { type: 'typeUzEn'; item: ItemKey; uz: string; accepted: string[] }
  | {
      type: 'build';
      item: ItemKey;
      uz: string;
      /** All tiles, shuffled: the sentence words plus distractors. */
      tiles: string[];
      /** The sentence words in the right order. */
      answerTiles: string[];
      accepted: string[];
    }
  | {
      type: 'sound';
      item: ItemKey;
      /**
       * letterName: hear a letter's name, pick the letter;
       * firstLetter: hear a word, pick its first letter;
       * pair: hear one word of a minimal pair, pick it.
       */
      prompt: 'letterName' | 'firstLetter' | 'pair';
      /** Text to speak. */
      audio: string;
      options: string[];
      answer: string;
    }
  /** Hear (or, with no voice, read) a sentence and pick its Uzbek meaning. */
  | { type: 'sentence'; item: ItemKey; en: string; audio: boolean; options: string[]; answer: string }
  /** A question about a text that is heard (`listen`) or shown (`read`). */
  | { type: 'passage'; item: ItemKey; mode: 'listen' | 'read'; lines: TextLine[]; question: string; options: string[]; answer: string };

export type TextLine = Reading['lines'][number];

export interface MatchPair {
  en: string;
  uz: string;
}

export type Step =
  | { kind: 'grammar'; topicId: string }
  | { kind: 'flashcard'; item: ItemKey }
  | { kind: 'exercise'; exercise: Exercise }
  | { kind: 'match'; pairs: MatchPair[] }
  | { kind: 'text'; lines: TextLine[]; translated: boolean }
  /** Say these lines aloud and compare; optional and not marked. */
  | { kind: 'speak'; lines: TextLine[] };

export interface ComposeContext {
  course: Course;
  /** Items the learner has already met (have cards). Distractors come from these. */
  introduced: ReadonlySet<ItemKey>;
  rng: Rng;
  /** False when the device has no English voice: listening exercises are replaced. */
  audio: boolean;
  /** True when the browser can record: a reading lesson then ends with lines to say aloud. */
  record?: boolean;
}

export const LESSON_EXERCISES = { min: 12, target: 14, max: 16 } as const;
export const MATCH_PAIRS = 5;
export const OPTIONS = 4;
export const BUILD_DISTRACTORS = 2;
export const UNIT_TEST_PASS = 0.8;
export const UNIT_TEST_MAX = 20;

export function exerciseType(e: Exercise): ExerciseType {
  return e.type;
}

// ---------------------------------------------------------------------------
// Distractors

/** Unit id of every word in a playable lesson. */
function wordUnits(course: Course): Map<string, string> {
  const m = new Map<string, string>();
  for (const l of course.lessons.values()) for (const w of l.words) if (!m.has(w)) m.set(w, l.unitId);
  return m;
}

const lower = (s: string) => s.trim().toLowerCase();

/**
 * Up to `count` words to use as wrong options for `targetId`: already-introduced words first,
 * preferring the same unit, then the same part of speech. Words sharing an Uzbek meaning or the
 * English form with the target (or with each other) are skipped.
 */
export function pickDistractorWords(targetId: string, count: number, ctx: ComposeContext): Word[] {
  const { course } = ctx;
  const target = course.words.get(targetId);
  if (!target) return [];
  const units = wordUnits(course);
  const targetUnit = units.get(targetId);
  const usedUz = new Set(target.uz.map(lower));
  const usedEn = new Set([lower(target.en)]);
  const candidates = [...course.words.values()].filter((w) => w.id !== targetId && units.has(w.id));
  const scored = candidates.map((w) => ({
    w,
    introduced: ctx.introduced.has(itemKey('word', w.id)),
    score: (units.get(w.id) === targetUnit ? 2 : 0) + (w.pos === target.pos ? 1 : 0) + ctx.rng() * 0.5,
  }));
  scored.sort((a, b) => Number(b.introduced) - Number(a.introduced) || b.score - a.score);
  const out: Word[] = [];
  for (const { w } of scored) {
    if (out.length >= count) break;
    if (usedEn.has(lower(w.en)) || w.uz.some((u) => usedUz.has(lower(u)))) continue;
    out.push(w);
    usedEn.add(lower(w.en));
    for (const u of w.uz) usedUz.add(lower(u));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Exercise builders

type WordExerciseType = 'choiceEnUz' | 'choiceUzEn' | 'listen' | 'typeUzEn';

export function wordExercise(type: WordExerciseType, word: Word, ctx: ComposeContext): Exercise {
  const item = itemKey('word', word.id);
  const uz = word.uz.join(', ');
  if (type === 'typeUzEn') return { type, item, uz, accepted: word.acceptEn };
  const others = pickDistractorWords(word.id, OPTIONS - 1, ctx);
  if (type === 'choiceEnUz') {
    const answer = word.uz[0]!;
    return { type, item, en: word.en, answer, options: shuffle([answer, ...others.map((w) => w.uz[0]!)], ctx.rng) };
  }
  const options = shuffle([word.en, ...others.map((w) => w.en)], ctx.rng);
  if (type === 'choiceUzEn') return { type, item, uz, answer: word.en, options };
  return { type, item, audio: word.en, answer: word.en, options };
}

function tokenize(sentence: string): string[] {
  return sentence
    .split(/\s+/)
    .map((t) => t.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, ''))
    .filter(Boolean);
}

export function buildExercise(ex: HandExercise, ctx: ComposeContext): Exercise {
  const answerTiles = tokenize(ex.en);
  const inSentence = new Set(answerTiles.map(lower));
  let distractors = ex.distractors?.slice(0, BUILD_DISTRACTORS) ?? [];
  if (distractors.length < BUILD_DISTRACTORS) {
    const pool = [...ctx.course.words.values()]
      .filter((w) => !/\s/.test(w.en) && !inSentence.has(lower(w.en)))
      .map((w) => ({ en: w.en, introduced: ctx.introduced.has(itemKey('word', w.id)), r: ctx.rng() }))
      .sort((a, b) => Number(b.introduced) - Number(a.introduced) || a.r - b.r)
      .map((x) => x.en);
    for (const fallback of ['the', 'a', 'and', 'to']) if (!inSentence.has(fallback)) pool.push(fallback);
    for (const en of pool) {
      if (distractors.length >= BUILD_DISTRACTORS) break;
      if (!distractors.map(lower).includes(lower(en))) distractors = [...distractors, en];
    }
  }
  return {
    type: 'build',
    item: itemKey('exercise', ex.id),
    uz: ex.uz,
    answerTiles,
    tiles: shuffle([...answerTiles, ...distractors], ctx.rng),
    accepted: [ex.en, ...ex.accept],
  };
}

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

/** Text to speak for a letter's name. An uppercase letter makes TTS say the name, not the article. */
export function letterSpeech(letterId: string): string {
  return letterId.toUpperCase();
}

function letterOptions(answer: string, ctx: ComposeContext): string[] {
  const introduced = [...ctx.course.letters.keys()].filter((l) => l !== answer && ctx.introduced.has(itemKey('letter', l)));
  const rest = ALPHABET.filter((l) => l !== answer && !introduced.includes(l));
  const picked = [...shuffle(introduced, ctx.rng), ...shuffle(rest, ctx.rng)].slice(0, OPTIONS - 1);
  return shuffle([answer, ...picked], ctx.rng);
}

function letterExercise(prompt: 'letterName' | 'firstLetter', letter: Letter, ctx: ComposeContext): Exercise {
  return {
    type: 'sound',
    item: itemKey('letter', letter.id),
    prompt,
    audio: prompt === 'letterName' ? letterSpeech(letter.id) : letter.example.en,
    answer: letter.id,
    options: letterOptions(letter.id, ctx),
  };
}

/** Listen to a letter's example word and pick it among other letters' example words. */
function letterListenExercise(letter: Letter, ctx: ComposeContext): Exercise {
  const answer = letter.example.en;
  const others = [...ctx.course.letters.values()]
    .filter((l) => l.id !== letter.id && l.example.en !== answer)
    .map((l) => ({ en: l.example.en, introduced: ctx.introduced.has(itemKey('letter', l.id)), r: ctx.rng() }))
    .sort((a, b) => Number(b.introduced) - Number(a.introduced) || a.r - b.r)
    .map((x) => x.en);
  for (const w of ctx.course.words.values()) if (w.en !== answer && !others.includes(w.en)) others.push(w.en);
  return {
    type: 'listen',
    item: itemKey('letter', letter.id),
    audio: answer,
    answer,
    options: shuffle([answer, ...others.slice(0, OPTIONS - 1)], ctx.rng),
  };
}

function pairExercise(sound: Sound, pair: [SoundWord, SoundWord], side: 0 | 1, ctx: ComposeContext): Exercise {
  const answer = pair[side].en;
  return {
    type: 'sound',
    item: itemKey('sound', sound.id),
    prompt: 'pair',
    audio: answer,
    answer,
    options: shuffle([pair[0].en, pair[1].en], ctx.rng),
  };
}

// ---------------------------------------------------------------------------
// Ordering

/** Random order that avoids the same item twice in a row where possible. */
function spread(list: Exercise[], ctx: ComposeContext, prev?: ItemKey): Exercise[] {
  const remaining = shuffle(list, ctx.rng);
  const out: Exercise[] = [];
  let last = prev;
  while (remaining.length) {
    // Take the item with the most copies left (that is not the previous one), so copies never pile up at the end.
    const left = new Map<ItemKey, number>();
    for (const e of remaining) left.set(e.item, (left.get(e.item) ?? 0) + 1);
    let i = -1;
    remaining.forEach((e, j) => {
      if (e.item === last) return;
      if (i < 0 || left.get(e.item)! > left.get(remaining[i]!.item)!) i = j;
    });
    if (i < 0) i = 0;
    const [e] = remaining.splice(i, 1);
    out.push(e!);
    last = e!.item;
  }
  return out;
}

function chain(phases: Exercise[][], ctx: ComposeContext): Exercise[] {
  const out: Exercise[] = [];
  for (const phase of phases) out.push(...spread(phase, ctx, out[out.length - 1]?.item));
  return out;
}

// ---------------------------------------------------------------------------
// Lessons

/** Up to MATCH_PAIRS pairs: the lesson's own first, then words already met in the same unit. */
function matchPairs(primary: MatchPair[], lesson: CourseLesson, ctx: ComposeContext): MatchPair[] {
  const out: MatchPair[] = [];
  const en = new Set<string>();
  const uz = new Set<string>();
  const add = (p: MatchPair) => {
    if (out.length >= MATCH_PAIRS || en.has(lower(p.en)) || uz.has(lower(p.uz))) return;
    out.push(p);
    en.add(lower(p.en));
    uz.add(lower(p.uz));
  };
  primary.forEach(add);
  const padding = shuffle(
    unitWordsMet(lesson, ctx).map((id) => ctx.course.words.get(id)!),
    ctx.rng,
  );
  for (const w of padding) add({ en: w.en, uz: w.uz[0]! });
  return out.length >= 2 ? out : [];
}

/** Words from the lesson's unit, outside the lesson itself, that the learner has already met. */
function unitWordsMet(lesson: CourseLesson, ctx: ComposeContext): string[] {
  const unit = ctx.course.units.find((u) => u.id === lesson.unitId)!;
  const inLesson = new Set(lesson.words);
  const met = unit.lessons
    .flatMap((l) => l.words)
    .filter((w) => !inLesson.has(w) && ctx.introduced.has(itemKey('word', w)));
  return [...new Set(met)];
}

function wordLessonExercises(lesson: CourseLesson, ctx: ComposeContext): Exercise[] {
  const { course } = ctx;
  const words = lesson.words.map((id) => course.words.get(id)!);
  const recognitionA = words.map((w) => wordExercise('choiceEnUz', w, ctx));
  const typing = words.map((w) => wordExercise('typeUzEn', w, ctx));
  const builds = lesson.exercises.map((e) => buildExercise(e, ctx));

  // Extra recognition: listen and choiceUzEn, alternating so both types appear early.
  const round1: Exercise[] = [];
  const round2: Exercise[] = [];
  words.forEach((w, i) => {
    const order: WordExerciseType[] = ctx.audio ? (i % 2 === 0 ? ['listen', 'choiceUzEn'] : ['choiceUzEn', 'listen']) : ['choiceUzEn'];
    round1.push(wordExercise(order[0]!, w, ctx));
    if (order[1]) round2.push(wordExercise(order[1], w, ctx));
  });
  const fillPool = [...round1, ...round2];
  const base = recognitionA.length + typing.length + builds.length;
  const want = Math.max(LESSON_EXERCISES.target - base, Math.min(2, fillPool.length));
  const fillCount = Math.max(0, Math.min(want, LESSON_EXERCISES.max - base, fillPool.length));
  const fill = fillPool.slice(0, fillCount);

  // Pad short (e.g. grammar) lessons with recognition drills on words met earlier in the unit.
  const padding: Exercise[] = [];
  if (base + fill.length < LESSON_EXERCISES.min) {
    const types: WordExerciseType[] = ctx.audio ? ['choiceEnUz', 'listen', 'choiceUzEn'] : ['choiceEnUz', 'choiceUzEn'];
    const pool = shuffle(unitWordsMet(lesson, ctx), ctx.rng);
    for (let round = 0; round < 2 && base + fill.length + padding.length < LESSON_EXERCISES.min; round++) {
      for (const id of pool) {
        if (base + fill.length + padding.length >= LESSON_EXERCISES.min) break;
        padding.push(wordExercise(types[(padding.length + round) % types.length]!, course.words.get(id)!, ctx));
      }
    }
  }
  return chain([recognitionA, [...fill, ...padding], typing, builds], ctx);
}

function letterLessonExercises(lesson: CourseLesson, ctx: ComposeContext): Exercise[] {
  const letters = lesson.letters.map((id) => ctx.course.letters.get(id)!);
  const names = letters.map((l) => letterExercise('letterName', l, ctx));
  const listens = ctx.audio ? letters.map((l) => letterListenExercise(l, ctx)) : [];
  const firsts = letters.map((l) => letterExercise('firstLetter', l, ctx));
  return chain([names, listens, firsts], ctx);
}

function soundLessonExercises(lesson: CourseLesson, ctx: ComposeContext): Exercise[] {
  const sounds = lesson.sounds.map((id) => ctx.course.sounds.get(id)!);
  const first: Exercise[] = [];
  const second: Exercise[] = [];
  for (const s of sounds) {
    for (const pair of s.pairs) {
      const side: 0 | 1 = ctx.rng() < 0.5 ? 0 : 1;
      first.push(pairExercise(s, pair, side, ctx));
      second.push(pairExercise(s, pair, side === 0 ? 1 : 0, ctx));
    }
  }
  const extra = shuffle(second, ctx.rng).slice(0, Math.max(0, LESSON_EXERCISES.target - first.length));
  // Few pairs: hear some of them once more, either side, to reach the minimum lesson length.
  const short = Math.max(0, LESSON_EXERCISES.min - first.length - extra.length);
  const again = shuffle([...first, ...second], ctx.rng).slice(0, short);
  return chain([first, extra, again], ctx);
}

// ---------------------------------------------------------------------------
// Reading and listening

const FUNCTION_WORDS = "a an the is are am was were do does did don't isn't and or but not me him us them to of for with i'm it's he's she's".split(' ');

/** Lowercase English words of a sentence. */
export function courseTokens(s: string): string[] {
  return s.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
}

/** Every English word taught by these lessons, plus basic function words. */
export function taughtTokens(course: Course, lessons: CourseLesson[]): Set<string> {
  return new Set([...FUNCTION_WORDS, ...lessons.flatMap((l) => l.words.flatMap((w) => courseTokens(course.words.get(w)!.en)))]);
}

/** The `count` words whose first example has the fewest words the learner has not been taught. */
export function easiestSentences(words: Word[], known: ReadonlySet<string>, count: number): Word[] {
  const unknown = (w: Word) => courseTokens(w.examples[0]!.en).filter((t) => !known.has(t) && !known.has(t.replace(/e?s$/, ''))).length;
  return words
    .map((w) => ({ w, n: unknown(w) }))
    .sort((a, b) => a.n - b.n)
    .slice(0, count)
    .map((x) => x.w);
}

/** The meaning of a word's first example and three other examples' meanings, shuffled. */
export function sentenceOptions(word: Word, among: Word[], rng: Rng): string[] {
  const { uz } = word.examples[0]!;
  const others = shuffle([...new Set(among.map((w) => w.examples[0]!.uz))], rng).filter((s) => s !== uz);
  return shuffle([uz, ...others.slice(0, OPTIONS - 1)], rng);
}

export const READING_SENTENCES = 5;

export const LINES_TO_SAY = 3;

/** The shortest lines of 3 words or more (shorter ones only if there are too few), in text order. */
export function linesToSay(lines: TextLine[]): TextLine[] {
  const size = (l: TextLine) => courseTokens(l.en).length;
  const tooShort = (l: TextLine) => Number(size(l) < 3);
  const picked = new Set([...lines].sort((a, b) => tooShort(a) - tooShort(b) || size(a) - size(b)).slice(0, LINES_TO_SAY));
  return lines.filter((l) => picked.has(l));
}

/** Sentences → hear the text, 2 questions → read it, 2 questions → the text with its translation → say 3 lines. */
function composeReading(lesson: CourseLesson, ctx: ComposeContext): Step[] {
  const { course, rng, audio } = ctx;
  const { lines, questions } = lesson.reading!;
  const unit = course.units.find((u) => u.id === lesson.unitId)!;
  const taught = course.units.filter((u) => u.order <= unit.order).flatMap((u) => u.lessons);
  const words = shuffle([...new Set(unit.lessons.flatMap((l) => l.words))], rng).map((id) => course.words.get(id)!);
  const sentences = easiestSentences(words, taughtTokens(course, taught), READING_SENTENCES).map((w): Step => {
    const { en, uz } = w.examples[0]!;
    return { kind: 'exercise', exercise: { type: 'sentence', item: itemKey('text', `${lesson.id}:${w.id}`), en, audio, options: sentenceOptions(w, words, rng), answer: uz } };
  });
  const asked = questions.map((q, i): Step => ({
    kind: 'exercise',
    exercise: {
      type: 'passage',
      item: itemKey('text', `${lesson.id}:${i + 1}`),
      mode: audio && i < 2 ? 'listen' : 'read',
      lines,
      question: q.uz,
      options: shuffle([q.answer, ...q.wrong], rng),
      answer: q.answer,
    },
  }));
  const byEar = audio ? 2 : 0;
  return [
    ...sentences,
    ...asked.slice(0, byEar),
    { kind: 'text', lines, translated: false },
    ...asked.slice(byEar),
    { kind: 'text', lines, translated: true },
    ...(audio && ctx.record ? [{ kind: 'speak', lines: linesToSay(lines) } satisfies Step] : []),
  ];
}

function withLesson(ctx: ComposeContext, lesson: CourseLesson): ComposeContext {
  return { ...ctx, introduced: new Set([...ctx.introduced, ...lesson.items]) };
}

/** Puts a missed exercise back: before the closing match round or translation, else at the end. */
export function requeueStep(steps: Step[], step: Step): void {
  const closing = steps.findIndex((s) => s.kind === 'match' || (s.kind === 'text' && s.translated));
  steps.splice(closing < 0 ? steps.length : closing, 0, step);
}

export function composeLesson(lessonId: string, baseCtx: ComposeContext): Step[] {
  const lesson = baseCtx.course.lessons.get(lessonId);
  if (!lesson) throw new Error(`unknown lesson ${lessonId}`);
  if (lesson.reading) return composeReading(lesson, baseCtx);
  const ctx = withLesson(baseCtx, lesson);
  const { course } = ctx;
  const steps: Step[] = [];
  if (lesson.grammar) steps.push({ kind: 'grammar', topicId: lesson.grammar });
  for (const item of lesson.items) {
    if (parseItemKey(item).kind !== 'exercise') steps.push({ kind: 'flashcard', item });
  }

  const exercises: Exercise[] = [];
  const pairs: MatchPair[] = [];
  if (lesson.letters.length) {
    exercises.push(...letterLessonExercises(lesson, ctx));
    for (const id of lesson.letters) {
      const l = course.letters.get(id)!;
      pairs.push({ en: l.example.en, uz: l.example.uz });
    }
  }
  if (lesson.sounds.length) {
    exercises.push(...soundLessonExercises(lesson, ctx));
    for (const id of lesson.sounds) {
      for (const [a, b] of course.sounds.get(id)!.pairs) pairs.push({ en: a.en, uz: a.uz }, { en: b.en, uz: b.uz });
    }
  }
  if (lesson.words.length || lesson.exercises.length) {
    exercises.push(...wordLessonExercises(lesson, ctx));
    for (const id of lesson.words) {
      const w = course.words.get(id)!;
      pairs.push({ en: w.en, uz: w.uz[0]! });
    }
  }
  for (const e of exercises) steps.push({ kind: 'exercise', exercise: e });
  const match = matchPairs(pairs, lesson, ctx);
  if (match.length) steps.push({ kind: 'match', pairs: shuffle(match, ctx.rng) });
  return steps;
}

// ---------------------------------------------------------------------------
// Reviews and practice

/** One exercise for an item, chosen by its card's direction. */
export function reviewExercise(key: ItemKey, card: CardRecord | undefined, ctx: ComposeContext): Exercise | null {
  const { kind, id } = parseItemKey(key);
  const { course } = ctx;
  switch (kind) {
    case 'word': {
      const w = course.words.get(id);
      if (!w) return null;
      if (directionOf(card) === 'recall') return wordExercise('typeUzEn', w, ctx);
      const types: WordExerciseType[] = ctx.audio ? ['choiceEnUz', 'listen', 'choiceUzEn'] : ['choiceEnUz', 'choiceUzEn'];
      return wordExercise(types[Math.floor(ctx.rng() * types.length)]!, w, ctx);
    }
    case 'exercise': {
      const e = course.exercises.get(id);
      return e ? buildExercise(e, ctx) : null;
    }
    case 'letter': {
      const l = course.letters.get(id);
      return l ? letterExercise(ctx.rng() < 0.5 ? 'letterName' : 'firstLetter', l, ctx) : null;
    }
    case 'sound': {
      const s = course.sounds.get(id);
      if (!s) return null;
      const pair = s.pairs[Math.floor(ctx.rng() * s.pairs.length)]!;
      return pairExercise(s, pair, ctx.rng() < 0.5 ? 0 : 1, ctx);
    }
    case 'text':
      return null;
  }
}

export function composeReview(keys: ItemKey[], cards: ReadonlyMap<ItemKey, CardRecord>, ctx: ComposeContext): Exercise[] {
  return keys.flatMap((k) => {
    const e = reviewExercise(k, cards.get(k), ctx);
    return e ? [e] : [];
  });
}

// ---------------------------------------------------------------------------
// Unit test

/**
 * A unit test: one question per item the unit teaches, at most UNIT_TEST_MAX of them. When a unit
 * teaches more, each kind (words, hand-written exercises, letters, sounds) keeps its share and
 * the items within a kind are drawn at random.
 */
export function composeUnitTest(unitId: string, ctx: ComposeContext): Exercise[] {
  const unit = ctx.course.units.find((u) => u.id === unitId);
  if (!unit) throw new Error(`unknown unit ${unitId}`);
  const { course } = ctx;
  const types: WordExerciseType[] = ctx.audio
    ? ['choiceEnUz', 'listen', 'choiceUzEn', 'typeUzEn']
    : ['choiceEnUz', 'choiceUzEn', 'typeUzEn'];
  const words = shuffle([...new Set(unit.lessons.flatMap((l) => l.words))], ctx.rng);
  const kinds: Exercise[][] = [
    words.map((id, i) => wordExercise(types[i % types.length]!, course.words.get(id)!, ctx)),
    shuffle(unit.lessons.flatMap((l) => l.exercises.map((e) => buildExercise(e, ctx))), ctx.rng),
    shuffle(unit.lessons.flatMap((l) => l.letters), ctx.rng).map((id, i) =>
      letterExercise(i % 2 === 0 ? 'letterName' : 'firstLetter', course.letters.get(id)!, ctx),
    ),
    shuffle(unit.lessons.flatMap((l) => l.sounds), ctx.rng).map((id) => {
      const s = course.sounds.get(id)!;
      const pair = s.pairs[Math.floor(ctx.rng() * s.pairs.length)]!;
      return pairExercise(s, pair, ctx.rng() < 0.5 ? 0 : 1, ctx);
    }),
  ].filter((list) => list.length > 0);
  const counts = shareOut(UNIT_TEST_MAX, kinds.map((list) => list.length));
  return spread(kinds.flatMap((list, i) => list.slice(0, counts[i])), ctx);
}

/**
 * Splits `total` slots among groups in proportion to their sizes (largest remainder), each group
 * getting at least one slot and never more than its size.
 */
export function shareOut(total: number, sizes: number[]): number[] {
  const sum = sizes.reduce((a, b) => a + b, 0);
  if (sum <= total) return [...sizes];
  const exact = sizes.map((n) => (n / sum) * total);
  const counts = exact.map((x, i) => Math.min(sizes[i]!, Math.max(1, Math.floor(x))));
  const byRemainder = exact.map((x, i) => ({ i, r: x - Math.floor(x) })).sort((a, b) => b.r - a.r);
  let left = total - counts.reduce((a, b) => a + b, 0);
  for (const { i } of byRemainder) {
    if (left <= 0) break;
    if (counts[i]! < sizes[i]!) {
      counts[i]!++;
      left--;
    }
  }
  return counts;
}

export function testPassed(correct: number, total: number): boolean {
  return total > 0 && correct / total >= UNIT_TEST_PASS;
}
