/** review:import — reads the owner's review.csv back into data/. See docs/CONTENT.md "review.csv". */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeCsvBytes, parseCsv } from './csv';
import { DATA_DIR, readRawContent, writeJson } from './fsContent';
import { applyReview, tableToReview } from './review';

const file = process.argv[2] ?? join(DATA_DIR, '..', 'review.csv');
const decoded = decodeCsvBytes(readFileSync(file));
if (!decoded.ok) {
  console.error(`review:import — ${file} is not UTF-8. In Excel use File → Save As → "CSV UTF-8 (Comma delimited)".`);
  process.exit(1);
}
const { rows, missing } = tableToReview(parseCsv(decoded.text));
if (missing.length) {
  console.error(`review:import — missing columns: ${missing.join(', ')}`);
  process.exit(1);
}

const raw = readRawContent();
const { changed, warnings } = applyReview(raw, rows);
if (changed.some((c) => c.startsWith('word:'))) writeJson(join(DATA_DIR, 'words.json'), raw.words);
if (changed.some((c) => c.startsWith('letter:') || c.startsWith('sound:'))) writeJson(join(DATA_DIR, 'sounds.json'), raw.sounds);
for (const [f, g] of Object.entries(raw.grammar)) {
  if (changed.includes(`grammar:${(g as { id: string }).id}`)) writeJson(join(DATA_DIR, 'grammar', f), g);
}

const statuses = (s: string) =>
  [...(raw.words as { status: string }[]), ...(Object.values(raw.grammar) as { status: string }[])].filter((x) => x.status === s).length;
console.log(`review:import — ${rows.length} rows, ${changed.length} entries changed; now ${statuses('approved')} approved, ${statuses('fix')} fix, ${statuses('draft')} draft`);
for (const w of warnings) console.warn(`  ! ${w}`);
