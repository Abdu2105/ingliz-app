import { describe, expect, it } from 'vitest';
import { readRawContent } from '../scripts/content/fsContent';
import { loadCourse } from '../src/content/loader';
import { validateContent } from '../src/content/validate';
import { emptyProgress } from '../src/engine/progress';
import {
  composeStage,
  placementAvailable,
  PlacementRun,
  placementSpreadDays,
  placementStart,
  placementUnits,
  STAGE_MAX_WRONG,
  STAGE_QUESTIONS,
  type PlacementQuestion,
} from '../src/engine/placement';
import { seededRng } from '../src/engine/rng';
import { clone, validRaw, type Loose } from './fixtures/content';

const rawReal = readRawContent();
/** The shipped content with everything approved. */
const approvedRaw = (() => {
  const c = structuredClone(rawReal) as Loose;
  for (const s of c.placement.stages) s.status = 'approved';
  for (const w of c.words) w.status = 'approved';
  return c;
})();
const course = loadCourse(approvedRaw);
const draftRaw = (() => {
  const c = structuredClone(rawReal) as Loose;
  for (const s of c.placement.stages) s.status = 'draft';
  for (const w of c.words) w.status = 'approved';
  return c;
})();

/** The A1 course, optionally followed by one A2 unit. */
const withA2 = (state: 'none' | 'draft' | 'approved') => {
  const c = structuredClone(approvedRaw) as Loose;
  for (const [f, u] of Object.entries(c.units) as [string, Loose][]) if (u.cefr !== 'A1') delete c.units[f];
  if (state !== 'none') {
    c.words.push({ ...structuredClone(c.words[0]), id: 'zz-a2', en: 'zz a2', status: state });
    c.units['28-a2.json'] = { id: 'u28', title: 'A2', order: 28, cefr: 'A2', grammar: [], lessons: [{ id: 'u28l1', words: ['zz-a2'] }] };
  }
  return loadCourse(c);
};
const a1Only = withA2('none');
const count = (qs: PlacementQuestion[]) => {
  const n = { words: 0, listening: 0, grammar: 0, reading: 0 };
  for (const q of qs) n[q.skill]++;
  return n;
};

describe('composeStage', () => {
  it('asks 3 word, 3 listening, 2 grammar and 2 reading questions in every stage', () => {
    for (let i = 0; i < course.placement.length; i++) {
      for (let seed = 1; seed <= 5; seed++) {
        const qs = composeStage(course, i, { rng: seededRng(seed), audio: true });
        expect(qs, `stage ${i}`).toHaveLength(STAGE_QUESTIONS);
        expect(count(qs)).toEqual({ words: 3, listening: 3, grammar: 2, reading: 2 });
      }
    }
  });

  it('gives every choice 4 different options that include the answer', () => {
    for (let i = 0; i < course.placement.length; i++) {
      for (let seed = 1; seed <= 5; seed++) {
        for (const q of composeStage(course, i, { rng: seededRng(seed), audio: true })) {
          const c = q.kind === 'exercise' ? q.exercise : q;
          if (!('options' in c)) continue;
          expect(new Set(c.options).size).toBe(4);
          expect(c.options).toContain(c.answer);
        }
      }
    }
  });

  it('tests only words of its own units, each once', () => {
    const own = new Set(course.units.filter((u) => u.order >= 6 && u.order <= 11).flatMap((u) => u.lessons.flatMap((l) => l.items)));
    const items = composeStage(course, 1, { rng: seededRng(3), audio: true }).flatMap((q) => (q.kind === 'reading' ? [] : [q.kind === 'exercise' ? q.exercise.item : q.item]));
    expect(items.every((k) => own.has(k))).toBe(true);
    expect(new Set(items).size).toBe(items.length);
  });

  it('replaces listening with words when there is no voice', () => {
    expect(count(composeStage(course, 0, { rng: seededRng(1), audio: false }))).toEqual({ words: 6, listening: 0, grammar: 2, reading: 2 });
  });

  it('never shows a passage that is not approved', () => {
    const draft = loadCourse(draftRaw);
    expect(count(composeStage(draft, 0, { rng: seededRng(1), audio: true }))).toEqual({ words: 5, listening: 3, grammar: 2, reading: 0 });
  });
});

describe('PlacementRun', () => {
  const start = () => new PlacementRun(course, { rng: seededRng(1), audio: true });
  const answer = (run: PlacementRun, results: boolean[]) => results.forEach((ok) => run.answer(ok));
  const pass = Array<boolean>(STAGE_QUESTIONS).fill(true);

  it('ends a beginner after the third mistake, at the very beginning', () => {
    expect(STAGE_MAX_WRONG).toBe(2);
    const run = start();
    answer(run, [false, false]);
    expect(run.current).not.toBeNull();
    run.answer(false);
    expect(run.current).toBeNull();
    expect(run.result()).toMatchObject({ passed: 0, total: 5, startUnitId: 'u00' });
  });

  it('passes a stage with two mistakes and starts the counter again', () => {
    const run = start();
    answer(run, [false, false, ...pass.slice(2)]);
    answer(run, [false, false]);
    expect(run.current).not.toBeNull();
    run.answer(false);
    expect(run.result()).toMatchObject({ passed: 1, startUnitId: 'u06' });
  });

  it('counts right answers per skill, leaving out skills that were not asked', () => {
    const run = start();
    answer(run, [true, false, false, false]);
    expect(run.result().skills).toEqual([{ skill: 'words', correct: 1, asked: 3 }, { skill: 'listening', correct: 0, asked: 1 }]);
  });

  it('has no unit left to start from when every stage is passed and nothing follows', () => {
    const run = new PlacementRun(a1Only, { rng: seededRng(1), audio: true });
    for (let i = 0; i < 5; i++) answer(run, pass);
    expect(run.current).toBeNull();
    expect(run.result()).toMatchObject({ passed: 5, total: 5, startUnitId: null });
  });

  it('ignores answers after the end', () => {
    const run = start();
    answer(run, [false, false, false, true]);
    expect(run.result().skills).toEqual([{ skill: 'words', correct: 0, asked: 3 }]);
  });
});

describe('placementStart', () => {
  it('gives the starting unit for a number of passed stages', () => {
    expect([0, 1, 2, 5].map((n) => placementStart(a1Only, n))).toEqual(['u00', 'u06', 'u12', null]);
  });

  it('goes on to the first unit after the last stage once that unit is ready', () => {
    expect(placementStart(withA2('approved'), 5)).toBe('u28');
    expect(placementStart(withA2('draft'), 5)).toBeNull();
  });
});

describe('placementUnits', () => {
  it('lists every earlier unit that is not passed yet', () => {
    const p = { ...emptyProgress(), units: new Map([['u01', { id: 'u01', passedAt: 1, bestScore: 1, attempts: 1 }]]) };
    expect(placementUnits(course, p, 'u06')).toEqual(['u00', 'u02', 'u03', 'u04', 'u05']);
    expect(placementUnits(course, p, 'u00')).toEqual([]);
  });

  it('lists every unit when the whole course is known', () => {
    expect(placementUnits(a1Only, emptyProgress(), null)).toHaveLength(28);
  });

  it('never lists a unit that is still being prepared', () => {
    expect(placementUnits(withA2('draft'), emptyProgress(), null)).toHaveLength(28);
    expect(placementUnits(withA2('approved'), emptyProgress(), 'u28')).toHaveLength(28);
  });
});

describe('placementSpreadDays', () => {
  it('keeps about 10 first reviews a day, and at least the usual 14 days', () => {
    expect(placementSpreadDays(50)).toBe(14);
    expect(placementSpreadDays(500)).toBe(50);
  });
});

describe('placementAvailable', () => {
  it('does not depend on units after the last stage', () => {
    expect(placementAvailable(withA2('draft'))).toBe(true);
  });

  it('needs stages and fully approved units', () => {
    expect(placementAvailable(course)).toBe(true);
    expect(placementAvailable(loadCourse(validRaw()))).toBe(false);
    const c = clone(approvedRaw) as Loose;
    c.words[0].status = 'draft';
    expect(placementAvailable(loadCourse(c))).toBe(false);
  });
});

describe('validateContent: placement.json', () => {
  const errorsOf = (mutate: (stages: Loose) => void) => {
    const c = clone(approvedRaw) as Loose;
    mutate(c.placement.stages);
    return validateContent(c).errors.join('\n');
  };

  it('accepts the shipped file', () => expect(errorsOf(() => {})).toBe(''));
  it('rejects an unknown unit', () => expect(errorsOf((s) => (s[0].through = 'u77'))).toMatch(/p1: unknown unit "u77"/));
  it('rejects stages out of order', () => expect(errorsOf((s) => (s[1].through = 'u04'))).toMatch(/p2: .*after/));
  it('rejects a last stage that leaves units out', () => expect(errorsOf((s) => s.pop())).toMatch(/last unit/));
  it('rejects repeated options', () => expect(errorsOf((s) => (s[0].questions[0].wrong[0] = s[0].questions[0].answer))).toMatch(/p1: .*options/));
  it('checks the Uzbek text', () => expect(errorsOf((s) => (s[0].questions[0].uz = "ko'k"))).toMatch(/placement\.json/));
});

describe('shipped passages', () => {
  // Function words, names and forms the course uses in its sentences without listing them as words.
  // "in" and "on" come from unit 10's grammar (in the morning, on Sunday), before their place meaning in unit 14.
  const extra = new Set('in on is a an the and but so to by with because me not am are was were has sara ali anna sam'.split(' '));
  const irregular: Record<string, string> = { went: 'go', left: 'leave', found: 'find', came: 'come', gave: 'give', said: 'say' };

  it('use only vocabulary taught up to their stage', () => {
    const known = new Set<string>(extra);
    let next = 0;
    const units = course.units;
    for (const stage of course.placement) {
      for (; next < units.length; next++) {
        for (const l of units[next]!.lessons) for (const w of l.words) for (const t of course.words.get(w)!.en.toLowerCase().split(' ')) known.add(t);
        if (units[next]!.id === stage.through) {
          next++;
          break;
        }
      }
      const knows = (t: string) => {
        const forms = [t, irregular[t], t.replace(/s$/, ''), t.replace(/es$/, ''), t.replace(/ing$/, '')];
        return forms.some((f) => f !== undefined && known.has(f));
      };
      const tokens = stage.passage!.text.toLowerCase().replace(/[^a-z' ]/g, ' ').split(/\s+/).filter(Boolean);
      expect(tokens.filter((t) => !knows(t)), stage.through).toEqual([]);
    }
  });
});

