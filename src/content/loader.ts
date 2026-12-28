/**
 * Turns parsed content into the Course the app plays: approved content only,
 * units ordered, and each unit marked playable or "Tayyorlanmoqda".
 */
import { validateContent } from './validate';
import type {
  ContentBundle,
  Credits,
  GrammarTopic,
  HandExercise,
  Letter,
  PlacementStage,
  RawContent,
  Reading,
  Sound,
  Unit,
  Word,
} from './schema';
import { itemKey, type ItemKey } from '../engine/items';

export interface CourseLesson {
  id: string;
  unitId: string;
  /** 1-based position inside the unit. */
  index: number;
  title?: string;
  words: string[];
  letters: string[];
  sounds: string[];
  grammar?: string;
  /** Hand-written exercises: lesson extras, plus the grammar topic's exercises for a grammar lesson. */
  exercises: HandExercise[];
  /** A reading and listening lesson: its approved text. */
  reading?: Pick<Reading, 'lines' | 'questions'>;
  /** Every scheduler item this lesson introduces. */
  items: ItemKey[];
}

export interface CourseUnit {
  id: string;
  title: string;
  order: number;
  cefr: Unit['cefr'];
  grammar: string[];
  /** False when any referenced word, grammar topic, letter or sound is not approved. */
  playable: boolean;
  lessons: CourseLesson[];
}

export interface CoursePlacementStage {
  through: string;
  /** Left out until approved. */
  passage?: Pick<PlacementStage, 'text' | 'questions'>;
}

export interface Course {
  units: CourseUnit[];
  words: Map<string, Word>;
  grammar: Map<string, GrammarTopic>;
  letters: Map<string, Letter>;
  sounds: Map<string, Sound>;
  /** Hand-written exercises by id (lesson extras and grammar exercises) of playable units. */
  exercises: Map<string, HandExercise>;
  lessons: Map<string, CourseLesson>;
  credits: Credits;
  /** Stages of the placement test; empty when there is none. */
  placement: CoursePlacementStage[];
}

export function buildCourse(bundle: ContentBundle): Course {
  const words = new Map(bundle.words.filter((w) => w.status === 'approved').map((w) => [w.id, w]));
  const grammar = new Map(bundle.grammar.filter((g) => g.status === 'approved').map((g) => [g.id, g]));
  const letters = new Map(bundle.sounds.letters.filter((l) => l.status === 'approved').map((l) => [l.id, l]));
  const sounds = new Map(bundle.sounds.sounds.filter((s) => s.status === 'approved').map((s) => [s.id, s]));

  const exercises = new Map<string, HandExercise>();
  const lessons = new Map<string, CourseLesson>();

  const units = [...bundle.units]
    .sort((a, b) => a.order - b.order)
    .map((unit): CourseUnit => {
      const playable =
        unit.grammar.every((g) => grammar.has(g)) &&
        unit.lessons.every(
          (l) =>
            l.words.every((w) => words.has(w)) &&
            l.letters.every((x) => letters.has(x)) &&
            l.sounds.every((s) => sounds.has(s)) &&
            (l.grammar === undefined || grammar.has(l.grammar)),
        );
      const courseLessons = playable
        ? // A text that is not approved hides its own lesson only.
          unit.lessons.filter((l) => !l.reading || l.reading.status === 'approved').map((l, i): CourseLesson => {
            const topic = l.grammar !== undefined ? grammar.get(l.grammar) : undefined;
            const handExercises: HandExercise[] = [...l.extra.filter((e) => e.status === 'approved'), ...(topic?.exercises ?? [])];
            const lesson: CourseLesson = {
              id: l.id,
              unitId: unit.id,
              index: i + 1,
              words: l.words,
              letters: l.letters,
              sounds: l.sounds,
              exercises: handExercises,
              items: [
                ...l.letters.map((x) => itemKey('letter', x)),
                ...l.sounds.map((x) => itemKey('sound', x)),
                ...l.words.map((x) => itemKey('word', x)),
                ...handExercises.map((e) => itemKey('exercise', e.id)),
              ],
            };
            if (l.reading) lesson.reading = { lines: l.reading.lines, questions: l.reading.questions };
            if (l.title !== undefined) lesson.title = l.title;
            if (l.grammar !== undefined) lesson.grammar = l.grammar;
            for (const e of handExercises) exercises.set(e.id, e);
            lessons.set(lesson.id, lesson);
            return lesson;
          })
        : [];
      return {
        id: unit.id,
        title: unit.title,
        order: unit.order,
        cefr: unit.cefr,
        grammar: unit.grammar,
        playable,
        lessons: courseLessons,
      };
    });

  const placement = (bundle.placement?.stages ?? []).map(
    (s): CoursePlacementStage => ({
      through: s.through,
      ...(s.status === 'approved' ? { passage: { text: s.text, questions: s.questions } } : {}),
    }),
  );

  return { units, words, grammar, letters, sounds, exercises, lessons, credits: bundle.credits, placement };
}

/** Validate raw content and build the course. Throws when content is invalid (CI prevents that). */
export function loadCourse(raw: RawContent): Course {
  const { errors, bundle } = validateContent(raw);
  if (!bundle || errors.length) {
    throw new Error(`Invalid content:\n${errors.join('\n')}`);
  }
  return buildCourse(bundle);
}
