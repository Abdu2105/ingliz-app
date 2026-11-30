/**
 * content:fetch — downloads the raw sources into sources/ (git-ignored).
 * Already downloaded files are kept; pass --force to download again.
 * kaikki.org entries are fetched for every headword in the course plan and in words.json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import Bunzip from 'seek-bzip';
import { unzip } from './xlsx';
import { kaikkiFile, kaikkiUrl, sourcePath, SOURCES, SOURCES_DIR } from './sources';
import { planHeadwords } from './plan';
import { DATA_DIR } from './fsContent';

const force = process.argv.includes('--force');
const HEADERS = { 'user-agent': 'inglizcha-content-fetch (open-source learning app)' };

async function download(url: string): Promise<Buffer> {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw Object.assign(new Error(`${res.status} ${url}`), { status: res.status });
  return Buffer.from(await res.arrayBuffer());
}

async function once(file: string, make: () => Promise<Buffer | string>): Promise<void> {
  const path = sourcePath(file);
  if (existsSync(path) && !force) return void console.log(`  = ${file}`);
  mkdirSync(dirname(path), { recursive: true });
  const t = Date.now();
  writeFileSync(path, await make());
  console.log(`  ↓ ${file} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}

mkdirSync(SOURCES_DIR, { recursive: true });
console.log(`content:fetch → ${SOURCES_DIR}`);

await once(SOURCES.cefrj.file, async () => {
  const xlsx = unzip(await download(SOURCES.cefrj.url)).get(SOURCES.cefrj.entry);
  if (!xlsx) throw new Error(`CEFR-J zip has no "${SOURCES.cefrj.entry}"`);
  return xlsx;
});
await once(SOURCES.ngsl.file, () => download(SOURCES.ngsl.url));
await once(SOURCES.cmudict.file, () => download(SOURCES.cmudict.url));
for (const [file, url] of Object.entries(SOURCES.tatoeba.files)) {
  await once(file, async () => Bunzip.decode(await download(url)) as Buffer);
}

// Wiktionary entries for every planned or existing headword.
const words = JSON.parse(readFileSync(`${DATA_DIR}/words.json`, 'utf8').replace(/^﻿/, '')) as { en: string }[];
const heads = [...new Set([...planHeadwords(), ...words.map((w) => w.en)])];
let fetched = 0;
let missing = 0;
for (const h of heads) {
  const path = kaikkiFile(h);
  if (existsSync(path) && !force) continue;
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(path, await download(kaikkiUrl(h)));
    fetched++;
  } catch (e) {
    if ((e as { status?: number }).status !== 404) throw e;
    writeFileSync(path, ''); // remembered as "not in Wiktionary"
    missing++;
  }
  await new Promise((r) => setTimeout(r, 150)); // be polite to kaikki.org
}
console.log(`  kaikki: ${heads.length} headwords, ${fetched} downloaded, ${missing} not found`);
