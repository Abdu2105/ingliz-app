/** Choosing a speechSynthesis voice. Pure, so it can be tested without a browser. */

export interface VoiceLike {
  lang: string;
  name: string;
  localService: boolean;
}

export type Accent = 'us' | 'gb';

const norm = (lang: string) => lang.replace('_', '-').toLowerCase();

/**
 * A voice whose lang matches the accent (en-US / en-GB), else any en-* voice.
 * On-device voices win over network ones because the app must work offline.
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], accent: Accent): V | null {
  const want = accent === 'gb' ? 'en-gb' : 'en-us';
  const english = voices.filter((v) => norm(v.lang).startsWith('en'));
  const rank = (v: V) => (norm(v.lang) === want ? 0 : 2) + (v.localService ? 0 : 1);
  return [...english].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}
