import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canRecord, MAX_RECORDING_MS, Recorder, type RecorderDeps } from '../src/audio/recorder';

function setup(getStream?: () => Promise<MediaStream>) {
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const made: FakeMediaRecorder[] = [];
  class FakeMediaRecorder {
    state = 'inactive';
    mimeType = 'audio/webm';
    ondataavailable: ((e: { data: Blob }) => void) | null = null;
    onstop: (() => void) | null = null;
    constructor() {
      made.push(this);
    }
    start() {
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['x']) });
      this.onstop?.();
    }
  }
  let n = 0;
  const revoked: string[] = [];
  const deps: RecorderDeps = {
    getStream: getStream ?? (() => Promise.resolve(stream)),
    create: () => new FakeMediaRecorder() as unknown as MediaRecorder,
    createUrl: () => `blob:${++n}`,
    revokeUrl: (u) => void revoked.push(u),
  };
  return { deps, track, stream, made, revoked };
}

describe('Recorder', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('gives the recording and releases the microphone', async () => {
    const { deps, track } = setup();
    const onDone = vi.fn();
    const r = new Recorder(onDone, deps);
    expect(await r.start()).toBe('recording');
    expect(track.stop).not.toHaveBeenCalled();
    r.stop();
    expect(onDone).toHaveBeenCalledExactlyOnceWith('blob:1');
    expect(track.stop).toHaveBeenCalled();
  });

  it('stops by itself after the time limit', async () => {
    const { deps } = setup();
    const onDone = vi.fn();
    await new Recorder(onDone, deps).start();
    vi.advanceTimersByTime(MAX_RECORDING_MS);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('tells a refused microphone from a missing one', async () => {
    const fail = (name: string) => setup(() => Promise.reject(Object.assign(new Error(name), { name }))).deps;
    expect(await new Recorder(vi.fn(), fail('NotAllowedError')).start()).toBe('denied');
    expect(await new Recorder(vi.fn(), fail('NotFoundError')).start()).toBe('failed');
  });

  it('forgets the previous recording when a new one starts, and everything on dispose', async () => {
    const { deps, revoked, track } = setup();
    const onDone = vi.fn();
    const r = new Recorder(onDone, deps);
    await r.start();
    r.stop();
    await r.start();
    expect(revoked).toEqual(['blob:1']);
    r.dispose();
    expect(onDone).toHaveBeenCalledOnce();
    expect(track.stop).toHaveBeenCalledTimes(2);
    expect(await r.start()).toBe('failed');
    expect(track.stop).toHaveBeenCalledTimes(2);
  });

  it('releases a microphone that was granted after the learner left', async () => {
    let grant!: (s: MediaStream) => void;
    const { deps, stream, track, made } = setup(() => new Promise((res) => (grant = res)));
    const r = new Recorder(vi.fn(), deps);
    const started = r.start();
    r.dispose();
    grant(stream);
    expect(await started).toBe('failed');
    expect(track.stop).toHaveBeenCalled();
    expect(made).toHaveLength(0);
  });
});

describe('canRecord', () => {
  it('needs both a microphone API and MediaRecorder', () => {
    expect(canRecord({})).toBe(false);
    expect(canRecord({ MediaRecorder: class {}, navigator: { mediaDevices: { getUserMedia() {} } } })).toBe(true);
    expect(canRecord({ navigator: { mediaDevices: { getUserMedia() {} } } })).toBe(false);
  });
});
