/** Browser speechSynthesis wrapper. See docs/LEARNING.md "Pronunciation display and audio". */
import { pickVoice, type Accent } from './voice';

export const RATE_NORMAL = 0.9;
export const RATE_SLOW = 0.7;
/** How long to wait for `voiceschanged` before deciding that the device has no voices. */
export const VOICE_WAIT_MS = 3000;

export interface SynthLike {
  getVoices(): SpeechSynthesisVoice[];
  addEventListener(type: 'voiceschanged', fn: () => void): void;
  removeEventListener(type: 'voiceschanged', fn: () => void): void;
}

/** Voices load asynchronously: resolve once the list is non-empty, or with [] after the timeout. */
export function waitForVoices(synth: SynthLike, timeoutMs = VOICE_WAIT_MS): Promise<SpeechSynthesisVoice[]> {
  const now = synth.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      clearInterval(poll);
      synth.removeEventListener('voiceschanged', onChange);
      resolve(synth.getVoices());
    };
    const onChange = () => {
      if (synth.getVoices().length) done();
    };
    // Some Android builds never fire voiceschanged, so poll as well.
    const poll = setInterval(onChange, 250);
    const timer = setTimeout(done, timeoutMs);
    synth.addEventListener('voiceschanged', onChange);
  });
}

export class Speaker {
  private voice: SpeechSynthesisVoice | null = null;
  private ready: Promise<boolean> | null = null;

  constructor(
    private accent: Accent,
    private readonly synth: (SynthLike & Pick<SpeechSynthesis, 'speak' | 'cancel'>) | null = typeof speechSynthesis !== 'undefined'
      ? speechSynthesis
      : null,
  ) {}

  /** Resolves true when an English voice exists. */
  init(): Promise<boolean> {
    if (!this.ready) {
      this.ready = this.synth
        ? waitForVoices(this.synth).then((voices) => {
            this.voice = pickVoice(voices, this.accent);
            return this.voice !== null;
          })
        : Promise.resolve(false);
    }
    return this.ready;
  }

  /** Re-check, e.g. after the learner installed a voice. */
  recheck(): Promise<boolean> {
    this.ready = null;
    return this.init();
  }

  setAccent(accent: Accent): void {
    if (accent === this.accent) return;
    this.accent = accent;
    void this.recheck();
  }

  get hasVoice(): boolean {
    return this.voice !== null;
  }

  speak(text: string, slow = false): Promise<void> {
    const synth = this.synth;
    if (!synth || !this.voice) return Promise.resolve();
    return new Promise((resolve) => {
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = this.voice;
      u.lang = this.voice!.lang.replace('_', '-');
      u.rate = slow ? RATE_SLOW : RATE_NORMAL;
      u.onend = () => resolve();
      u.onerror = () => resolve();
      synth.speak(u);
      // Never hang the UI if the engine drops the utterance.
      setTimeout(resolve, 4000);
    });
  }
}
