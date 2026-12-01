import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv, decodeCsvBytes } from '../scripts/content/csv';
import { applyReview, decisionKey, decisionKeyFromFileName, decisionsToRows, exportReview, parseDecisionKey, REVIEW_COLUMNS, reviewToTable, tableToReview, type ReviewRow } from '../scripts/content/review';
import { validRaw, type Loose } from './fixtures/content';

/** Content with two draft words (one with a second example) and a draft grammar topic. */
function draftRaw(): Loose {
  const raw: Loose = validRaw();
  raw.words[0].status = 'draft';
  raw.words[0].examples.push({ en: 'Hello, Tom!', uz: 'Salom, Tom!', source: { tatoeba: 123 } });
  raw.words[4].status = 'fix';
  raw.words[4].note = 'old note';
  raw.grammar['to-be-1.json'].status = 'draft';
  return raw;
}

const clone = <T>(v: T): T => structuredClone(v);

/** Simulates the owner editing the sheet: export → CSV text → edit → CSV text → rows. */
function roundTrip(raw: Loose, edit: (rows: string[][]) => void, save: (rows: string[][]) => string = toCsv): ReviewRow[] {
  const table = parseCsv(toCsv(reviewToTable(exportReview(raw))));
  edit(table);
  const { rows, missing } = tableToReview(parseCsv(save(table)));
  expect(missing).toEqual([]);
  return rows;
}

function cell(table: string[][], kind: string, id: string, col: (typeof REVIEW_COLUMNS)[number]): { set(v: string): void } {
  const head = table[0]!;
  const row = table.find((r) => r[0] === kind && r[1] === id);
  if (!row) throw new Error(`no row ${kind} ${id}`);
  return { set: (v) => (row[head.indexOf(col)] = v) };
}

describe('csv', () => {
  it('writes UTF-8 with BOM and CRLF, quoting only when needed', () => {
    const text = toCsv([
      ['a', 'b,c'],
      ['say "hi"', 'two\nlines'],
    ]);
    expect(text.startsWith('﻿')).toBe(true);
    expect(text).toBe('﻿a,"b,c"\r\n"say ""hi""","two\nlines"\r\n');
  });

  it('parses its own output back exactly, Uzbek characters included', () => {
    const rows = [
      ['kind', 'uz'],
      ['word', 'yoʻq, gʻisht; maʼno'],
      ['word', 'qator\r\nikki'],
      ['word', ''],
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });

  it('reads LF, CRLF, a trailing newline or none, and ignores blank lines', () => {
    expect(parseCsv('a,b\n1,2')).toEqual([['a', 'b'], ['1', '2']]);
    expect(parseCsv('a,b\r\n1,2\r\n\r\n')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('detects the semicolon Excel uses in Uzbek and Russian locales', () => {
    expect(parseCsv('﻿kind;id;uz\r\nword;hello;"salom; assalomu alaykum"\r\n')).toEqual([
      ['kind', 'id', 'uz'],
      ['word', 'hello', 'salom; assalomu alaykum'],
    ]);
  });

  it('decodes UTF-8 bytes and refuses a file Excel saved in a legacy code page', () => {
    const utf8 = new TextEncoder().encode('﻿kind,uz\r\nword,yoʻq\r\n');
    expect(decodeCsvBytes(utf8)).toEqual({ ok: true, text: '﻿kind,uz\r\nword,yoʻq\r\n' });
    // "yo?q" in Windows-1251 / 1252: 0xBF / 0x92 are not valid UTF-8 on their own.
    expect(decodeCsvBytes(Uint8Array.from([0x6b, 0x2c, 0x79, 0x6f, 0x92, 0x71]))).toEqual({ ok: false });
  });
});

describe('review export', () => {
  it('lists every draft/fix word, its extra examples and draft grammar, with the agreed columns', () => {
    const rows = exportReview(draftRaw());
    expect(Object.keys(rows[0]!)).toEqual([...REVIEW_COLUMNS]);
    expect(rows.map((r) => `${r.kind}:${r.id}`)).toEqual(['word:hello', 'example:hello#2', 'word:name', 'grammar:to-be-1']);
    const hello = rows[0]!;
    expect(hello).toMatchObject({ en: 'hello', uz: 'salom', uzRead: 'hello', ipa_us: 'hello', example_en: 'This is hello.', status: '', comment: '' });
    expect(rows[1]).toMatchObject({ en: 'hello', example_en: 'Hello, Tom!', example_uz: 'Salom, Tom!' });
    // A word sent back for fixing shows its previous note, so the owner can check it was addressed.
    expect(rows[2]!.comment).toBe('old note');
  });

  it('exports nothing when everything is approved', () => {
    expect(exportReview(validRaw())).toEqual([]);
  });
});

describe('review import (round trip)', () => {
  it('an untouched sheet changes nothing', () => {
    const raw = draftRaw();
    const before = clone(raw);
    const r = applyReview(raw, roundTrip(raw, () => {}));
    expect(raw).toEqual(before);
    expect(r.changed).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('changes exactly the edited rows: ok approves, fix keeps the comment, edited cells are applied', () => {
    const raw = draftRaw();
    const before = clone(raw);
    const rows = roundTrip(raw, (t) => {
      cell(t, 'word', 'hello', 'status').set('OK ');
      cell(t, 'word', 'hello', 'uz').set("salom; assalomu alaykum");
      cell(t, 'grammar', 'to-be-1', 'status').set('fix');
      cell(t, 'grammar', 'to-be-1', 'comment').set('Misollar koʻproq boʻlsin');
    });
    const r = applyReview(raw, rows);
    expect(r.changed.sort()).toEqual(['grammar:to-be-1', 'word:hello']);
    expect(r.warnings).toEqual([]);

    expect(raw.words[0]).toEqual({ ...before.words[0], status: 'approved', note: '', uz: ['salom', 'assalomu alaykum'] });
    expect(raw.grammar['to-be-1.json']).toEqual({ ...before.grammar['to-be-1.json'], status: 'fix', note: 'Misollar koʻproq boʻlsin' });
    // Everything else is untouched.
    expect(raw.words.slice(1)).toEqual(before.words.slice(1));
    expect(raw.units).toEqual(before.units);
    expect(raw.sounds).toEqual(before.sounds);
  });

  it('a fix on an extra example sends its word back with a labelled note, even when the word row says ok', () => {
    const raw = draftRaw();
    const rows = roundTrip(raw, (t) => {
      cell(t, 'word', 'hello', 'status').set('ok');
      cell(t, 'example', 'hello#2', 'status').set('fix');
      cell(t, 'example', 'hello#2', 'comment').set('Tom emas, Ali');
      cell(t, 'example', 'hello#2', 'example_uz').set("Salom, Ali!");
    });
    applyReview(raw, rows);
    expect(raw.words[0].status).toBe('fix');
    expect(raw.words[0].note).toBe('misol 2: Tom emas, Ali');
    // An edited Uzbek example no longer comes from Tatoeba's translation, but the English one still does.
    expect(raw.words[0].examples[1]).toEqual({ en: 'Hello, Tom!', uz: 'Salom, Ali!', source: { tatoeba: 123 } });
  });

  it('normalises apostrophes typed in Excel', () => {
    const raw = draftRaw();
    applyReview(raw, roundTrip(raw, (t) => cell(t, 'word', 'hello', 'example_uz').set("Bu o'g'il.")));
    expect(raw.words[0].examples[0].uz).toBe('Bu oʻgʻil.');
  });

  it('accepts a sheet re-saved by Excel (semicolons, every cell quoted) and by Google Sheets (no BOM, LF)', () => {
    const excel = (t: string[][]) => '﻿' + t.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n') + '\r\n';
    const sheets = (t: string[][]) => t.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n');
    for (const save of [excel, sheets]) {
      const raw = draftRaw();
      const before = clone(raw);
      const r = applyReview(raw, roundTrip(raw, (t) => cell(t, 'word', 'name', 'status').set('ok'), save));
      expect(r.changed).toEqual(['word:name']);
      expect(raw.words[4]).toEqual({ ...before.words[4], status: 'approved', note: '' });
      expect(raw.words.filter((_: unknown, i: number) => i !== 4)).toEqual(before.words.filter((_: unknown, i: number) => i !== 4));
    }
  });

  it('warns about unknown ids, unknown statuses and edits to read-only columns, and skips them', () => {
    const raw = draftRaw();
    const before = clone(raw);
    const rows = roundTrip(raw, (t) => {
      cell(t, 'word', 'hello', 'status').set('maybe');
      cell(t, 'word', 'name', 'en').set('names');
      t.push(['word', 'ghost', '', '', '', '', '', '', 'ok', '']);
    });
    const r = applyReview(raw, rows);
    expect(r.warnings).toHaveLength(3);
    expect(r.changed).toEqual([]);
    expect(raw).toEqual(before);
  });
});

describe('review of unit 0 letters and sounds', () => {
  function unit0Draft(): Loose {
    const raw: Loose = validRaw();
    raw.sounds.letters[1].status = 'draft';
    raw.sounds.sounds[0].status = 'draft';
    return raw;
  }

  it('exports letter and sound rows after the words', () => {
    const rows = exportReview(unit0Draft());
    expect(rows.map((r) => `${r.kind}:${r.id}`)).toEqual(['letter:b', 'sound:th']);
    expect(rows[0]).toMatchObject({ en: 'B b', uz: 'Oʻzbekcha "b" bilan bir xil.', uzRead: 'bi', ipa_us: 'biː', example_en: 'bag', example_uz: 'sumka' });
    expect(rows[1]).toMatchObject({ en: '/θ/', uz: 'Tilni tishlar orasiga qoʻying\nOʻzbek tilida bu tovush yoʻq.' });
    expect(rows[1]!.example_en.split('\n')).toEqual(['think', 'think / sink']);
    expect(rows[1]!.example_uz.split('\n')).toEqual(['oʻylamoq', 'oʻylamoq / chanoq']);
  });

  it('ok approves, and edits to the Uzbek cells are applied', () => {
    const raw = unit0Draft();
    const before = clone(raw);
    const r = applyReview(
      raw,
      roundTrip(raw, (t) => {
        cell(t, 'letter', 'b', 'status').set('ok');
        cell(t, 'letter', 'b', 'uzRead').set('bii');
        cell(t, 'sound', 'th', 'status').set('ok');
        cell(t, 'sound', 'th', 'example_uz').set("o'ylamoq\no'ylamoq / lavabo");
      }),
    );
    expect(r.warnings).toEqual([]);
    expect(r.changed.sort()).toEqual(['letter:b', 'sound:th']);
    expect(raw.sounds.letters[1]).toEqual({ ...before.sounds.letters[1], status: 'approved', nameUz: 'bii', reviewNote: '' });
    expect(raw.sounds.sounds[0].status).toBe('approved');
    expect(raw.sounds.sounds[0].pairs[0][1].uz).toBe('lavabo');
    expect(raw.sounds.letters[0]).toEqual(before.sounds.letters[0]);
  });

  it('fix keeps the comment in the note', () => {
    const raw = unit0Draft();
    applyReview(raw, roundTrip(raw, (t) => {
      cell(t, 'sound', 'th', 'status').set('fix');
      cell(t, 'sound', 'th', 'comment').set('Boshqa juftlik kerak');
    }));
    expect(raw.sounds.sounds[0]).toMatchObject({ status: 'fix', note: 'Boshqa juftlik kerak' });
  });
});

describe('decisions from the phone review page', () => {
  it('become review rows: status, comment and edited cells over the exported row', () => {
    const raw = draftRaw();
    const before = clone(raw);
    const rows = decisionsToRows(raw, {
      'word:hello': { s: 'ok', c: '', uz: 'salom; assalomu alaykum' },
      'example:hello~2': { s: 'fix', c: 'Tom emas, Ali', exUz: 'Salom, Ali!' },
      'grammar:to-be-1': { s: 'ok', c: '' },
    });
    const r = applyReview(raw, rows);
    expect(r.warnings).toEqual([]);
    expect(raw.words[0]).toMatchObject({ status: 'fix', note: 'misol 2: Tom emas, Ali', uz: ['salom', 'assalomu alaykum'] });
    expect(raw.words[0].examples[1].uz).toBe('Salom, Ali!');
    expect(raw.grammar['to-be-1.json'].status).toBe('approved');
    expect(raw.words[4]).toEqual(before.words[4]);
  });

  it('reports a decision for an item that no longer needs review', () => {
    const raw = draftRaw();
    const rows = decisionsToRows(raw, { 'word:ghost': { s: 'ok', c: '' } });
    expect(applyReview(raw, rows).warnings).toHaveLength(1);
  });
});

describe('decision keys', () => {
  it('encode a review row as a db-safe id and back', () => {
    expect(decisionKey({ kind: 'example', id: 'hello#2' })).toBe('example:hello~2');
    expect(decisionKey({ kind: 'word', id: 'thank-you' })).toBe('word:thank-you');
    expect(parseDecisionKey('example:hello~2')).toEqual({ kind: 'example', id: 'hello#2' });
    expect(parseDecisionKey('sound:voiced-end')).toEqual({ kind: 'sound', id: 'voiced-end' });
    expect(decisionKeyFromFileName('example%3Ahello@2.json')).toBe('example:hello~2');
    expect(decisionKeyFromFileName('word:t-shirt.json')).toBe('word:t-shirt');
  });
});
