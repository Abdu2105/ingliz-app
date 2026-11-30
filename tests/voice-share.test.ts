import { describe, expect, it } from 'vitest';
import { pickVoice, type VoiceLike } from '../src/tts/voice';
import { buildShareText } from '../src/engine/share';

const v = (lang: string, name = lang, localService = true): VoiceLike => ({ lang, name, localService });

describe('voice selection', () => {
  it('picks a voice whose lang matches the accent', () => {
    const voices = [v('ru-RU'), v('en-GB'), v('en-US')];
    expect(pickVoice(voices, 'us')?.lang).toBe('en-US');
    expect(pickVoice(voices, 'gb')?.lang).toBe('en-GB');
  });

  it('accepts Android-style underscores and any case', () => {
    expect(pickVoice([v('ru_RU'), v('en_US')], 'us')?.lang).toBe('en_US');
    expect(pickVoice([v('EN-us')], 'us')?.lang).toBe('EN-us');
  });

  it('falls back to any en-* voice', () => {
    expect(pickVoice([v('uz-UZ'), v('en-IN')], 'us')?.lang).toBe('en-IN');
  });

  it('prefers on-device voices, which work offline', () => {
    const voices = [v('en-US', 'online', false), v('en-US', 'local', true)];
    expect(pickVoice(voices, 'us')?.name).toBe('local');
  });

  it('returns null with no English voice', () => {
    expect(pickVoice([v('ru-RU'), v('uz-UZ')], 'us')).toBeNull();
    expect(pickVoice([], 'us')).toBeNull();
  });
});

describe('share text', () => {
  const base = { name: 'Ali', streak: 0, todayMinutes: 0, lessons: 0, letters: 0, sounds: 0, words: 0, qiyin: [] as string[] };
  const lines = (...l: string[]) => l.join('\n');

  it('follows the format in docs/PRODUCT.md', () => {
    expect(
      buildShareText({ ...base, streak: 5, todayMinutes: 12, lessons: 9, letters: 8, sounds: 3, words: 48, qiyin: ['through', 'thought', 'world', 'girl'] }),
    ).toBe(
      lines(
        '📚 Ali — ingliz tili',
        '🔥 5 kun ketma-ket · bugun 12 daq',
        '✅ 9 ta dars · 8 harf, 3 tovush, 48 soʻz oʻrganildi',
        '⚠️ Qiyin soʻzlar: through, thought, world',
      ),
    );
  });

  it('after the first letters lesson shows no zeros', () => {
    expect(buildShareText({ ...base, name: 'Abdurahim', todayMinutes: 2, lessons: 1, letters: 4 })).toBe(
      lines('📚 Abdurahim — ingliz tili', '⏱ Bugun 2 daq', '✅ 1 ta dars · 4 harf oʻrganildi'),
    );
  });

  it('leaves out zero parts and empty lines, and copes with no name', () => {
    expect(buildShareText({ ...base, name: '', lessons: 1, letters: 4 })).toBe(lines('📚 Ingliz tili', '✅ 1 ta dars · 4 harf oʻrganildi'));
    expect(buildShareText({ ...base, streak: 3, words: 5 })).toBe(lines('📚 Ali — ingliz tili', '🔥 3 kun ketma-ket', '✅ 5 soʻz oʻrganildi'));
    expect(buildShareText({ ...base, name: '' })).toBe('📚 Ingliz tili');
  });
});
