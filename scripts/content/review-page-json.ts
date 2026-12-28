/**
 * review:page-json <out.json> [--collection <name>] [--skip-ok <decisions dir>] — the rows still to
 * review, grouped by unit, for the phone review page (a claude.ai artifact; its decisions are applied
 * with review:import-decisions).
 *
 * --collection names the page's db collection for this round (default `decisions`), so a new round
 * starts empty instead of showing the previous round's marks.
 * --skip-ok leaves out rows the owner already marked ok in an earlier round's saved decisions; import
 * those decisions together with the new round's, since a word is approved only with its main row ok.
 *
 * Output: {"collection", "sections":[{n, title}], "items":[…]} with one item per line. Item fields
 * are the page's contract: k (decision key), kind, id, sec (unit order), en, uz, uzRead, ipa (US),
 * exEn, exUz, note (previous review note). Example rows carry their word's uz, uzRead and ipa so the
 * sentence can be judged against the word.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readRawContent } from './fsContent';
import { decisionKey, decisionKeyFromFileName, exportReview, type Decision, type ReviewRow } from './review';

interface UnitFile {
  order: number;
  title: string;
  grammar?: string[];
  lessons: { id: string; words?: string[]; extra?: { id: string }[] }[];
}

const KIND_ORDER = ['letter', 'sound', 'word', 'example', 'grammar', 'sentence', 'text'];
const UNIT0_TITLE = 'Alifbo va tovushlar';

const [out, ...flags] = process.argv.slice(2);
const flag = (name: string) => {
  const i = flags.indexOf(name);
  return i >= 0 ? flags[i + 1] : undefined;
};
if (!out || flags.length % 2) {
  console.error('usage: npm run review:page-json -- <out.json> [--collection <name>] [--skip-ok <decisions dir>]');
  process.exit(1);
}
const collection = flag('--collection') ?? 'decisions';
const skipDir = flag('--skip-ok');
const alreadyOk = new Set<string>();
if (skipDir) {
  for (const f of readdirSync(skipDir).filter((f) => f.endsWith('.json'))) {
    const body = JSON.parse(readFileSync(join(skipDir, f), 'utf8')) as { data?: Decision } & Decision;
    if ((body.data ?? body).s === 'ok') alreadyOk.add(decisionKeyFromFileName(f));
  }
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
  if (row.kind === 'sentence') return units.find((u) => u.lessons.some((l) => l.extra?.some((e) => e.id === row.id)))!.order;
  if (row.kind === 'text') return units.find((u) => u.lessons.some((l) => l.id === row.id))!.order;
  const unit = row.kind === 'grammar' ? unitOfGrammar.get(row.id) : unitOfWord.get(row.id.split('#')[0]!);
  if (unit === undefined) throw new Error(`${row.kind} ${row.id} is in no unit`);
  return unit;
}

const rows = exportReview(raw);
const mainRowOf = new Map(rows.filter((row) => row.kind === 'word').map((row) => [row.id, row]));

const items = rows
  .filter((row) => !alreadyOk.has(decisionKey(row)))
  .map((row) => {
    const word = row.kind === 'example' ? mainRowOf.get(row.id.split('#')[0]!) : undefined;
    return {
      k: decisionKey(row),
      kind: row.kind,
      id: row.id,
      sec: unitOf(row),
      en: row.en,
      uz: word?.uz ?? row.uz,
      uzRead: word?.uzRead ?? row.uzRead,
      ipa: word?.ipa_us ?? row.ipa_us,
      exEn: row.example_en,
      exUz: row.example_uz,
      note: row.comment,
    };
  });
items.sort((a, b) => a.sec - b.sec || KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));

// A word's extra examples follow the word itself.
// A word's extra examples follow the word itself (or stand alone when the word row is skipped).
const extraExamples = items.filter((item) => item.kind === 'example');
const ordered: typeof items = [];
for (const item of items) {
  if (item.kind === 'example') {
    if (!items.some((w) => w.kind === 'word' && w.id === item.id.split('#')[0])) ordered.push(item);
    continue;
  }
  ordered.push(item);
  if (item.kind === 'word') ordered.push(...extraExamples.filter((e) => e.id.split('#')[0] === item.id));
}

// Only units with something to review, so the page's next/previous buttons skip the rest.
const used = new Set(ordered.map((item) => item.sec));
const sections = units.filter((unit) => used.has(unit.order)).map((unit) => ({ n: unit.order, title: unit.order === 0 ? UNIT0_TITLE : unit.title }));
writeFileSync(out, `{"collection":${JSON.stringify(collection)},"sections":${JSON.stringify(sections)},"items":[\n${ordered.map((i) => JSON.stringify(i)).join(',\n')}\n]}\n`);
console.log(`review:page-json — ${out}: ${ordered.length} items in ${sections.length} sections, collection ${collection}`);
