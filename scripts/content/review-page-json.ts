/**
 * review:page-json <out.json> — the rows still to review, grouped by unit, for the phone review
 * page (a claude.ai artifact; its decisions are applied with review:import-decisions).
 *
 * Output: {"sections":[{n, title}], "items":[…]} with one item per line. Item fields are the page's
 * contract: k (decision key), kind, id, sec (unit order), en, uz, uzRead, ipa (US), exEn, exUz,
 * note (previous review note).
 */
import { writeFileSync } from 'node:fs';
import { readRawContent } from './fsContent';
import { decisionKey, exportReview, type ReviewRow } from './review';

interface UnitFile {
  order: number;
  title: string;
  grammar?: string[];
  lessons: { words?: string[] }[];
}

const KIND_ORDER = ['letter', 'sound', 'word', 'example', 'grammar'];
const UNIT0_TITLE = 'Alifbo va tovushlar';

const out = process.argv[2];
if (!out) {
  console.error('usage: npm run review:page-json -- <out.json>');
  process.exit(1);
}

const raw = readRawContent();
const units = (Object.values(raw.units) as UnitFile[]).sort((a, b) => a.order - b.order);
const unitOfWord = new Map<string, number>();
const unitOfGrammar = new Map<string, number>();
for (const unit of units) {
  for (const lesson of unit.lessons) for (const word of lesson.words ?? []) unitOfWord.set(word, unit.order);
  for (const topic of unit.grammar ?? []) unitOfGrammar.set(topic, unit.order);
}

/** The unit a review row belongs to: unit 0 for letters and sounds, else the unit teaching it. */
function unitOf(row: ReviewRow): number {
  if (row.kind === 'letter' || row.kind === 'sound') return 0;
  const unit = row.kind === 'grammar' ? unitOfGrammar.get(row.id) : unitOfWord.get(row.id.split('#')[0]!);
  if (unit === undefined) throw new Error(`${row.kind} ${row.id} is in no unit`);
  return unit;
}

const items = exportReview(raw).map((row) => ({
  k: decisionKey(row),
  kind: row.kind,
  id: row.id,
  sec: unitOf(row),
  en: row.en,
  uz: row.uz,
  uzRead: row.uzRead,
  ipa: row.ipa_us,
  exEn: row.example_en,
  exUz: row.example_uz,
  note: row.comment,
}));
items.sort((a, b) => a.sec - b.sec || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));

// A word's extra examples follow the word itself.
const extraExamples = items.filter((item) => item.kind === 'example');
const ordered: typeof items = [];
for (const item of items) {
  if (item.kind === 'example') continue;
  ordered.push(item);
  if (item.kind === 'word') ordered.push(...extraExamples.filter((e) => e.id.split('#')[0] === item.id));
}

const sections = units.map((unit) => ({ n: unit.order, title: unit.order === 0 ? UNIT0_TITLE : unit.title }));
writeFileSync(out, `{"sections":${JSON.stringify(sections)},"items":[\n${ordered.map((i) => JSON.stringify(i)).join(',\n')}\n]}\n`);
console.log(`review:page-json — ${out}: ${ordered.length} items in ${sections.length} sections`);
