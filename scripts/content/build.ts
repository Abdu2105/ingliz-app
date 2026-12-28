/**
 * content:build — turns the approved course plan (scripts/content/plan.json) into data/:
 * draft words with IPA and Tatoeba example candidates, unit/lesson files and grammar stubs.
 * Approved entries are never changed. Run content:fetch first.
 */
import { existsSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { buildContent } from './buildCore';
import { DATA_DIR, readRawContent, writeJson } from './fsContent';
import { PLAN_PATH, readPlan } from './plan';
import { kaikkiIpa, loadCefrj, loadCmudict, loadNgsl, loadTatoeba } from './sourceData';

const plan = readPlan();
if (!plan) {
  console.error(`content:build — no plan at ${PLAN_PATH} (it is written at checkpoint A).`);
  process.exit(1);
}

const t = Date.now();
const sources = { cefrj: loadCefrj(), ngsl: loadNgsl(), cmudict: loadCmudict(), kaikki: kaikkiIpa, sentences: loadTatoeba() };
console.log(`content:build — sources loaded in ${((Date.now() - t) / 1000).toFixed(1)} s (${sources.sentences.length} Tatoeba sentences)`);

const raw = readRawContent();
const report = buildContent(plan, sources, raw);

writeJson(join(DATA_DIR, 'words.json'), raw.words);
const unitDir = join(DATA_DIR, 'units');
for (const f of readdirSync(unitDir)) if (f.endsWith('.json') && !(f in raw.units)) unlinkSync(join(unitDir, f));
// Only the plan's units are written; hand-made files such as unit 0 keep their formatting.
for (const f of report.units) writeJson(join(unitDir, f), raw.units[f]);
for (const [f, g] of Object.entries(raw.grammar)) if (!existsSync(join(DATA_DIR, 'grammar', f))) writeJson(join(DATA_DIR, 'grammar', f), g);

const list = (label: string, xs: string[]) => console.log(`  ${label}: ${xs.length}${xs.length ? ` — ${xs.slice(0, 40).join(', ')}${xs.length > 40 ? ', …' : ''}` : ''}`);
list('new words', report.newWords);
list('not at the unit level in CEFR-J', report.notA1);
list('several parts of speech — add :pos in the plan', report.ambiguous);
list('missing IPA', report.noIpa);
list('uzRead to write by hand', report.noUzRead);
list('no Tatoeba example', report.noExample);
list('unit files', report.units);
list('new grammar stubs', report.newGrammar);
