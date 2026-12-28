/**
 * Records the learner's voice so they can compare it with the model. The sound stays in memory on
 * the device: it is never stored or sent, and it is dropped with the next recording or on leaving.
 */

/** A sentence never takes this long; the microphone is not left open. */
export const MAX_RECORDING_MS = 10_000;

export type StartResult = 'recording' | 'denied' | 'failed';

export interface RecorderDeps {
  getStream(): Promise<MediaStream>;
  create(stream: MediaStream): MediaRecorder;
  createUrl(blob: Blob): string;
  revokeUrl(url: string): void;
}

const browserDeps: RecorderDeps = {
  getStream: () => navigator.mediaDevices.getUserMedia({ audio: true }),
  create: (stream) => new MediaRecorder(stream),
  createUrl: (blob) => URL.createObjectURL(blob),
  revokeUrl: (url) => URL.revokeObjectURL(url),
};

/** Whether this browser can record at all; permission is asked only when a recording starts. */
export function canRecord(env: object = globalThis): boolean {
  const e = env as { MediaRecorder?: unknown; navigator?: { mediaDevices?: { getUserMedia?: unknown } } };
  return typeof e.MediaRecorder === 'function' && typeof e.navigator?.mediaDevices?.getUserMedia === 'function';
}

export class Recorder {
  private stream: MediaStream | null = null;
  private media: MediaRecorder | null = null;
  private url: string | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;

  /** `onDone` gets a URL that plays the recording until the next start or dispose. */
  constructor(
    private readonly onDone: (url: string) => void,
    private readonly deps: RecorderDeps = browserDeps,
  ) {}

  async start(): Promise<StartResult> {
    if (this.disposed) return 'failed';
    this.forget();
    try {
      const stream = await this.deps.getStream();
      this.stream = stream;
      // The learner left while the browser was asking for permission.
      if (this.disposed) {
        this.release();
        return 'failed';
      }
      const media = this.deps.create(stream);
      const chunks: Blob[] = [];
      media.ondataavailable = (e) => void chunks.push(e.data);
      media.onstop = () => {
        this.release();
        if (this.disposed) return;
        this.url = this.deps.createUrl(new Blob(chunks, { type: media.mimeType }));
        this.onDone(this.url);
      };
      this.media = media;
      media.start();
      this.timer = setTimeout(() => this.stop(), MAX_RECORDING_MS);
      return 'recording';
    } catch (e) {
      this.release();
      return (e as { name?: string }).name === 'NotAllowedError' ? 'denied' : 'failed';
    }
  }

  stop(): void {
    clearTimeout(this.timer);
    if (this.media?.state === 'recording') this.media.stop();
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    this.release();
    this.forget();
  }

  /** Lets go of the microphone, so the browser's recording mark disappears. */
  private release(): void {
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.stream = null;
  }

  private forget(): void {
    if (this.url) this.deps.revokeUrl(this.url);
    this.url = null;
  }
}
