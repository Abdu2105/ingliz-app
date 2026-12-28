/** Reading and writing data/ on disk for the content scripts. */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { visitUzFields, type ContentFileKind, type RawContent } from '../../src/content/schema';
import { normalizeUzApostrophes } from '../../src/content/uzText';

export const DATA_DIR = join(import.meta.dirname, '..', '..', 'data');

function readJson(path: string): unknown {
  // Strip a BOM if an editor added one.
  return JSON.parse(readFileSync(path, 'utf8').replace(/^﻿/, ''));
}

function jsonFiles(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
}

export function readRawContent(dataDir = DATA_DIR): RawContent {
  const units: Record<string, unknown> = {};
  for (const f of jsonFiles(join(dataDir, 'units'))) units[f] = readJson(join(dataDir, 'units', f));
  const grammar: Record<string, unknown> = {};
  for (const f of jsonFiles(join(dataDir, 'grammar'))) grammar[f] = readJson(join(dataDir, 'grammar', f));
  return {
    words: readJson(join(dataDir, 'words.json')),
    units,
    grammar,
    sounds: readJson(join(dataDir, 'sounds.json')),
    credits: readJson(join(dataDir, 'credits.json')),
    ...(existsSync(join(dataDir, 'placement.json')) ? { placement: readJson(join(dataDir, 'placement.json')) } : {}),
  };
}

export function writeJson(path: string, value: unknown): void {
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

/** Normalises Uzbek apostrophes in every content file. Returns the files it changed. */
export function normalizeDataDir(dataDir = DATA_DIR): string[] {
  const targets: { kind: ContentFileKind; path: string; rel: string }[] = [
    { kind: 'words', path: join(dataDir, 'words.json'), rel: 'words.json' },
    { kind: 'sounds', path: join(dataDir, 'sounds.json'), rel: 'sounds.json' },
    { kind: 'placement', path: join(dataDir, 'placement.json'), rel: 'placement.json' },
    ...jsonFiles(join(dataDir, 'units')).map((f) => ({ kind: 'unit' as const, path: join(dataDir, 'units', f), rel: `units/${f}` })),
    ...jsonFiles(join(dataDir, 'grammar')).map((f) => ({
      kind: 'grammar' as const,
      path: join(dataDir, 'grammar', f),
      rel: `grammar/${f}`,
    })),
  ];
  const changed: string[] = [];
  for (const t of targets) {
    if (!existsSync(t.path)) continue;
    const doc = readJson(t.path);
    let dirty = false;
    visitUzFields(t.kind, doc, (v) => {
      const n = normalizeUzApostrophes(v);
      if (n !== v) dirty = true;
      return n;
    });
    if (dirty) {
      writeJson(t.path, doc);
      changed.push(t.rel);
    }
  }
  return changed;
}

/** Writes back the files that hold the entries applyReview changed (`kind:id` keys). */
export function writeReviewResult(raw: RawContent, changed: string[], dataDir = DATA_DIR): void {
  const touched = (kind: string) => changed.some((c) => c.startsWith(`${kind}:`));
  if (touched('word')) writeJson(join(dataDir, 'words.json'), raw.words);
  if (touched('letter') || touched('sound')) writeJson(join(dataDir, 'sounds.json'), raw.sounds);
  for (const [file, unit] of Object.entries(raw.units)) {
    const { lessons } = unit as { lessons: { id: string; extra?: { id: string }[] }[] };
    if (lessons.some((l) => changed.includes(`text:${l.id}`) || l.extra?.some((e) => changed.includes(`sentence:${e.id}`)))) writeJson(join(dataDir, 'units', file), unit);
  }
  for (const [file, topic] of Object.entries(raw.grammar)) {
    if (changed.includes(`grammar:${(topic as { id: string }).id}`)) writeJson(join(dataDir, 'grammar', file), topic);
  }
}

/** "now 120 approved, 3 fix, 310 draft" over everything that carries a status in review. */
export function reviewStatusSummary(raw: RawContent): string {
  const sounds = raw.sounds as { letters?: { status: string }[]; sounds?: { status: string }[] };
  const all = [
    ...(raw.words as { status: string }[]),
    ...(Object.values(raw.grammar) as { status: string }[]),
    ...(sounds.letters ?? []),
    ...(sounds.sounds ?? []),
    ...(Object.values(raw.units) as { lessons: { reading?: { status: string }; extra?: { status: string }[] }[] }[]).flatMap((u) =>
      u.lessons.flatMap((l) => [...(l.reading ? [l.reading] : []), ...(l.extra ?? [])]),
    ),
  ];
  const count = (s: string) => all.filter((x) => x.status === s).length;
  return `now ${count('approved')} approved, ${count('fix')} fix, ${count('draft')} draft`;
}
