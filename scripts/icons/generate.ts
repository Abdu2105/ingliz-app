/** Renders the PWA icons from the SVG sources. Run once after changing the icon: npm run icons */
import sharp from 'sharp';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const out = join(root, 'public', 'icons');
const jobs: [string, string, number][] = [
  ['public/favicon.svg', 'icon-192.png', 192],
  ['public/favicon.svg', 'icon-512.png', 512],
  ['public/favicon.svg', 'apple-touch-icon.png', 180],
  ['scripts/icons/maskable.svg', 'maskable-192.png', 192],
  ['scripts/icons/maskable.svg', 'maskable-512.png', 512],
];
for (const [src, name, size] of jobs) {
  await sharp(join(root, src), { density: 300 }).resize(size, size).png().toFile(join(out, name));
  console.log(`icons/${name}`);
}
