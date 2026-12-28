import type { RawContent } from '../../src/content/schema';

/** A small, fully valid content set. Tests clone it and break one thing at a time. */
export function validRaw(): RawContent {
  const ex = (en: string, uz: string) => ({ en, uz, source: { author: 'claude' } });
  const word = (id: string, uz: string[], pos = 'noun') => ({
    id,
    en: id,
    pos,
    ipa: { us: id, gb: id },
    uzRead: id,
    uz,
    acceptEn: [id],
    examples: [ex(`This is ${id}.`, `Bu ${uz[0]}.`)],
    cefr: 'A1',
    lists: ['cefrj'],
    status: 'approved',
    note: '',
  });
  return {
    words: [
      word('hello', ['salom'], 'interj'),
      word('goodbye', ['xayr'], 'interj'),
      word('yes', ['ha'], 'interj'),
      word('no', ['yoʻq'], 'interj'),
      word('name', ['ism'], 'noun'),
      word('one', ['bir'], 'num'),
    ],
    units: {
      '00-alifbo.json': {
        id: 'u00',
        title: 'Alifbo va tovushlar',
        order: 0,
        cefr: 'A1',
        lessons: [{ id: 'u00l1', letters: ['a', 'b'] }, { id: 'u00l2', sounds: ['th'] }],
      },
      '01-salomlashish.json': {
        id: 'u01',
        title: 'Salomlashish',
        order: 1,
        cefr: 'A1',
        grammar: ['to-be-1'],
        lessons: [
          {
            id: 'u01l1',
            words: ['hello', 'goodbye', 'yes', 'no'],
            extra: [{ id: 'u01l1b1', type: 'build', uz: 'Salom, mening ismim Ali.', en: 'Hello, my name is Ali.', accept: [], status: 'approved' }],
          },
          { id: 'u01l2', words: ['name'], grammar: 'to-be-1' },
        ],
      },
      '02-sonlar.json': {
        id: 'u02',
        title: 'Sonlar',
        order: 2,
        cefr: 'A1',
        lessons: [{ id: 'u02l1', words: ['one'] }],
      },
    },
    grammar: {
      'to-be-1.json': {
        id: 'to-be-1',
        title: 'I am, you are',
        status: 'approved',
        explanation: 'Oʻzbek tilida "-man" qoʻshimchasi bor.',
        examples: [{ en: 'I am Ali.', uz: 'Men Aliman.' }],
        exercises: [{ id: 'to-be-1-e1', type: 'build', uz: 'Men Aliman.', en: 'I am Ali.', accept: ["I'm Ali."] }],
      },
    },
    sounds: {
      letters: [
        {
          id: 'a',
          nameIpa: 'eɪ',
          nameUz: 'ey',
          soundIpa: 'æ',
          note: 'Koʻpincha ochiq "e" kabi.',
          example: { en: 'apple', ipa: 'ˈæpəl', uz: 'olma' },
          status: 'approved',
        },
        {
          id: 'b',
          nameIpa: 'biː',
          nameUz: 'bi',
          soundIpa: 'b',
          note: 'Oʻzbekcha "b" bilan bir xil.',
          example: { en: 'bag', ipa: 'bæɡ', uz: 'sumka' },
          status: 'approved',
        },
      ],
      sounds: [
        {
          id: 'th',
          ipa: '/θ/',
          title: 'Tilni tishlar orasiga qoʻying',
          explanation: 'Oʻzbek tilida bu tovush yoʻq.',
          examples: [{ en: 'think', ipa: 'θɪŋk', uz: 'oʻylamoq' }],
          pairs: [[{ en: 'think', ipa: 'θɪŋk', uz: 'oʻylamoq' }, { en: 'sink', ipa: 'sɪŋk', uz: 'chanoq' }]],
          status: 'approved',
        },
      ],
    },
    credits: {
      sources: [
        { id: 'tatoeba', name: 'Tatoeba', url: 'https://tatoeba.org', licence: 'CC BY 2.0 FR', use: 'misol gaplar' },
      ],
      contributors: [{ name: 'Owner', role: 'tahrir' }],
    },
  };
}

/** Deep clone so a test can mutate freely. */
export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

// Loose accessors for mutating raw JSON in tests.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Loose = any;
