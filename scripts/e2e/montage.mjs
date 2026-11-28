/** Combines screenshots into contact sheets: node scripts/e2e/montage.mjs <dir> [cols] [scale] */
import sharp from 'sharp';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2];
const cols = Number(process.argv[3] ?? 4);
const scale = Number(process.argv[4] ?? 0.5);
const files = readdirSync(dir).filter((f) => f.endsWith('.png') && !f.startsWith('sheet')).sort();
const W = Math.round(360 * scale), H = Math.round(800 * scale);
for (let s = 0; s * cols * 2 < files.length; s++) {
  const batch = files.slice(s * cols * 2, (s + 1) * cols * 2);
  const tiles = await Promise.all(batch.map(async (f, i) => ({
    input: await sharp(join(dir, f)).resize(W, H, { fit: 'cover', position: 'top' }).png().toBuffer(),
    left: (i % cols) * (W + 6), top: Math.floor(i / cols) * (H + 6),
  })));
  await sharp({ create: { width: cols * (W + 6), height: 2 * (H + 6), channels: 3, background: '#888' } })
    .composite(tiles).png().toFile(join(dir, `sheet-${String(s).padStart(2, '0')}.png`));
  console.log(`sheet-${s}: ${batch.join(' ')}`);
}
