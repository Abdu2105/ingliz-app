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
  it('follows the format in docs/PRODUCT.md', () => {
    expect(buildShareText({ name: 'Ali', streak: 5, todayMinutes: 12, words: 48, qiyin: ['through', 'thought', 'world', 'girl'] })).toBe(
      '📚 Ali — ingliz tili\n🔥 5 kun ketma-ket · bugun 12 daq\n✅ 48 soʻz oʻrganildi\n⚠️ Qiyin soʻzlar: through, thought, world',
    );
  });

  it('leaves out the qiyin line when there are none, and copes with no name', () => {
    expect(buildShareText({ name: '', streak: 0, todayMinutes: 0, words: 3, qiyin: [] })).toBe(
      '📚 Ingliz tili\n🔥 0 kun ketma-ket · bugun 0 daq\n✅ 3 soʻz oʻrganildi',
    );
  });
});
