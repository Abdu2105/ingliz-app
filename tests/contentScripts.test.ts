import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { normalizeDataDir, readRawContent, writeJson } from '../scripts/content/fsContent';
import { validateContent } from '../src/content/validate';
import { validRaw, type Loose } from './fixtures/content';

function writeData(raw: Loose): string {
  const dir = mkdtempSync(join(tmpdir(), 'inglizcha-'));
  mkdirSync(join(dir, 'units'));
  mkdirSync(join(dir, 'grammar'));
  writeJson(join(dir, 'words.json'), raw.words);
  writeJson(join(dir, 'sounds.json'), raw.sounds);
  writeJson(join(dir, 'credits.json'), raw.credits);
  for (const [f, v] of Object.entries(raw.units)) writeJson(join(dir, 'units', f), v);
  for (const [f, v] of Object.entries(raw.grammar)) writeJson(join(dir, 'grammar', f), v);
  return dir;
}

describe('content scripts on disk', () => {
  it('content:normalize fixes apostrophes so content:validate passes', () => {
    const raw: Loose = validRaw();
    raw.words[3].uz = ["yo'q"];
    raw.grammar['to-be-1.json'].explanation = 'O’zbek tilida';
    const dir = writeData(raw);
    expect(validateContent(readRawContent(dir)).errors.length).toBeGreaterThan(0);

    expect(normalizeDataDir(dir).sort()).toEqual(['grammar/to-be-1.json', 'words.json']);
    expect(validateContent(readRawContent(dir)).errors).toEqual([]);
    expect(readFileSync(join(dir, 'words.json'), 'utf8')).toContain('yoʻq');
    // Second run changes nothing.
    expect(normalizeDataDir(dir)).toEqual([]);
  });

  it('reads files saved with a BOM', () => {
    const dir = writeData(validRaw());
    const p = join(dir, 'credits.json');
    const text = readFileSync(p, 'utf8');
    writeFileSync(p, '﻿' + text);
    expect(validateContent(readRawContent(dir)).errors).toEqual([]);
  });
});
