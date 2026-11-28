import { describe, expect, it } from 'vitest';
import { uz } from '../src/i18n/uz';
import { apostropheIssue, hasCyrillic } from '../src/content/uzText';

/** Collects every string in uz.ts, calling template functions with sample arguments. */
function strings(node: unknown, at = 'uz'): [string, string][] {
  if (typeof node === 'string') return [[at, node]];
  if (typeof node === 'function') {
    const tries: unknown[][] = [[3, 4], [{ name: 'Ali', words: 3, lessons: 2, xp: 10, date: '2026-03-10' }], [['a', 'b']], ['Ali']];
    for (const args of tries) {
      try {
        const out: unknown = node(...args);
        if (typeof out === 'string' && !out.includes('undefined')) return strings(out, `${at}()`);
      } catch {
        // try the next argument shape
      }
    }
    throw new Error(`cannot sample ${at}`);
  }
  if (Array.isArray(node)) return node.flatMap((v, i) => strings(v, `${at}[${i}]`));
  if (node && typeof node === 'object') return Object.entries(node).flatMap(([k, v]) => strings(v, `${at}.${k}`));
  return [];
}

describe('src/i18n/uz.ts', () => {
  const all = strings(uz);

  it('has strings', () => expect(all.length).toBeGreaterThan(100));

  it('uses no Cyrillic', () => {
    expect(all.filter(([, s]) => hasCyrillic(s))).toEqual([]);
  });

  it('uses ʻ (U+02BB) after o/g and ʼ (U+02BC) for the tutuq belgisi', () => {
    expect(all.filter(([, s]) => apostropheIssue(s) !== null)).toEqual([]);
  });

  it('addresses the learner as siz, never sen', () => {
    const sen = /\b(sen|seni|senga|sening|qil|bos|tanla|yoz)\b/i;
    expect(all.filter(([, s]) => sen.test(s))).toEqual([]);
  });
});
