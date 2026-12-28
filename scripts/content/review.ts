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
  letter: ['uz', 'uzRead', 'example_uz'],
  sound: ['uz', 'example_uz'],
  sentence: ['uz'],
  text: ['example_uz'],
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

/** Unit 0 letter: name and note in Uzbek, example word. Review comments go to `reviewNote` (`note` is learner-facing). */
function letterRow(l: Json): ReviewRow {
  return row({
    kind: 'letter',
    id: l.id,
    en: `${String(l.id).toUpperCase()} ${l.id}`,
    uz: l.note,
    uzRead: l.nameUz,
    ipa_us: l.nameIpa,
    example_en: l.example?.en,
    example_uz: l.example?.uz,
    comment: l.reviewNote ?? '',
  });
}

const PAIR_SEP = ' / ';

/** Unit 0 sound: title on the first line of `uz`, then the explanation; examples, then minimal pairs, one per line. */
function soundRow(s: Json): ReviewRow {
  const lines = [...(s.examples ?? []).map((e: Json) => [e]), ...(s.pairs ?? [])] as Json[][];
  return row({
    kind: 'sound',
    id: s.id,
    en: s.ipa,
    uz: `${s.title}\n${s.explanation}`,
    example_en: lines.map((l) => l.map((x) => x.en).join(PAIR_SEP)).join('\n'),
    example_uz: lines.map((l) => l.map((x) => x.uz).join(PAIR_SEP)).join('\n'),
    comment: s.note ?? '',
  });
}

/** Exercises written for a lesson, by id. */
function lessonExercises(raw: RawContent): Map<string, Json> {
  return new Map((Object.values(raw.units) as Json[]).flatMap((u) => u.lessons.flatMap((l: Json) => (l.extra ?? []).map((e: Json) => [e.id as string, e]))));
}

/** A sentence to build; `example_en` lists the other accepted answers. */
function sentenceRow(e: Json): ReviewRow {
  return row({ kind: 'sentence', id: e.id, en: e.en, uz: e.uz, example_en: (e.accept ?? []).join('\n'), comment: e.note ?? '' });
}

/** Reading lessons by id. */
function readings(raw: RawContent): Map<string, Json> {
  return new Map((Object.values(raw.units) as Json[]).flatMap((u) => u.lessons.filter((l: Json) => l.reading).map((l: Json) => [l.id as string, l.reading])));
}

/** A reading text: its lines, and the questions (first 2 by ear) with the right answer marked ✓. Questions are changed through a comment. */
function textRow(id: string, r: Json): ReviewRow {
  const line = (l: Json, text: string) => (l.who ? `${l.who}: ${text}` : text);
  return row({
    kind: 'text',
    id,
    en: 'Matn',
    uz: r.questions.map((q: Json, i: number) => `${i + 1}. ${i < 2 ? '(tinglab) ' : ''}${q.uz}\n✓ ${q.answer} / ${q.wrong.join(' / ')}`).join('\n'),
    example_en: r.lines.map((l: Json) => line(l, l.en)).join('\n'),
    example_uz: r.lines.map((l: Json) => line(l, l.uz)).join('\n'),
    comment: r.note ?? '',
  });
}

export function exportReview(raw: RawContent): ReviewRow[] {
  const rows: ReviewRow[] = [];
  for (const w of raw.words as Json[]) if (NEEDS_REVIEW.has(w.status)) rows.push(...wordRows(w));
  for (const f of Object.keys(raw.grammar).sort()) {
    const g = raw.grammar[f] as Json;
    if (NEEDS_REVIEW.has(g.status)) rows.push(grammarRow(g));
  }
  const sounds = raw.sounds as Json;
  for (const l of sounds.letters ?? []) if (NEEDS_REVIEW.has(l.status)) rows.push(letterRow(l));
  for (const s of sounds.sounds ?? []) if (NEEDS_REVIEW.has(s.status)) rows.push(soundRow(s));
  for (const e of lessonExercises(raw).values()) if (NEEDS_REVIEW.has(e.status)) rows.push(sentenceRow(e));
  for (const [id, r] of readings(raw)) if (NEEDS_REVIEW.has(r.status)) rows.push(textRow(id, r));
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
  const letters = new Map<string, Json>(((raw.sounds as Json).letters ?? []).map((l: Json) => [l.id as string, l]));
  const sounds = new Map<string, Json>(((raw.sounds as Json).sounds ?? []).map((s: Json) => [s.id as string, s]));

  const texts = readings(raw);
  const sentences = lessonExercises(raw);

  // What each row looked like on export, to tell the owner's edits from untouched cells.
  const exported = new Map<string, ReviewRow>();
  for (const w of words.values()) for (const r of wordRows(w)) exported.set(`${r.kind}:${r.id}`, r);
  for (const g of grammar.values()) exported.set(`grammar:${g.id}`, grammarRow(g));
  for (const l of letters.values()) exported.set(`letter:${l.id}`, letterRow(l));
  for (const s of sounds.values()) exported.set(`sound:${s.id}`, soundRow(s));

  for (const [id, e] of sentences) exported.set(`sentence:${id}`, sentenceRow(e));
  for (const [id, r] of texts) exported.set(`text:${id}`, textRow(id, r));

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
    const entity = kind === 'word' || kind === 'example' ? `word:${base.id.split('#')[0]}` : `${kind}:${base.id}`;
    const exampleNo = kind === 'example' ? Number(base.id.split('#')[1]) : kind === 'word' ? 1 : 0;
    const p = pending.get(entity) ?? { rows: [] };
    p.rows.push({ row: { ...r, status }, exportedAs: base, exampleNo });
    pending.set(entity, p);
  });

  const changed: string[] = [];
  for (const [entity, p] of pending) {
    const [kind, id] = entity.split(':') as ['word' | 'grammar' | 'letter' | 'sound' | 'sentence' | 'text', string];
    const target = { word: words, grammar, letter: letters, sound: sounds, sentence: sentences, text: texts }[kind].get(id) as Json;
    const before = JSON.stringify(target);
    const first = p.rows[0]!;
    if (kind === 'word') applyWordEdits(target, p, warnings);
    else if (kind === 'grammar') applyGrammarEdits(target, first.row, first.exportedAs, warnings);
    else if (kind === 'sentence') applySentenceEdits(target, first.row, first.exportedAs);
    else if (kind === 'text') applyTextEdits(id, target, first.row, first.exportedAs, warnings);
    else if (kind === 'letter') applyLetterEdits(target, first.row, first.exportedAs);
    else applySoundEdits(target, first.row, first.exportedAs, warnings);
    // A letter's `note` is the learner-facing explanation, so its review comment lives in `reviewNote`.
    const noteField = kind === 'letter' ? 'reviewNote' : 'note';

    const fixes = p.rows.filter((x) => x.row.status === 'fix');
    const mainOk = p.rows.some((x) => x.exampleNo <= 1 && x.row.status === 'ok');
    if (fixes.length) {
      target.status = 'fix';
      target[noteField] = fixes
        .map((x) => (x.exampleNo > 1 ? `misol ${x.exampleNo}: ` : '') + x.row.comment.trim())
        .filter((s) => s.trim() !== '')
        .join(' | ');
      if (!target[noteField]) warnings.push(`${entity}: fix izohsiz — nimani tuzatish kerakligini comment ustuniga yozing`);
    } else if (mainOk) {
      target.status = 'approved';
      target[noteField] = '';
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

function applySentenceEdits(e: Json, r: ReviewRow, base: ReviewRow): void {
  if (r.uz.trim() !== base.uz.trim() && norm(r.uz)) e.uz = norm(r.uz);
}

function applyTextEdits(id: string, t: Json, r: ReviewRow, base: ReviewRow, warnings: string[]): void {
  if (r.example_uz.trim() === base.example_uz.trim()) return;
  const lines = r.example_uz.trim().split('\n');
  if (lines.length !== t.lines.length) {
    warnings.push(`text:${id}: qatorlar soni oʻzgargan (${t.lines.length} → ${lines.length}) — tahrirlar qabul qilinmadi`);
    return;
  }
  lines.forEach((line, i) => {
    const l = t.lines[i];
    const text = norm(l.who && line.startsWith(`${l.who}:`) ? line.slice(l.who.length + 1) : line);
    if (text) l.uz = text;
  });
}

function applyLetterEdits(l: Json, r: ReviewRow, base: ReviewRow): void {
  if (r.uz.trim() !== base.uz.trim() && norm(r.uz)) l.note = norm(r.uz);
  if (r.uzRead.trim() !== base.uzRead.trim() && norm(r.uzRead)) l.nameUz = norm(r.uzRead);
  if (r.example_uz.trim() !== base.example_uz.trim() && norm(r.example_uz)) l.example.uz = norm(r.example_uz);
}

function applySoundEdits(s: Json, r: ReviewRow, base: ReviewRow, warnings: string[]): void {
  if (r.uz.trim() !== base.uz.trim()) {
    const [title = '', ...rest] = r.uz.split('\n');
    if (norm(title)) s.title = norm(title);
    if (norm(rest.join(' '))) s.explanation = norm(rest.join(' '));
  }
  if (r.example_uz.trim() === base.example_uz.trim()) return;
  const lines = r.example_uz.split('\n');
  const targets = [...(s.examples ?? []).map((e: Json) => [e]), ...(s.pairs ?? [])] as Json[][];
  const shapeOk = lines.length === targets.length && lines.every((l, i) => l.split(PAIR_SEP).length === targets[i]!.length);
  if (!shapeOk) {
    warnings.push(`sound:${s.id}: misol/juftlik qatorlari oʻzgargan — tahrirlar qabul qilinmadi`);
    return;
  }
  lines.forEach((l, i) => l.split(PAIR_SEP).forEach((uz, k) => norm(uz) && (targets[i]![k].uz = norm(uz))));
}

/** One decision saved by the phone review page (`decisions/<kind>:<id>` with `#` as `~`). */
export interface Decision {
  s: 'ok' | 'fix' | string;
  c?: string;
  uz?: string;
  uzRead?: string;
  exUz?: string;
}

/**
 * Turns the review page's decisions into review rows, as if the owner had filled the CSV:
 * the exported row with status, comment and any edited Uzbek cells. A decision for an
 * item that no longer needs review becomes a row applyReview reports and skips.
 */
/** A review row's id in the page's database: `<kind>:<id>`, with `#` (not allowed in db ids) as `~`. */
export function decisionKey(r: { kind: string; id: string }): string {
  return `${r.kind}:${r.id.replaceAll('#', '~')}`;
}

export function parseDecisionKey(key: string): { kind: string; id: string } {
  const [kind = '', ...rest] = key.split(':');
  return { kind, id: rest.join(':').replaceAll('~', '#') };
}

/**
 * The decision key a saved decision file stands for. The saver percent-encodes the key and
 * spells its "~" as "@" (`example%3Ahello@2.json` → `example:hello~2`).
 */
export function decisionKeyFromFileName(fileName: string): string {
  return decodeURIComponent(fileName.replace(/\.json$/, '')).replaceAll('@', '~');
}

export function decisionsToRows(raw: RawContent, decisions: Record<string, Decision>): ReviewRow[] {
  const exported = new Map(exportReview(raw).map((r) => [`${r.kind}:${r.id}`, r]));
  return Object.entries(decisions).map(([key, d]) => {
    const { kind, id } = parseDecisionKey(key);
    const base = exported.get(`${kind}:${id}`) ?? row({ kind, id });
    return {
      ...base,
      status: d.s,
      comment: d.c ?? '',
      ...(d.uz !== undefined ? { uz: d.uz } : {}),
      ...(d.uzRead !== undefined ? { uzRead: d.uzRead } : {}),
      ...(d.exUz !== undefined ? { example_uz: d.exUz } : {}),
    };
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
