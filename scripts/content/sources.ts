/**
 * Raw sources for the content pipeline: where content:fetch downloads them from and where
 * they are kept. sources/ is git-ignored; the raw lists are never committed. See docs/CONTENT.md.
 */
import { join } from 'node:path';

export const SOURCES_DIR = join(import.meta.dirname, '..', '..', 'sources');

export const SOURCES = {
  cefrj: {
    url: 'https://www.cefr-j.org/data/CEFRJ_wordlist_ver1.6.zip',
    /** Entry inside the zip. */
    entry: 'CEFR-J Wordlist Ver1.6.xlsx',
    file: 'cefrj-1.6.xlsx',
  },
  ngsl: { url: 'https://www.newgeneralservicelist.com/s/NGSL_12_stats.csv', file: 'ngsl-1.2-stats.csv' },
  cmudict: { url: 'https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict', file: 'cmudict.dict' },
  tatoeba: {
    /** Weekly exports; bz2-compressed TSV. */
    files: {
      'tatoeba-uzb.tsv': 'https://downloads.tatoeba.org/exports/per_language/uzb/uzb_sentences.tsv.bz2',
      'tatoeba-eng.tsv': 'https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences.tsv.bz2',
      'tatoeba-uzb-eng-links.tsv': 'https://downloads.tatoeba.org/exports/per_language/uzb/uzb-eng_links.tsv.bz2',
    },
  },
  /** Wiktionary via kaikki.org, one JSONL file per headword (IPA for US and GB). */
  kaikki: { dir: 'kaikki' },
} as const;

export const sourcePath = (file: string) => join(SOURCES_DIR, file);

/** kaikki.org path of a headword, e.g. "hello" → h/he/hello.jsonl, "I" → I/I/I.jsonl. */
export function kaikkiUrl(headword: string): string {
  const seg = (s: string) => encodeURIComponent(s);
  return `https://kaikki.org/dictionary/English/meaning/${seg(headword.slice(0, 1))}/${seg(headword.slice(0, 2))}/${seg(headword)}.jsonl`;
}

/** File name for a cached kaikki entry; case kept apart on case-insensitive disks ("I" vs "i"). */
export function kaikkiFile(headword: string): string {
  const safe = headword.replace(/[^A-Za-z0-9' -]/g, '_').replace(/[A-Z]/g, (c) => `^${c}`);
  return join(SOURCES_DIR, SOURCES.kaikki.dir, `${safe}.jsonl`);
}
