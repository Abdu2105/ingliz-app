/** review:export — writes review.csv with every draft/fix item. See docs/CONTENT.md "review.csv". */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { toCsv } from './csv';
import { DATA_DIR, readRawContent } from './fsContent';
import { exportReview, reviewToTable } from './review';

const out = process.argv[2] ?? join(DATA_DIR, '..', 'review.csv');
const rows = exportReview(readRawContent());
writeFileSync(out, toCsv(reviewToTable(rows)), 'utf8');
const count = (k: string) => rows.filter((r) => r.kind === k).length;
console.log(`review:export — ${out}: ${count('word')} words, ${count('example')} extra examples, ${count('grammar')} grammar topics, ${count('letter')} letters, ${count('sound')} sounds (${rows.length} rows)`);
