/** Fetches data/ files. Vite emits them as hashed assets, so the service worker precaches them. */
import type { RawContent } from '../content/schema';
import { loadCourse, type Course } from '../content/loader';

const unitUrls = import.meta.glob('/data/units/*.json', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const grammarUrls = import.meta.glob('/data/grammar/*.json', { query: '?url', import: 'default', eager: true }) as Record<
  string,
  string
>;
import wordsUrl from '/data/words.json?url';
import soundsUrl from '/data/sounds.json?url';
import placementUrl from '/data/placement.json?url';
import creditsUrl from '/data/credits.json?url';

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

async function fetchAll(urls: Record<string, string>): Promise<Record<string, unknown>> {
  const entries = await Promise.all(Object.entries(urls).map(async ([path, url]) => [fileName(path), await getJson(url)] as const));
  return Object.fromEntries(entries);
}

export async function fetchCourse(): Promise<Course> {
  const [words, sounds, credits, placement, units, grammar] = await Promise.all([
    getJson(wordsUrl),
    getJson(soundsUrl),
    getJson(creditsUrl),
    getJson(placementUrl),
    fetchAll(unitUrls),
    fetchAll(grammarUrls),
  ]);
  const raw: RawContent = { words, sounds, credits, placement, units, grammar };
  return loadCourse(raw);
}
