import { describe, expect, it } from 'vitest';
import { validateContent } from '../src/content/validate';
import { buildCourse, loadCourse } from '../src/content/loader';
import { normalizeUzApostrophes, apostropheIssue, hasCyrillic } from '../src/content/uzText';
import { visitUzFields } from '../src/content/schema';
import { validRaw, type Loose } from './fixtures/content';

const errorsOf = (mutate: (raw: Loose) => void): string[] => {
  const raw: Loose = validRaw();
  mutate(raw);
  return validateContent(raw).errors;
};

describe('content:validate', () => {
  it('passes on valid data', () => {
    const r = validateContent(validRaw());
    expect(r.errors).toEqual([]);
    expect(r.bundle).toBeDefined();
  });

  it('fails on a schema error', () => {
    const errors = errorsOf((r) => (r.words[0].pos = 'banana'));
    expect(errors.join('\n')).toMatch(/words\.json\[0\]\.pos/);
  });

  it('fails on an unknown field (strict schemas catch typos)', () => {
    expect(errorsOf((r) => (r.words[0].exampels = []))).not.toEqual([]);
  });

  it('fails on a dangling word id in a lesson', () => {
    expect(errorsOf((r) => r.units['01-salomlashish.json'].lessons[0].words.push('nope')).join()).toMatch(/unknown word "nope"/);
  });

  it('fails on a dangling grammar id', () => {
    expect(errorsOf((r) => (r.units['01-salomlashish.json'].grammar = ['missing'])).join()).toMatch(/unknown grammar topic "missing"/);
  });

  it('fails on a dangling letter or sound id', () => {
    expect(errorsOf((r) => r.units['00-alifbo.json'].lessons[0].letters.push('z')).join()).toMatch(/unknown letter "z"/);
    expect(errorsOf((r) => r.units['00-alifbo.json'].lessons[1].sounds.push('ng')).join()).toMatch(/unknown sound "ng"/);
  });

  it("fails when a letter's example word does not start with that letter (the first-letter drill relies on it)", () => {
    expect(errorsOf((r) => (r.sounds.letters[0].example.en = 'cat')).join()).toMatch(/letter a: example "cat" does not start with "a"/);
    expect(errorsOf((r) => (r.sounds.letters[0].example.en = 'Apple'))).toEqual([]);
  });

  it('fails on a duplicate word id', () => {
    expect(
      errorsOf((r) => r.words.push({ ...r.words[0], en: 'hi' })).join(),
    ).toMatch(/duplicate word id: hello/);
  });

  it('fails on a duplicate English headword', () => {
    expect(errorsOf((r) => r.words.push({ ...r.words[0], id: 'hello-2', en: 'Hello' })).join()).toMatch(
      /duplicate English headword: hello/,
    );
  });

  it('fails on duplicate exercise ids across units and grammar', () => {
    expect(
      errorsOf((r) => (r.grammar['to-be-1.json'].exercises[0].id = 'u01l1b1')).join(),
    ).toMatch(/duplicate exercise id: u01l1b1/);
  });

  it('fails on a word with no Uzbek meaning', () => {
    expect(errorsOf((r) => (r.words[1].uz = [])).join()).toMatch(/goodbye: no Uzbek meaning/);
  });

  it('fails on a word with no example', () => {
    expect(errorsOf((r) => (r.words[1].examples = [])).join()).toMatch(/goodbye: no example/);
  });

  it('fails on Cyrillic in any Uzbek field', () => {
    // Cyrillic "а" (U+0430) hidden inside a Latin word.
    expect(errorsOf((r) => (r.words[0].uz = ['sаlom'])).join()).toMatch(/Cyrillic/);
    expect(errorsOf((r) => (r.words[0].examples[0].uz = 'Салом')).join()).toMatch(/Cyrillic/);
    expect(errorsOf((r) => (r.grammar['to-be-1.json'].explanation = 'Мен')).join()).toMatch(/Cyrillic/);
    expect(errorsOf((r) => (r.sounds.sounds[0].title = 'Тил')).join()).toMatch(/Cyrillic/);
  });

  it('fails on non-normalised apostrophes', () => {
    expect(errorsOf((r) => (r.words[3].uz = ["yo'q"])).join()).toMatch(/non-normalised apostrophe/);
    expect(errorsOf((r) => (r.words[3].uz = ['yo’q'])).join()).toMatch(/non-normalised apostrophe/);
    expect(errorsOf((r) => (r.units['01-salomlashish.json'].title = 'Ta`lim')).join()).toMatch(/non-normalised/);
    // Tutuq where oʻ belongs, and oʻkina where tutuq belongs.
    expect(errorsOf((r) => (r.words[3].uz = ['yoʼq'])).join()).toMatch(/non-normalised/);
    expect(errorsOf((r) => (r.words[3].uz = ['maʻno'])).join()).toMatch(/non-normalised/);
  });

  it('fails when a unit file prefix does not match its order', () => {
    const raw: Loose = validRaw();
    raw.units['05-sonlar.json'] = raw.units['02-sonlar.json'];
    delete raw.units['02-sonlar.json'];
    expect(validateContent(raw).errors.join()).toMatch(/does not match order/);
  });

  it('fails when a grammar lesson uses a topic its unit does not list', () => {
    expect(errorsOf((r) => (r.units['01-salomlashish.json'].grammar = [])).join()).toMatch(/not listed in the unit/);
  });
});

describe('Uzbek text', () => {
  it('normalises apostrophes after o/g to ʻ and elsewhere to ʼ', () => {
    expect(normalizeUzApostrophes("o'zbek g'isht ma'no")).toBe('oʻzbek gʻisht maʼno');
    expect(normalizeUzApostrophes('O`zbekiston')).toBe('Oʻzbekiston');
    expect(normalizeUzApostrophes('ta’lim')).toBe('taʼlim');
    expect(normalizeUzApostrophes('yoʼq')).toBe('yoʻq');
  });

  it('is idempotent on clean text', () => {
    const clean = 'Oʻzbekiston, taʼlim, togʻ';
    expect(normalizeUzApostrophes(clean)).toBe(clean);
    expect(apostropheIssue(clean)).toBeNull();
  });

  it('detects Cyrillic', () => {
    expect(hasCyrillic('salom')).toBe(false);
    expect(hasCyrillic('saлom')).toBe(true);
  });

  it('visits and rewrites every Uzbek field of a file', () => {
    const raw: Loose = validRaw();
    raw.words[3].uz = ["yo'q"];
    raw.words[3].examples[0].uz = "Yo'q, rahmat.";
    visitUzFields('words', raw.words, (v) => normalizeUzApostrophes(v));
    expect(raw.words[3].uz[0]).toBe('yoʻq');
    expect(raw.words[3].examples[0].uz).toBe('Yoʻq, rahmat.');
  });
});

describe('course loader', () => {
  it('gives the app only approved content', () => {
    const raw: Loose = validRaw();
    raw.words[5].status = 'draft';
    const course = loadCourse(raw);
    expect(course.words.has('one')).toBe(false);
    expect(course.words.has('hello')).toBe(true);
  });

  it('marks a unit unplayable when any referenced word is not approved', () => {
    const raw: Loose = validRaw();
    raw.words[5].status = 'fix';
    const course = loadCourse(raw);
    const u02 = course.units.find((u) => u.id === 'u02')!;
    expect(u02.playable).toBe(false);
    expect(u02.lessons).toEqual([]);
    expect(course.lessons.has('u02l1')).toBe(false);
  });

  it('marks a unit unplayable when its grammar topic is not approved', () => {
    const raw: Loose = validRaw();
    raw.grammar['to-be-1.json'].status = 'draft';
    const course = loadCourse(raw);
    expect(course.units.find((u) => u.id === 'u01')!.playable).toBe(false);
    expect(course.exercises.has('to-be-1-e1')).toBe(false);
  });

  it('marks unit 0 unplayable when a sound is not approved', () => {
    const raw: Loose = validRaw();
    raw.sounds.sounds[0].status = 'draft';
    expect(loadCourse(raw).units[0]!.playable).toBe(false);
  });

  it('orders units and lists lesson items, with grammar exercises in the grammar lesson', () => {
    const course = loadCourse(validRaw());
    expect(course.units.map((u) => u.id)).toEqual(['u00', 'u01', 'u02']);
    expect(course.lessons.get('u00l1')!.items).toEqual(['l:a', 'l:b']);
    expect(course.lessons.get('u01l1')!.items).toEqual(['w:hello', 'w:goodbye', 'w:yes', 'w:no', 'x:u01l1b1']);
    expect(course.lessons.get('u01l2')!.items).toEqual(['w:name', 'x:to-be-1-e1']);
    expect(course.lessons.get('u01l2')!.grammar).toBe('to-be-1');
  });

  it('throws on invalid content', () => {
    const raw: Loose = validRaw();
    raw.words[0].uz = [];
    expect(() => loadCourse(raw)).toThrow(/no Uzbek meaning/);
  });

  it('buildCourse works from an already parsed bundle', () => {
    const { bundle } = validateContent(validRaw());
    expect(buildCourse(bundle!).units).toHaveLength(3);
  });
});
