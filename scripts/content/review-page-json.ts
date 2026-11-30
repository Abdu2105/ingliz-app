/**
 * review:page-json <out.json> — the rows still to review, grouped by unit, for the phone
 * review page (an artifact whose decisions are applied with review:import-decisions).
 */
import { writeFileSync } from 'node:fs';
import { readRawContent } from './fsContent';
import { exportReview } from './review';
const raw = readRawContent();
const rows = exportReview(raw);
const units = Object.values(raw.units as Record<string, any>).sort((a, b) => a.order - b.order);
const wordUnit = new Map<string, number>(); const grammarUnit = new Map<string, number>();
for (const u of units) { for (const l of u.lessons) for (const w of l.words ?? []) wordUnit.set(w, u.order); for (const g of u.grammar ?? []) grammarUnit.set(g, u.order); }
const sec = (r: any) => r.kind === 'letter' || r.kind === 'sound' ? 0 : r.kind === 'grammar' ? grammarUnit.get(r.id) : wordUnit.get(r.id.split('#')[0]);
const items = rows.map((r) => ({ k: `${r.kind}:${r.id.replace('#', '~')}`, kind: r.kind, id: r.id, sec: sec(r), en: r.en, uz: r.uz, uzRead: r.uzRead, ipa: r.ipa_us, exEn: r.example_en, exUz: r.example_uz, note: r.comment }));
const order = ['letter','sound','word','example','grammar'];
items.sort((a, b) => a.sec! - b.sec! || order.indexOf(a.kind) - order.indexOf(b.kind));
const ordered: typeof items = []; const ex = items.filter((i) => i.kind === 'example');
for (const i of items) { if (i.kind === 'example') continue; ordered.push(i); if (i.kind === 'word') ordered.push(...ex.filter((e) => e.id.split('#')[0] === i.id)); }
const sections = units.map((u) => ({ n: u.order, title: u.order === 0 ? 'Alifbo va tovushlar' : u.title }));
writeFileSync(process.argv[2]!, '{"sections":' + JSON.stringify(sections) + ',"items":[\n' + ordered.map((i) => JSON.stringify(i)).join(',\n') + '\n]}\n');
console.log(ordered.length, 'items');
