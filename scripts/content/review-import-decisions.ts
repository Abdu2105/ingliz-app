/**
 * review:import-decisions <dir> — applies the phone review page's decisions to data/.
 * <dir> holds one JSON file per decision (as saved from the page's `decisions` collection),
 * named <kind>:<id>.json; the body may be the decision itself or wrapped as { data: … }.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { readRawContent, reviewStatusSummary, writeReviewResult } from './fsContent';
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
writeReviewResult(raw, changed);
console.log(`review:import-decisions — ${Object.keys(decisions).length} decisions, ${changed.length} entries changed; ${reviewStatusSummary(raw)}`);
for (const w of warnings) console.warn(`  ! ${w}`);
