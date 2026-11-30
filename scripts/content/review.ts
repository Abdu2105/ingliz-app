/**
 * review.csv: export every draft/fix item for the owner, and read their decisions back.
 * See docs/CONTENT.md "review.csv". Works on raw JSON so files keep their shape on write.
 */
import type { RawContent } from '../../src/content/schema';
import { normalizeUzApostrophes } from '../../src/content/uzText';

export const REVIEW_COLUMNS = ['kind', 'id', 'en', 'uz', 'uzRead', 'ipa_us', 'example_en', 'example_uz', 'status', 'comment'] as const;
export type ReviewColumn = (typeof REVIEW_COLUMNS)[number];
export type ReviewRow = Record<ReviewColumn, string>;

/** Columns the owner may edit; any other change is reported and the row skipped. */
const EDITABLE: Record<ReviewRow['kind'] & string, ReviewColumn[]> = {
  word: ['uz', 'uzRead', 'example_uz'],
  example: ['example_uz'],
  grammar: ['uz', 'example_uz'],
};
const ALWAYS_EDITABLE: ReviewColumn[] = ['status', 'comment'];

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

const NEEDS_REVIEW = new Set(['draft', 'fix']);
/** Separator for several Uzbek meanings in one cell. */
const MEANING_SEP = '; ';
/** Grammar exercises are listed after the examples, marked with this. */
const EXERCISE_MARK = '▸ ';

function row(r: Partial<ReviewRow>): ReviewRow {
  return Object.fromEntries(REVIEW_COLUMNS.map((c) => [c, r[c] ?? ''])) as ReviewRow;
}

function wordRows(w: Json): ReviewRow[] {
  const ex = (w.examples ?? []) as Json[];
  const rows = [
    row({
      kind: 'word',
      id: w.id,
      en: w.en,
      uz: (w.uz ?? []).join(MEANING_SEP),
      uzRead: w.uzRead ?? '',
      ipa_us: w.ipa?.us ?? '',
      example_en: ex[0]?.en,
      example_uz: ex[0]?.uz,
      comment: w.note ?? '',
    }),
  ];
  ex.slice(1).forEach((e, i) => rows.push(row({ kind: 'example', id: `${w.id}#${i + 2}`, en: w.en, example_en: e.en, example_uz: e.uz })));
  return rows;
}

function grammarRow(g: Json): ReviewRow {
  const lines = [...(g.examples ?? []), ...(g.exercises ?? []).map((e: Json) => ({ en: EXERCISE_MARK + e.en, uz: EXERCISE_MARK + e.uz }))];
  return row({
    kind: 'grammar',
    id: g.id,
    en: g.title,
    uz: g.explanation,
    example_en: lines.map((l) => l.en).join('\n'),
    example_uz: lines.map((l) => l.uz).join('\n'),
    comment: g.note ?? '',
  });
}

export function exportReview(raw: RawContent): ReviewRow[] {
  const rows: ReviewRow[] = [];
  for (const w of raw.words as Json[]) if (NEEDS_REVIEW.has(w.status)) rows.push(...wordRows(w));
  for (const f of Object.keys(raw.grammar).sort()) {
    const g = raw.grammar[f] as Json;
    if (NEEDS_REVIEW.has(g.status)) rows.push(grammarRow(g));
  }
  return rows;
}

export interface ImportResult {
  /** `kind:id` of every entry that changed. */
  changed: string[];
  warnings: string[];
}

interface Pending {
  rows: { row: ReviewRow; exportedAs: ReviewRow; exampleNo: number }[];
}

const norm = (s: string) => normalizeUzApostrophes(s.trim());

export function applyReview(raw: RawContent, rows: ReviewRow[]): ImportResult {
  const warnings: string[] = [];
  const words = new Map((raw.words as Json[]).map((w) => [w.id as string, w]));
  const grammar = new Map(Object.values(raw.grammar).map((g: Json) => [g.id as string, g]));

  // What each row looked like on export, to tell the owner's edits from untouched cells.
  const exported = new Map<string, ReviewRow>();
  for (const w of words.values()) for (const r of wordRows(w)) exported.set(`${r.kind}:${r.id}`, r);
  for (const g of grammar.values()) exported.set(`grammar:${g.id}`, grammarRow(g));

  const pending = new Map<string, Pending>();
  rows.forEach((input, i) => {
    const r = row(Object.fromEntries(REVIEW_COLUMNS.map((c) => [c, (input[c] ?? '').replace(/\r\n?/g, '\n')])));
    const where = `qator ${i + 2} (${r.kind} ${r.id})`;
    const kind = r.kind.trim();
    const base = exported.get(`${kind}:${r.id.trim()}`);
    if (!base || !(kind in EDITABLE)) return void warnings.push(`${where}: bunday element yoʻq — oʻtkazib yuborildi`);
    const status = r.status.trim().toLowerCase();
    if (status !== '' && status !== 'ok' && status !== 'fix') return void warnings.push(`${where}: status “${r.status}” — faqat ok yoki fix`);
    const editable = new Set([...EDITABLE[kind]!, ...ALWAYS_EDITABLE, 'kind', 'id']);
    const locked = REVIEW_COLUMNS.filter((c) => !editable.has(c) && r[c].trim() !== base[c].trim());
    if (locked.length) return void warnings.push(`${where}: ${locked.join(', ')} ustuni oʻzgartirilmaydi — qator oʻtkazib yuborildi`);
    const entity = kind === 'grammar' ? `grammar:${base.id}` : `word:${base.id.split('#')[0]}`;
    const exampleNo = kind === 'example' ? Number(base.id.split('#')[1]) : kind === 'word' ? 1 : 0;
    const p = pending.get(entity) ?? { rows: [] };
    p.rows.push({ row: { ...r, status }, exportedAs: base, exampleNo });
    pending.set(entity, p);
  });

  const changed: string[] = [];
  for (const [entity, p] of pending) {
    const [kind, id] = entity.split(':') as ['word' | 'grammar', string];
    const target = kind === 'word' ? words.get(id) : grammar.get(id);
    const before = JSON.stringify(target);
    if (kind === 'word') applyWordEdits(target, p, warnings);
    else applyGrammarEdits(target, p.rows[0]!.row, p.rows[0]!.exportedAs, warnings);

    const fixes = p.rows.filter((x) => x.row.status === 'fix');
    const mainOk = p.rows.some((x) => x.exampleNo <= 1 && x.row.status === 'ok');
    if (fixes.length) {
      target.status = 'fix';
      target.note = fixes
        .map((x) => (x.exampleNo > 1 ? `misol ${x.exampleNo}: ` : '') + x.row.comment.trim())
        .filter((s) => s.trim() !== '')
        .join(' | ');
      if (!target.note) warnings.push(`${entity}: fix izohsiz — nimani tuzatish kerakligini comment ustuniga yozing`);
    } else if (mainOk) {
      target.status = 'approved';
      target.note = '';
    }
    if (JSON.stringify(target) !== before) changed.push(entity);
  }
  return { changed, warnings };
}

function applyWordEdits(w: Json, p: Pending, warnings: string[]): void {
  for (const { row: r, exportedAs: base, exampleNo } of p.rows) {
    if (exampleNo === 1) {
      if (r.uz.trim() !== base.uz.trim()) {
        const uz = r.uz.split(';').map(norm).filter(Boolean);
        if (uz.length) w.uz = uz;
        else warnings.push(`word:${w.id}: uz boʻsh boʻlmasin — oʻzgarish qabul qilinmadi`);
      }
      if (r.uzRead.trim() !== base.uzRead.trim() && norm(r.uzRead)) w.uzRead = norm(r.uzRead);
    }
    const ex = w.examples?.[exampleNo - 1];
    if (ex && r.example_uz.trim() !== base.example_uz.trim() && norm(r.example_uz)) ex.uz = norm(r.example_uz);
  }
}

function applyGrammarEdits(g: Json, r: ReviewRow, base: ReviewRow, warnings: string[]): void {
  if (r.uz.trim() !== base.uz.trim() && norm(r.uz)) g.explanation = norm(r.uz);
  if (r.example_uz.trim() === base.example_uz.trim()) return;
  const lines = r.example_uz.split('\n').map((l) => norm(l.startsWith(EXERCISE_MARK) ? l.slice(EXERCISE_MARK.length) : l));
  const targets = [...(g.examples ?? []), ...(g.exercises ?? [])];
  if (lines.length !== targets.length) {
    warnings.push(`grammar:${g.id}: misollar soni oʻzgargan (${targets.length} → ${lines.length}) — misol tahrirlari qabul qilinmadi`);
    return;
  }
  targets.forEach((t, i) => {
    if (lines[i]) t.uz = lines[i];
  });
}

/** Rows → CSV table with a header line. */
export function reviewToTable(rows: ReviewRow[]): string[][] {
  return [[...REVIEW_COLUMNS], ...rows.map((r) => REVIEW_COLUMNS.map((c) => r[c]))];
}

/** CSV table → rows, matching columns by header name (so the owner may reorder or add columns). */
export function tableToReview(table: string[][]): { rows: ReviewRow[]; missing: ReviewColumn[] } {
  const [head = [], ...body] = table;
  const names = head.map((h) => h.trim());
  const missing = REVIEW_COLUMNS.filter((c) => !names.includes(c));
  const rows = body.map((cells) => row(Object.fromEntries(REVIEW_COLUMNS.map((c) => [c, cells[names.indexOf(c)] ?? '']))));
  return { rows, missing };
}
