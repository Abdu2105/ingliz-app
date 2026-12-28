/**
 * Content schemas: the single source of truth for the shape of everything in `data/`.
 * The app loader and every content script import these. See docs/CONTENT.md.
 */
import { z } from 'zod';

export const STATUSES = ['draft', 'fix', 'approved'] as const;
export const Status = z.enum(STATUSES);
export type Status = z.infer<typeof Status>;

export const Cefr = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
export type Cefr = z.infer<typeof Cefr>;

export const PARTS_OF_SPEECH = [
  'noun',
  'verb',
  'adj',
  'adv',
  'pron',
  'det',
  'prep',
  'conj',
  'interj',
  'num',
  'phrase',
] as const;
export const Pos = z.enum(PARTS_OF_SPEECH);
export type Pos = z.infer<typeof Pos>;

/** Ids: lowercase ASCII letters, digits and hyphens. */
export const Id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'id must be lowercase a-z, 0-9 and single hyphens');

const NonEmpty = z.string().trim().min(1);

export const Source = z.union([
  z.object({ tatoeba: z.number().int().positive() }).strict(),
  z.object({ author: NonEmpty }).strict(),
]);
export type Source = z.infer<typeof Source>;

export const Ipa = z.object({ us: NonEmpty, gb: NonEmpty }).strict();

export const Example = z
  .object({
    en: NonEmpty,
    uz: NonEmpty,
    source: Source,
  })
  .strict();
export type Example = z.infer<typeof Example>;

export const Word = z
  .object({
    id: Id,
    en: NonEmpty,
    pos: Pos,
    ipa: Ipa,
    uzRead: NonEmpty,
    uz: z.array(NonEmpty).max(3, 'at most 3 Uzbek meanings'),
    acceptEn: z.array(NonEmpty).min(1, 'acceptEn needs at least one answer'),
    examples: z.array(Example),
    cefr: Cefr,
    lists: z.array(NonEmpty).default([]),
    status: Status,
    note: z.string().default(''),
  })
  .strict();
export type Word = z.infer<typeof Word>;

export const WordsFile = z.array(Word);

/** Hand-written sentence exercise: Uzbek sentence → tap English tiles into order. */
export const BuildExercise = z
  .object({
    id: Id,
    type: z.literal('build'),
    uz: NonEmpty,
    en: NonEmpty,
    /** Other accepted English answers besides `en`. */
    accept: z.array(NonEmpty).default([]),
    /** Optional hand-picked distractor tiles; otherwise generated. */
    distractors: z.array(NonEmpty).optional(),
  })
  .strict();
export type BuildExercise = z.infer<typeof BuildExercise>;

/** Union kept open so new hand-written exercise types can be added later. */
export const HandExercise = z.discriminatedUnion('type', [BuildExercise]);
export type HandExercise = z.infer<typeof HandExercise>;

/** An exercise written for a lesson. It is reviewed on its own, and hidden until approved. */
export const LessonExercise = BuildExercise.extend({ status: Status, note: z.string().default('') });

/** A short text or dialogue. The first two questions are asked by ear, the last two with the text. */
export const Reading = z
  .object({
    status: Status,
    lines: z.array(z.object({ who: NonEmpty.optional(), en: NonEmpty, uz: NonEmpty }).strict()).min(2),
    questions: z.array(z.object({ uz: NonEmpty, answer: NonEmpty, wrong: z.array(NonEmpty).length(3) }).strict()).length(4),
    note: z.string().default(''),
  })
  .strict();
export type Reading = z.infer<typeof Reading>;

export const Lesson = z
  .object({
    id: Id,
    /** Optional Uzbek title shown in the lesson path. */
    title: NonEmpty.optional(),
    words: z.array(Id).default([]),
    /** Unit 0 only: letter ids from sounds.json. */
    letters: z.array(Id).default([]),
    /** Unit 0 only: sound ids from sounds.json. */
    sounds: z.array(Id).default([]),
    /** A grammar lesson opens with this topic's explanation card and drills its exercises. */
    grammar: Id.optional(),
    extra: z.array(LessonExercise).default([]),
    /** Makes this a reading and listening lesson; it teaches no new items. */
    reading: Reading.optional(),
  })
  .strict()
  .refine((l) => l.words.length + l.letters.length + l.sounds.length + l.extra.length > 0 || l.grammar || l.reading, {
    message: 'lesson has nothing to teach',
  })
  .refine((l) => !l.reading || !(l.words.length + l.letters.length + l.sounds.length + l.extra.length > 0 || l.grammar), {
    message: 'a reading lesson holds only its text',
  });
export type Lesson = z.infer<typeof Lesson>;

export const Unit = z
  .object({
    id: Id,
    title: NonEmpty,
    order: z.number().int().min(0),
    cefr: Cefr,
    grammar: z.array(Id).max(2, 'a unit links at most 2 grammar topics').default([]),
    lessons: z.array(Lesson).min(1),
  })
  .strict();
export type Unit = z.infer<typeof Unit>;

export const GrammarTopic = z
  .object({
    id: Id,
    /** The English pattern, e.g. "I am, you are". */
    title: NonEmpty,
    status: Status,
    explanation: NonEmpty,
    examples: z.array(z.object({ en: NonEmpty, uz: NonEmpty }).strict()).min(1),
    exercises: z.array(HandExercise).default([]),
    note: z.string().default(''),
  })
  .strict();
export type GrammarTopic = z.infer<typeof GrammarTopic>;

/** A word used in unit 0 drills (letter examples, sound examples, minimal pairs). */
export const SoundWord = z
  .object({
    en: NonEmpty,
    ipa: NonEmpty,
    uz: NonEmpty,
  })
  .strict();
export type SoundWord = z.infer<typeof SoundWord>;

export const Letter = z
  .object({
    id: z.string().regex(/^[a-z]$/, 'letter id is the lowercase letter'),
    /** Letter name as IPA, e.g. "eɪ". */
    nameIpa: NonEmpty,
    /** Letter name in Uzbek Latin approximation, e.g. "ey". */
    nameUz: NonEmpty,
    /** Typical sound(s) as IPA, e.g. "æ". */
    soundIpa: NonEmpty,
    /** Short Uzbek note on how the letter usually sounds. */
    note: NonEmpty,
    example: SoundWord,
    status: Status,
    audio: z.string().optional(),
    /** The owner's review comment (`note` is the learner-facing explanation). */
    reviewNote: z.string().default(''),
  })
  .strict();
export type Letter = z.infer<typeof Letter>;

export const Sound = z
  .object({
    id: Id,
    /** IPA symbol(s) shown as the title, e.g. "/θ/" or "/ɪ/ – /iː/". */
    ipa: NonEmpty,
    /** Uzbek title. */
    title: NonEmpty,
    /** 2–4 short Uzbek sentences on how to make the sound. */
    explanation: NonEmpty,
    examples: z.array(SoundWord).min(1),
    pairs: z.array(z.tuple([SoundWord, SoundWord])).min(1, 'a sound needs at least one minimal pair'),
    status: Status,
    note: z.string().default(''),
  })
  .strict();
export type Sound = z.infer<typeof Sound>;

export const SoundsFile = z
  .object({
    letters: z.array(Letter),
    sounds: z.array(Sound),
  })
  .strict();
export type SoundsFile = z.infer<typeof SoundsFile>;

export const Credits = z
  .object({
    sources: z.array(
      z
        .object({
          id: Id,
          name: NonEmpty,
          url: z.url(),
          licence: NonEmpty,
          licenceUrl: z.url().optional(),
          use: NonEmpty,
          citation: NonEmpty.optional(),
        })
        .strict(),
    ),
    contributors: z.array(z.object({ name: NonEmpty, role: NonEmpty }).strict()),
    /** Per-file attribution, e.g. Lingua Libre recordings. */
    files: z
      .array(
        z
          .object({
            path: NonEmpty,
            author: NonEmpty,
            licence: NonEmpty,
            url: z.url(),
          })
          .strict(),
      )
      .default([]),
  })
  .strict();
export type Credits = z.infer<typeof Credits>;

/** One stage of the placement test: the units it covers and a short passage with two questions. */
export const PlacementStage = z
  .object({
    id: Id,
    /** The last unit of the stage; it begins after the previous stage's last unit. */
    through: Id,
    /** Status of the passage. Until it is approved the stage asks word questions instead. */
    status: Status,
    text: NonEmpty,
    questions: z.array(z.object({ uz: NonEmpty, answer: NonEmpty, wrong: z.array(NonEmpty).length(3) }).strict()).length(2),
    note: z.string().default(''),
  })
  .strict();
export type PlacementStage = z.infer<typeof PlacementStage>;

export const PlacementFile = z.object({ stages: z.array(PlacementStage).min(1) }).strict();
export type PlacementFile = z.infer<typeof PlacementFile>;

/** All content files, parsed. */
export interface ContentBundle {
  words: Word[];
  units: Unit[];
  grammar: GrammarTopic[];
  sounds: SoundsFile;
  credits: Credits;
  placement?: PlacementFile;
}

/** Raw (unparsed) content as read from disk or fetched: file name → JSON value. */
export interface RawContent {
  words: unknown;
  /** keyed by file name, e.g. "01-salomlashish.json" */
  units: Record<string, unknown>;
  /** keyed by file name, e.g. "to-be-1.json" */
  grammar: Record<string, unknown>;
  sounds: unknown;
  credits: unknown;
  /** placement.json; without it there is no placement test. */
  placement?: unknown;
}

export type ContentFileKind = 'words' | 'unit' | 'grammar' | 'sounds' | 'credits' | 'placement';

/**
 * Paths of every Uzbek-language field per file kind. `[]` steps into every array
 * element; `[n]` into tuple element n. Used by the validator (Cyrillic, apostrophes)
 * and by content:normalize.
 */
export const UZ_FIELDS: Record<ContentFileKind, string[]> = {
  words: ['[].uz[]', '[].uzRead', '[].examples[].uz'],
  unit: ['title', 'lessons[].title', 'lessons[].extra[].uz', 'lessons[].reading.lines[].uz', 'lessons[].reading.questions[].uz', 'lessons[].reading.questions[].answer', 'lessons[].reading.questions[].wrong[]'],
  grammar: ['explanation', 'examples[].uz', 'exercises[].uz'],
  sounds: [
    'letters[].nameUz',
    'letters[].note',
    'letters[].example.uz',
    'sounds[].title',
    'sounds[].explanation',
    'sounds[].examples[].uz',
    'sounds[].pairs[][0].uz',
    'sounds[].pairs[][1].uz',
  ],
  credits: [],
  placement: ['stages[].questions[].uz', 'stages[].questions[].answer', 'stages[].questions[].wrong[]'],
};

type Step = { kind: 'key'; key: string } | { kind: 'each' } | { kind: 'index'; index: number };

function parsePath(path: string): Step[] {
  const steps: Step[] = [];
  const re = /\[\]|\[(\d+)\]|\.?([A-Za-z_][A-Za-z0-9_]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(path))) {
    if (m[0] === '[]') steps.push({ kind: 'each' });
    else if (m[1] !== undefined) steps.push({ kind: 'index', index: Number(m[1]) });
    else if (m[2] !== undefined) steps.push({ kind: 'key', key: m[2] });
  }
  return steps;
}

/**
 * Visit every string at `path` inside `doc`. The visitor may return a replacement
 * string, which is written back in place. Missing or non-string values are skipped.
 */
export function visitStrings(
  doc: unknown,
  path: string,
  visit: (value: string, at: string) => string | void,
): void {
  const steps = parsePath(path);
  const walk = (node: unknown, i: number, at: string, set: (v: string) => void): void => {
    if (i === steps.length) {
      if (typeof node === 'string') {
        const next = visit(node, at);
        if (typeof next === 'string' && next !== node) set(next);
      }
      return;
    }
    const step = steps[i]!;
    if (step.kind === 'each') {
      if (!Array.isArray(node)) return;
      node.forEach((child, idx) => walk(child, i + 1, `${at}[${idx}]`, (v) => (node[idx] = v)));
    } else if (step.kind === 'index') {
      if (!Array.isArray(node)) return;
      const idx = step.index;
      walk(node[idx], i + 1, `${at}[${idx}]`, (v) => (node[idx] = v));
    } else {
      if (node === null || typeof node !== 'object' || Array.isArray(node)) return;
      const obj = node as Record<string, unknown>;
      walk(obj[step.key], i + 1, at ? `${at}.${step.key}` : step.key, (v) => (obj[step.key] = v));
    }
  };
  walk(doc, 0, '', () => {});
}

/** Visit every Uzbek field of a content file. */
export function visitUzFields(
  kind: ContentFileKind,
  doc: unknown,
  visit: (value: string, at: string) => string | void,
): void {
  for (const path of UZ_FIELDS[kind]) visitStrings(doc, path, visit);
}
