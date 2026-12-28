/**
 * content:build core: turns the approved plan into data/ entries. Pure (no disk access), so it
 * can be tested. New entries are `draft`; approved entries are never touched, and draft/fix
 * entries only get fields that are still empty. See docs/CONTENT.md "Pipeline".
 */
import type { Cefr, RawContent } from '../../src/content/schema';
import { normalizeUzApostrophes } from '../../src/content/uzText';
import { parsePlanWord, type Plan } from './plan';
import { uzReadFromIpa } from './uzRead';
import { normalizeIpa, type CefrjEntry, type Ipa, type SentencePair } from './sourceData';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export interface BuildSources {
  cefrj: Map<string, CefrjEntry[]>;
  ngsl: Map<string, number>;
  /** kaikki.org IPA per headword. */
  kaikki(head: string): Ipa;
  cmudict: Map<string, string>;
  sentences: SentencePair[];
}

export interface BuildReport {
  newWords: string[];
  /** Plan words CEFR-J does not list at A1 or at the unit's level (kept, flagged for the owner). */
  notA1: string[];
  /** A1 headwords listed under several parts of speech where the plan did not pick one. */
  ambiguous: string[];
  /** Plan words with no IPA for an accent (filled in by hand while drafting). */
  noIpa: string[];
  /** Words whose uzRead could not be derived from the US IPA (written by hand). */
  noUzRead: string[];
  /** Words with no Tatoeba example candidate (examples are written by hand). */
  noExample: string[];
  /** Unit files written, renamed or created. */
  units: string[];
  newGrammar: string[];
}

const POS: Record<string, string> = {
  noun: 'noun',
  adjective: 'adj',
  verb: 'verb',
  'be-verb': 'verb',
  'do-verb': 'verb',
  'have-verb': 'verb',
  'modal auxiliary': 'verb',
  adverb: 'adv',
  pronoun: 'pron',
  determiner: 'det',
  preposition: 'prep',
  'infinitive-to': 'prep',
  conjunction: 'conj',
  interjection: 'interj',
  number: 'num',
};

export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const pad = (n: number) => String(n).padStart(2, '0');

/** Old or Turkish-style Uzbek Latin (ş, ç, ğ, ı…) is dropped; the sentence is then translated by hand. */
const OLD_LATIN = /[şçğıŞÇĞİñ]/;
function usableUzbek(uz: string | undefined): string {
  return uz && !OLD_LATIN.test(uz) ? normalizeUzApostrophes(uz) : '';
}

/** Splits n words into lessons of at most 6, about 5 each, as even as possible. */
export function lessonSizes(n: number): number[] {
  if (n === 0) return [];
  const count = Math.max(1, Math.ceil(n / 6), Math.round(n / 5));
  const sizes = Array.from({ length: count }, (_, i) => Math.floor(n / count) + (i < n % count ? 1 : 0));
  return sizes;
}

/** Surface forms that count as the word in a sentence (regular inflections only). */
export function forms(head: string): string[] {
  const h = head.toLowerCase();
  const out = new Set([h, `${h}s`, `${h}es`, `${h}ed`, `${h}d`, `${h}ing`, `${h}'s`]);
  if (/[^aeiou]y$/.test(h)) out.add(`${h.slice(0, -1)}ies`).add(`${h.slice(0, -1)}ied`);
  if (/e$/.test(h)) out.add(`${h.slice(0, -1)}ing`);
  return [...out];
}

const tokens = (s: string) => s.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) ?? [];

/** Tatoeba's stock names and the commonest function words always count as known. */
const ALWAYS_KNOWN = new Set(
  'tom mary john alice ken jane bob i you he she it we they me him us them my your his her its our their a an the this that these those is am are was were be to of in on at and or but not do does did'.split(' '),
);
/** A candidate sentence may have at most this many words the course does not teach. */
const MAX_UNKNOWN = 1;

interface Candidate {
  pair: SentencePair;
  score: number;
}

/** Picks up to `max` example sentences per word, preferring ones with an Uzbek translation whose other words the course teaches. */
function exampleFinder(sentences: SentencePair[], vocabulary: Set<string>) {
  const index = new Map<string, number[]>();
  const unknown: number[] = [];
  sentences.forEach((s, i) => {
    const t = tokens(s.en);
    unknown.push(t.filter((x) => !vocabulary.has(x) && !ALWAYS_KNOWN.has(x)).length);
    for (const tok of new Set(t)) {
      const list = index.get(tok);
      if (list) list.push(i);
      else index.set(tok, [i]);
    }
  });
  const used = new Set<number>();
  return (head: string, max = 2): SentencePair[] => {
    const parts = head.toLowerCase().split(/\s+/);
    const ids = new Set<number>();
    for (const f of forms(parts[0]!)) for (const i of index.get(f) ?? []) ids.add(i);
    const cands: Candidate[] = [];
    for (const i of ids) {
      const s = sentences[i]!;
      if (used.has(s.enId)) continue;
      if (parts.length > 1 && !s.en.toLowerCase().includes(head.toLowerCase())) continue;
      const len = tokens(s.en).length;
      if (len < 3 || unknown[i]! > MAX_UNKNOWN) continue;
      // Uzbek translation first, then all-known words, then about five words long.
      cands.push({ pair: s, score: (s.uz ? 10 : 0) - unknown[i]! * 3 - Math.abs(len - 5) * 0.3 });
    }
    cands.sort((a, b) => b.score - a.score || a.pair.enId - b.pair.enId);
    const picked = cands.slice(0, max).map((c) => c.pair);
    for (const p of picked) used.add(p.enId);
    return picked;
  };
}

function pickCefrj(sources: BuildSources, head: string, pos?: string): CefrjEntry | undefined {
  const entries = sources.cefrj.get(head.toLowerCase()) ?? [];
  const matching = pos ? entries.filter((e) => e.pos === pos || POS[e.pos] === pos) : entries;
  return matching.find((e) => e.cefr === 'A1') ?? matching[0];
}

/** US from CMUdict (consistent General American), else Wiktionary; GB from Wiktionary. Both normalised. */
function ipaFor(sources: BuildSources, head: string): Ipa {
  const k = sources.kaikki(head);
  const cmu = head
    .toLowerCase()
    .split(/\s+/)
    .map((p) => sources.cmudict.get(p));
  const us = cmu.every(Boolean) ? cmu.join(' ') : k.us;
  return { us: us && normalizeIpa(us), gb: k.gb && normalizeIpa(k.gb) };
}

export function buildContent(plan: Plan, sources: BuildSources, raw: RawContent): BuildReport {
  const report: BuildReport = { newWords: [], notA1: [], ambiguous: [], noIpa: [], noUzRead: [], noExample: [], units: [], newGrammar: [] };
  const words = raw.words as Json[];
  const byEn = new Map(words.map((w) => [`${w.en.toLowerCase()}|${w.pos}`, w]));
  const byEnAnyPos = new Map(words.map((w) => [w.en.toLowerCase(), w]));
  const ids = new Set(words.map((w) => w.id as string));

  const vocabulary = new Set<string>();
  for (const u of plan.units) for (const w of u.words) for (const p of parsePlanWord(w).head.split(/\s+/)) forms(p).forEach((f) => vocabulary.add(f));
  for (const w of words) for (const p of String(w.en).split(/\s+/)) forms(p).forEach((f) => vocabulary.add(f));
  const findExamples = exampleFinder(sources.sentences, vocabulary);

  /** Plan word → word id, creating or completing the entry. */
  const ensureWord = (planWord: string, level: Cefr): string => {
    const { head, pos: wantPos } = parsePlanWord(planWord);
    const entry = pickCefrj(sources, head, wantPos);
    if (!wantPos) {
      const a1Pos = [...new Set((sources.cefrj.get(head.toLowerCase()) ?? []).filter((e) => e.cefr === 'A1').map((e) => e.pos))];
      if (a1Pos.length > 1) report.ambiguous.push(`${planWord} (${a1Pos.join(', ')})`);
    }
    const pos = (wantPos && (POS[wantPos] ?? wantPos)) || (entry ? POS[entry.pos] : undefined) || (head.includes(' ') ? 'phrase' : 'noun');
    const en = entry?.variants.find((v) => v.toLowerCase() === head.toLowerCase()) ?? head;
    let w = byEn.get(`${en.toLowerCase()}|${pos}`) ?? (wantPos ? undefined : byEnAnyPos.get(en.toLowerCase()));
    const cefr = entry?.cefr === 'A1' ? 'A1' : level;
    if (entry?.cefr !== cefr) report.notA1.push(planWord);

    if (!w) {
      let id = slug(en);
      if (ids.has(id)) id = `${id}-${pos}`;
      ids.add(id);
      w = { id, en, pos, ipa: { us: '', gb: '' }, uzRead: '', uz: [], acceptEn: [...new Set([en, ...(entry?.variants ?? [])])], examples: [], cefr, lists: [], status: 'draft', note: '' };
      words.push(w);
      byEn.set(`${en.toLowerCase()}|${pos}`, w);
      byEnAnyPos.set(en.toLowerCase(), w);
      report.newWords.push(id);
    }
    if (w.status === 'approved') return w.id;

    // Fill only what is still empty.
    const ipa = ipaFor(sources, en);
    w.ipa ??= { us: '', gb: '' };
    if (!w.ipa.us && ipa.us) w.ipa.us = ipa.us;
    if (!w.ipa.gb && ipa.gb) w.ipa.gb = ipa.gb;
    if (!w.ipa.us || !w.ipa.gb) report.noIpa.push(w.id);
    if (!w.uzRead && w.ipa.us) {
      try {
        w.uzRead = uzReadFromIpa(w.ipa.us);
      } catch {
        report.noUzRead.push(w.id);
      }
    }
    const lists = new Set<string>(w.lists ?? []);
    if (entry) lists.add('cefrj');
    if (sources.ngsl.has(en.toLowerCase())) lists.add('ngsl');
    w.lists = [...lists].sort();
    if (!w.examples?.length) {
      w.examples = findExamples(en).map((p) => ({ en: p.en, uz: usableUzbek(p.uz), source: { tatoeba: p.enId } }));
      if (!w.examples.length) report.noExample.push(w.id);
    }
    return w.id;
  };

  // Units.
  const unitFiles = new Map(Object.entries(raw.units).map(([f, u]) => [(u as Json).order as number, f]));
  for (const pu of plan.units) {
    const file = `${pad(pu.order)}-${pu.slug}.json`;
    const oldFile = unitFiles.get(pu.order);
    const unit: Json = (oldFile ? raw.units[oldFile] : undefined) ?? { id: `u${pad(pu.order)}`, title: pu.title, order: pu.order, cefr: pu.cefr, grammar: [], lessons: [] };
    if (oldFile && oldFile !== file) delete raw.units[oldFile];
    unit.title = pu.title;
    unit.grammar = [...pu.grammar];

    const wordIds = pu.words.map((w) => ensureWord(w, pu.cefr));
    const placed = new Set((unit.lessons as Json[]).flatMap((l) => l.words ?? []));
    // Drop planned-out words from draft lessons; keep lessons that still teach something.
    const planned = new Set(wordIds);
    for (const l of unit.lessons as Json[]) l.words = (l.words ?? []).filter((id: string) => planned.has(id) || words.find((w) => w.id === id)?.status === 'approved');
    unit.lessons = (unit.lessons as Json[]).filter((l) => l.words.length || l.letters?.length || l.sounds?.length || l.extra?.length || l.grammar || l.reading);

    const fresh = wordIds.filter((id) => !placed.has(id));
    let next = Math.max(0, ...(unit.lessons as Json[]).map((l) => Number(/l(\d+)$/.exec(l.id)?.[1] ?? 0))) + 1;
    let at = 0;
    for (const size of lessonSizes(fresh.length)) {
      unit.lessons.push({ id: `${unit.id}l${next++}`, words: fresh.slice(at, at + size) });
      at += size;
    }
    // Each grammar topic gets a lesson: the last lesson without one, else a grammar-only lesson.
    for (const g of pu.grammar) {
      if ((unit.lessons as Json[]).some((l) => l.grammar === g)) continue;
      const free = [...(unit.lessons as Json[])].reverse().find((l) => !l.grammar && l.words?.length);
      if (free) free.grammar = g;
      else unit.lessons.push({ id: `${unit.id}l${next++}`, grammar: g });
    }
    // The reading and listening lesson closes the unit.
    unit.lessons = [...(unit.lessons as Json[]).filter((l) => !l.reading), ...(unit.lessons as Json[]).filter((l) => l.reading)];
    raw.units[file] = unit;
    report.units.push(file);
  }

  // Grammar stubs, drafted by hand afterwards.
  for (const g of plan.grammar) {
    const file = `${g.id}.json`;
    if (raw.grammar[file]) continue;
    raw.grammar[file] = { id: g.id, title: g.title, status: 'draft', explanation: '', examples: [], exercises: [], note: '' };
    report.newGrammar.push(g.id);
  }
  return report;
}
