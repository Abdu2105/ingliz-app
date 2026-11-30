/**
 * review:import-decisions <dir> — applies the phone review page's decisions to data/.
 * <dir> holds one JSON file per decision (as saved from the page's `decisions` collection),
 * named <kind>:<id>.json; the body may be the decision itself or wrapped as { data: … }.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { DATA_DIR, readRawContent, writeJson } from './fsContent';
import { applyReview, decisionsToRows, type Decision } from './review';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: npm run review:import-decisions -- <dir with decision JSON files>');
  process.exit(1);
}
const decisions: Record<string, Decision> = {};
for (const f of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const body = JSON.parse(readFileSync(join(dir, f), 'utf8')) as { data?: Decision } & Decision;
  decisions[basename(f, '.json')] = body.data ?? body;
}

const raw = readRawContent();
const { changed, warnings } = applyReview(raw, decisionsToRows(raw, decisions));
if (changed.some((c) => c.startsWith('word:'))) writeJson(join(DATA_DIR, 'words.json'), raw.words);
if (changed.some((c) => c.startsWith('letter:') || c.startsWith('sound:'))) writeJson(join(DATA_DIR, 'sounds.json'), raw.sounds);
for (const [f, g] of Object.entries(raw.grammar)) {
  if (changed.includes(`grammar:${(g as { id: string }).id}`)) writeJson(join(DATA_DIR, 'grammar', f), g);
}
const count = (s: string) =>
  [...(raw.words as { status: string }[]), ...(Object.values(raw.grammar) as { status: string }[])].filter((x) => x.status === s).length;
console.log(`review:import-decisions — ${Object.keys(decisions).length} decisions, ${changed.length} entries changed; words+grammar now ${count('approved')} approved, ${count('fix')} fix, ${count('draft')} draft`);
for (const w of warnings) console.warn(`  ! ${w}`);
