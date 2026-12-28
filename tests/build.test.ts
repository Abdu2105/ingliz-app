import { describe, expect, it } from 'vitest';
import { buildContent, forms, lessonSizes, type BuildSources } from '../scripts/content/buildCore';
import { Plan } from '../scripts/content/plan';
import { arpabetToIpa, ipaFromKaikki, normalizeIpa, type CefrjEntry } from '../scripts/content/sourceData';
import { validRaw, type Loose } from './fixtures/content';

const entry = (variants: string[], pos: string, cefr = 'A1'): CefrjEntry => ({ variants, pos, cefr, topics: [] });

function sources(): BuildSources {
  const list = [
    entry(['cat'], 'noun'),
    entry(['dog'], 'noun'),
    entry(['color', 'colour'], 'noun'),
    entry(['like'], 'verb'),
    entry(['like'], 'preposition', 'A2'),
    entry(['apple'], 'noun'),
    entry(['milk'], 'noun'),
    entry(['abandon'], 'verb', 'B1'),
  ];
  const cefrj = new Map<string, CefrjEntry[]>();
  for (const e of list) for (const v of e.variants) cefrj.set(v, [...(cefrj.get(v) ?? []), e]);
  return {
    cefrj,
    ngsl: new Map([
      ['cat', 900],
      ['like', 50],
    ]),
    kaikki: (h) => (h === 'cat' ? { us: 'kæt', gb: 'kæt' } : {}),
    cmudict: new Map([
      ['dog', 'dɔːɡ'],
      ['color', 'ˈkʌlɚ'],
    ]),
    sentences: [
      { enId: 1, en: 'I like my cat.', uzId: 101, uz: 'Men mushugimni yaxshi koʻraman.' },
      { enId: 2, en: 'The cat is black.' },
      { enId: 3, en: 'Dogs like milk.' },
      { enId: 4, en: 'Antidisestablishmentarianism is a cat word.' },
    ],
  };
}

const plan = (units: unknown[], grammar: unknown[] = []) => Plan.parse({ units, grammar });

describe('content:build', () => {
  it('creates draft words with IPA, lists, variants and the best Tatoeba candidates', () => {
    const raw: Loose = validRaw();
    const r = buildContent(plan([{ order: 3, slug: 'hayvonlar', title: 'Hayvonlar', topic: 'Animals', words: ['cat', 'dog', 'color', 'like:verb'] }]), sources(), raw);
    expect(r.newWords).toEqual(['cat', 'dog', 'color', 'like']);
    const cat = raw.words.find((w: Loose) => w.id === 'cat');
    // uzRead comes from the US IPA via the approved table.
    expect(cat).toMatchObject({ en: 'cat', pos: 'noun', ipa: { us: 'kæt', gb: 'kæt' }, uzRead: 'kæt', status: 'draft', lists: ['cefrj', 'ngsl'], acceptEn: ['cat'] });
    // The sentence with an Uzbek translation wins; a sentence full of unknown words is never picked.
    expect(cat.examples).toEqual([
      { en: 'I like my cat.', uz: 'Men mushugimni yaxshi koʻraman.', source: { tatoeba: 1 } },
      { en: 'The cat is black.', uz: '', source: { tatoeba: 2 } },
    ]);
    // A sentence is used for one word only; "Dogs" matches dog by inflection.
    expect(raw.words.find((w: Loose) => w.id === 'dog').examples).toEqual([{ en: 'Dogs like milk.', uz: '', source: { tatoeba: 3 } }]);
    expect(raw.words.find((w: Loose) => w.id === 'like').examples).toEqual([]);
    // US IPA comes from CMUdict when it has the word, normalised to the house style.
    expect(raw.words.find((w: Loose) => w.id === 'color')).toMatchObject({ acceptEn: ['color', 'colour'], ipa: { us: 'ˈkʌlər', gb: '' } });
    expect(r.noIpa).toEqual(['dog', 'color', 'like']);
    expect(r.noExample).toEqual(['color', 'like']);
  });

  it('never touches approved words, and only fills empty fields of drafts', () => {
    const raw: Loose = validRaw();
    raw.words.push({ id: 'cat', en: 'cat', pos: 'noun', ipa: { us: 'X', gb: '' }, uzRead: 'ket', uz: ['mushuk'], acceptEn: ['cat'], examples: [{ en: 'Mine.', uz: 'Meniki.', source: { author: 'claude' } }], cefr: 'A1', lists: [], status: 'draft', note: '' });
    const hello = structuredClone(raw.words[0]);
    buildContent(plan([{ order: 1, slug: 'salomlashish', title: 'Salomlashish', topic: 'Greetings', words: ['hello', 'cat'] }]), sources(), raw);
    expect(raw.words[0]).toEqual(hello);
    expect(raw.words.find((w: Loose) => w.id === 'cat')).toMatchObject({ ipa: { us: 'X', gb: 'kæt' }, uz: ['mushuk'], examples: [{ en: 'Mine.' }] });
  });

  it('keeps existing lessons, appends new words as lessons of 4–6, attaches grammar, and renames a unit file', () => {
    const raw: Loose = validRaw();
    const words = ['cat', 'dog', 'apple', 'milk', 'color', 'like:verb'];
    buildContent(
      plan([{ order: 2, slug: 'oziq-ovqat', title: 'Oziq-ovqat', topic: 'Food', grammar: ['have-1'], words: ['one', ...words] }], [{ id: 'have-1', title: 'I have' }]),
      sources(),
      raw,
    );
    expect(raw.units['02-sonlar.json']).toBeUndefined();
    const u = raw.units['02-oziq-ovqat.json'];
    expect(u).toMatchObject({ id: 'u02', title: 'Oziq-ovqat', order: 2, grammar: ['have-1'] });
    expect(u.lessons.map((l: Loose) => [l.id, l.words.length, l.grammar ?? null])).toEqual([
      ['u02l1', 1, null],
      ['u02l2', 6, 'have-1'],
    ]);
    expect(raw.grammar['have-1.json']).toMatchObject({ id: 'have-1', status: 'draft', explanation: '' });
  });

  it('flags A1 headwords with several parts of speech when the plan does not pick one', () => {
    const raw: Loose = validRaw();
    const s = sources();
    s.cefrj.set('drink', [entry(['drink'], 'noun'), entry(['drink'], 'verb')]);
    const r = buildContent(plan([{ order: 3, slug: 'x', title: 'X', topic: 'X', words: ['drink', 'like:verb', 'cat'] }]), s, raw);
    expect(r.ambiguous).toEqual(['drink (noun, verb)']);
  });

  it('drops Tatoeba Uzbek written in old or Turkish-style Latin, keeping the English sentence', () => {
    const raw: Loose = validRaw();
    const s = sources();
    s.sentences = [{ enId: 7, en: 'I have a cat.', uzId: 70, uz: 'Mening muşugim bor.' }];
    buildContent(plan([{ order: 3, slug: 'x', title: 'X', topic: 'X', words: ['cat'] }]), s, raw);
    expect(raw.words.find((w: Loose) => w.id === 'cat').examples).toEqual([{ en: 'I have a cat.', uz: '', source: { tatoeba: 7 } }]);
  });

  it('normalises apostrophes in Tatoeba Uzbek', () => {
    const raw: Loose = validRaw();
    const s = sources();
    s.sentences = [{ enId: 8, en: 'I like the cat.', uzId: 80, uz: "Menga mushuk yoqadi, o‘g'il." }];
    buildContent(plan([{ order: 3, slug: 'x', title: 'X', topic: 'X', words: ['cat'] }]), s, raw);
    expect(raw.words.find((w: Loose) => w.id === 'cat').examples[0].uz).toBe('Menga mushuk yoqadi, oʻgʻil.');
  });

  it('flags plan words that CEFR-J does not list as A1', () => {
    const raw: Loose = validRaw();
    const r = buildContent(plan([{ order: 3, slug: 'x', title: 'X', topic: 'X', words: ['abandon', 'zebra'] }]), sources(), raw);
    expect(r.notA1).toEqual(['abandon', 'zebra']);
  });

  it('gives an A2 unit its level, and its words the level CEFR-J lists', () => {
    const raw: Loose = validRaw();
    const s = sources();
    s.cefrj.set('zebra', [entry(['zebra'], 'noun', 'A2')]);
    const r = buildContent(plan([{ order: 28, slug: 'x', title: 'X', topic: 'X', cefr: 'A2', words: ['cat', 'zebra', 'abandon'] }]), s, raw);
    expect(raw.units['28-x.json'].cefr).toBe('A2');
    expect(['cat', 'zebra', 'abandon'].map((id) => raw.words.find((w: Loose) => w.id === id).cefr)).toEqual(['A1', 'A2', 'A2']);
    expect(r.notA1).toEqual(['abandon']);
  });

  it('rejects a plan with a word in two units', () => {
    expect(() =>
      plan([
        { order: 1, slug: 'a', title: 'A', topic: 'A', words: ['cat'] },
        { order: 2, slug: 'b', title: 'B', topic: 'B', words: ['cat'] },
      ]),
    ).toThrow(/unit 1 and unit 2/);
  });
});

describe('build helpers', () => {
  it('splits lessons into 4–6 words', () => {
    expect(lessonSizes(0)).toEqual([]);
    expect(lessonSizes(4)).toEqual([4]);
    expect(lessonSizes(7)).toEqual([4, 3]);
    expect(lessonSizes(12)).toEqual([6, 6]);
    expect(lessonSizes(18)).toEqual([5, 5, 4, 4]);
  });

  it('knows regular inflections', () => {
    expect(forms('study')).toEqual(expect.arrayContaining(['studies', 'studied', 'studying']));
    expect(forms('make')).toContain('making');
  });

  it('reads US/GB IPA from kaikki entries: untagged counts for both, regional US tags lose', () => {
    const entry = (sounds: [string, string[]][]) => JSON.stringify({ lang_code: 'en', sounds: sounds.map(([ipa, tags]) => ({ ipa, tags })) });
    expect(ipaFromKaikki(entry([['/ˈfaɪ̯v/', []], ['/ˈfaːv/', ['Southern-US']]]))).toEqual({ us: 'ˈfaɪv', gb: 'ˈfaɪv' });
    expect(ipaFromKaikki(entry([['/ɹaɪt/', []], ['[ɹaɪt]', ['Received-Pronunciation']], ['/ɹəɪt/', ['US']]]))).toEqual({ us: 'ɹaɪt', gb: 'ɹaɪt' });
    expect(ipaFromKaikki(entry([['/pleɪ̯/ [pɫ̥eɪ̯ ~ pʰɫeɪ̯]', ['General-American']]]))).toEqual({ us: 'pleɪ' });
    expect(ipaFromKaikki(entry([['/miːt/', []], ['/mit/', ['General-American']]]))).toEqual({ us: 'miːt', gb: 'miːt' });
    expect(ipaFromKaikki(entry([['/hɛˈloʊ/', ['General-American']], ['/hə-/', ['General-American']], ['/həˈləʊ/', ['Received-Pronunciation', 'UK']]]))).toEqual({
      us: 'hɛˈloʊ',
      gb: 'həˈləʊ',
    });
    const twoEntries = [entry([['/ˈwɔː.tə/', ['Received-Pronunciation', 'UK']]]), entry([['/ˈwɔtɚ/', ['General-American']]])].join('\n');
    expect(ipaFromKaikki(twoEntries)).toEqual({ us: 'ˈwɔtɚ', gb: 'ˈwɔːtə' });
  });

  it('normalises IPA to one dictionary style', () => {
    expect(normalizeIpa('ˈɡɹæn(d)ˌmʌðɚ')).toBe('ˈɡrændˌmʌðər');
    expect(normalizeIpa('ˈθɝzdeɪ')).toBe('ˈθɜːrzdeɪ');
    expect(normalizeIpa('ˈkɪt͡ʃ(ɪ)n')).toBe('ˈkɪtʃɪn');
    // One syllable: no stress mark.
    expect(normalizeIpa('ˈhiː')).toBe('hiː');
    expect(normalizeIpa('ˈfaɪv')).toBe('faɪv');
    expect(normalizeIpa('ˌtiːˈviː')).toBe('ˌtiːˈviː');
    expect(normalizeIpa('ɡʊd ˈnaɪt')).toBe('ɡʊd ˈnaɪt');
  });

  it('converts ARPAbet to IPA with stress', () => {
    expect(arpabetToIpa(['K', 'AE1', 'T'])).toBe('kæt');
    expect(arpabetToIpa(['HH', 'AH0', 'L', 'OW1'])).toBe('həˈloʊ');
    expect(arpabetToIpa(['W', 'AO1', 'T', 'ER0'])).toBe('ˈwɔːtɚ');
    // Stress goes before the whole syllable onset, and unstressed final IY is short.
    expect(arpabetToIpa(['B', 'R', 'AH1', 'DH', 'ER0'])).toBe('ˈbɹʌðɚ');
    expect(arpabetToIpa(['F', 'AE1', 'M', 'AH0', 'L', 'IY0'])).toBe('ˈfæməli');
    expect(arpabetToIpa(['AH0', 'G', 'R', 'IY1'])).toBe('əˈɡɹiː');
    expect(arpabetToIpa(['IH0', 'K', 'S', 'P', 'L', 'EY1', 'N'])).toBe('ɪkˈspleɪn');
  });
});
