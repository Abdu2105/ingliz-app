/** Parses the files content:fetch downloaded into what content:build needs. */
import { existsSync, readFileSync } from 'node:fs';
import { hasCyrillic } from '../../src/content/uzText';
import { readXlsxSheet } from './xlsx';
import { kaikkiFile, sourcePath, SOURCES } from './sources';

export interface CefrjEntry {
  /** All spellings, US first as CEFR-J lists them (e.g. color/colour). */
  variants: string[];
  pos: string;
  cefr: string;
  topics: string[];
}

export interface Ipa {
  us?: string;
  gb?: string;
}

export interface SentencePair {
  enId: number;
  en: string;
  /** Set when Tatoeba has an Uzbek (Latin) translation. */
  uzId?: number;
  uz?: string;
}

function need(file: string): string {
  const p = sourcePath(file);
  if (!existsSync(p)) throw new Error(`${file} is missing — run npm run content:fetch first`);
  return p;
}

/** CEFR-J entries keyed by every lower-cased spelling. */
export function loadCefrj(): Map<string, CefrjEntry[]> {
  const rows = readXlsxSheet(readFileSync(need(SOURCES.cefrj.file)), 'ALL').slice(1);
  const map = new Map<string, CefrjEntry[]>();
  for (const r of rows) {
    if (!r[0]) continue;
    const variants = r[0].split('/').map((s) => s.trim()).filter((s) => s && !/\.$/.test(s));
    const entry: CefrjEntry = { variants: variants.length ? variants : [r[0]], pos: r[1] ?? '', cefr: r[2] ?? '', topics: [r[3], r[4], r[5]].filter((t): t is string => !!t) };
    for (const v of new Set(entry.variants.map((x) => x.toLowerCase()))) map.set(v, [...(map.get(v) ?? []), entry]);
  }
  return map;
}

/** NGSL 1.2 lemmas with their frequency rank. */
export function loadNgsl(): Map<string, number> {
  const lines = readFileSync(need(SOURCES.ngsl.file), 'utf8').split(/\r?\n/).slice(1);
  const map = new Map<string, number>();
  for (const l of lines) {
    const [lemma, rank] = l.split(',');
    if (lemma && rank) map.set(lemma.trim().toLowerCase(), Number(rank));
  }
  return map;
}

// ARPAbet → IPA (US). Vowels carry stress digits.
const ARPA: Record<string, string> = {
  AA: 'ɑː', AE: 'æ', AH: 'ʌ', AO: 'ɔː', AW: 'aʊ', AY: 'aɪ', EH: 'ɛ', ER: 'ɝ', EY: 'eɪ', IH: 'ɪ', IY: 'iː', OW: 'oʊ', OY: 'ɔɪ', UH: 'ʊ', UW: 'uː',
  B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'dʒ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'ɹ', S: 's', SH: 'ʃ',
  T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ',
};

/** Consonant clusters that can start an English syllable (longest first wins). */
const ONSETS = new Set(
  'pl pɹ bl bɹ tɹ dɹ kl kɹ ɡl ɡɹ fl fɹ θɹ ʃɹ sp st sk sm sn sl sw tw kw dw pj bj kj fj mj hj spl spɹ stɹ skɹ skw'.split(' '),
);

export function arpabetToIpa(phones: string[]): string {
  const parsed = phones
    .map((p) => /^([A-Z]+)(\d)?$/.exec(p))
    .filter((m): m is RegExpExecArray => m !== null)
    .map(([, base, stress]) => {
      let ipa = ARPA[base!] ?? '';
      if (stress === '0' && base === 'AH') ipa = 'ə';
      if (stress === '0' && base === 'ER') ipa = 'ɚ';
      if (stress === '0' && base === 'IY') ipa = 'i';
      return { ipa, vowel: stress !== undefined, primary: stress === '1' };
    });
  const vowels = parsed.filter((p) => p.vowel).length;
  const out = parsed.map((p) => p.ipa);
  // Insert stress marks right to left so earlier indices stay valid.
  for (let i = parsed.length - 1; i >= 0; i--) {
    if (!parsed[i]!.primary || vowels < 2) continue;
    let start = i;
    while (start > 0 && !parsed[start - 1]!.vowel) start--;
    // Word-initial consonants all belong to the first syllable; otherwise keep the longest legal onset.
    if (start > 0) {
      let onset = i;
      for (let k = i - 1; k >= start; k--) if (ONSETS.has(out.slice(k, i).join('')) || k === i - 1) onset = k;
      start = onset;
    }
    out.splice(start, 0, 'ˈ');
  }
  return out.join('');
}

export function loadCmudict(): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of readFileSync(need(SOURCES.cmudict.file), 'utf8').split('\n')) {
    const [word, ...phones] = line.replace(/#.*/, '').trim().split(/\s+/);
    if (!word || /\(\d+\)$/.test(word) || !phones.length) continue; // first pronunciation only
    map.set(word.toLowerCase(), arpabetToIpa(phones));
  }
  return map;
}

const cleanIpa = (s: string) => s.replace(/^[/[]|[/\]]$/g, '').replace(/\./g, '').trim();

/** US and GB IPA from a cached kaikki.org entry (first phonemic transcription per accent). */
export function kaikkiIpa(headword: string): Ipa {
  const path = kaikkiFile(headword);
  if (!existsSync(path)) return {};
  const out: Ipa = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const entry = JSON.parse(line) as { lang_code?: string; sounds?: { ipa?: string; tags?: string[] }[] };
    if (entry.lang_code && entry.lang_code !== 'en') continue;
    for (const s of entry.sounds ?? []) {
      if (!s.ipa || !s.ipa.startsWith('/') || /^\/-|-\/$/.test(s.ipa)) continue;
      const tags = s.tags ?? [];
      if (!out.us && (tags.includes('General-American') || tags.includes('US'))) out.us = cleanIpa(s.ipa);
      if (!out.gb && (tags.includes('Received-Pronunciation') || tags.includes('UK'))) out.gb = cleanIpa(s.ipa);
    }
    if (out.us && out.gb) break;
  }
  return out;
}

function tsv(file: string): string[][] {
  return readFileSync(need(file), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.replace(/\r$/, '').split('\t'));
}

/**
 * English Tatoeba sentences of a learnable length, with the Uzbek (Latin) translation where
 * one exists. Cyrillic Uzbek sentences are skipped.
 */
export function loadTatoeba(maxTokens = 10): SentencePair[] {
  const uz = new Map<number, string>();
  for (const [id, , text] of tsv('tatoeba-uzb.tsv')) if (text && !hasCyrillic(text)) uz.set(Number(id), text);
  const uzFor = new Map<number, number>();
  for (const [uzId, enId] of tsv('tatoeba-uzb-eng-links.tsv')) if (uz.has(Number(uzId))) uzFor.set(Number(enId), Number(uzId));
  const out: SentencePair[] = [];
  for (const [id, , text] of tsv('tatoeba-eng.tsv')) {
    if (!text || text.split(' ').length > maxTokens || /\d/.test(text)) continue;
    const enId = Number(id);
    const uzId = uzFor.get(enId);
    out.push(uzId ? { enId, en: text, uzId, uz: uz.get(uzId)! } : { enId, en: text });
  }
  return out;
}
