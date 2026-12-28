import { describe, expect, it, vi } from 'vitest';
import { RATE_NORMAL, RATE_SLOW, speakLimitMs, waitForVoices, type SynthLike } from '../src/tts/speech';

function fakeSynth(initial: SpeechSynthesisVoice[] = []) {
  let voices = initial;
  const listeners = new Set<() => void>();
  const synth: SynthLike = {
    getVoices: () => voices,
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn),
  };
  return {
    synth,
    load(v: SpeechSynthesisVoice[]) {
      voices = v;
      for (const fn of listeners) fn();
    },
    listeners,
  };
}
const voice = (lang: string) => ({ lang, name: lang, localService: true }) as SpeechSynthesisVoice;

describe('speech', () => {
  it('uses rate 0.9 normally and 0.7 for slow replay', () => {
    expect(RATE_NORMAL).toBe(0.9);
    expect(RATE_SLOW).toBe(0.7);
  });

  it('returns voices at once when they are already loaded', async () => {
    const f = fakeSynth([voice('en-US')]);
    expect(await waitForVoices(f.synth)).toHaveLength(1);
  });

  it('waits for voiceschanged before deciding', async () => {
    vi.useFakeTimers();
    const f = fakeSynth();
    const p = waitForVoices(f.synth, 3000);
    vi.advanceTimersByTime(1000);
    f.load([voice('en-GB')]);
    expect((await p).map((v) => v.lang)).toEqual(['en-GB']);
    expect(f.listeners.size).toBe(0);
    vi.useRealTimers();
  });

  it('decides there are no voices only after the timeout', async () => {
    vi.useFakeTimers();
    const f = fakeSynth();
    let settled = false;
    const p = waitForVoices(f.synth, 3000).then((v) => {
      settled = true;
      return v;
    });
    await vi.advanceTimersByTimeAsync(2900);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await p).toEqual([]);
    vi.useRealTimers();
  });
});

describe('speakLimitMs', () => {
  it('leaves a long sentence time to finish, so nothing plays over it', () => {
    expect(speakLimitMs('Hello!')).toBe(4000);
    expect(speakLimitMs('My brother likes winter because he loves snow.')).toBeGreaterThan(6000);
  });
});
