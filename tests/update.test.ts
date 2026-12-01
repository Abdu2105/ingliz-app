import { describe, expect, it, vi } from 'vitest';
import { checkForUpdate, createUpdateGate, type UpdateRegistration } from '../src/app/update';

describe('update gate (a new deploy never interrupts a lesson)', () => {
  it('applies a waiting update at once when the learner is not busy', () => {
    const apply = vi.fn();
    const gate = createUpdateGate(apply);
    gate.updateReady();
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('holds the update during a lesson and applies it when the lesson ends', () => {
    const apply = vi.fn();
    const gate = createUpdateGate(apply);
    gate.setBusy(true);
    gate.updateReady();
    expect(apply).not.toHaveBeenCalled();
    gate.setBusy(false);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('does nothing when no update is waiting, and applies at most once', () => {
    const apply = vi.fn();
    const gate = createUpdateGate(apply);
    gate.setBusy(true);
    gate.setBusy(false);
    expect(apply).not.toHaveBeenCalled();
    gate.updateReady();
    gate.updateReady();
    gate.setBusy(true);
    gate.setBusy(false);
    expect(apply).toHaveBeenCalledTimes(1);
  });

  it('starts busy when asked (onboarding counts as busy)', () => {
    const apply = vi.fn();
    const gate = createUpdateGate(apply, true);
    gate.updateReady();
    expect(apply).not.toHaveBeenCalled();
    gate.setBusy(false);
    expect(apply).toHaveBeenCalledTimes(1);
  });
});

describe('checking for an update by hand (Profil button)', () => {
  const gateSpy = () => ({ updateReady: vi.fn(), setBusy: vi.fn() });
  const reg = (over: Partial<UpdateRegistration> = {}): UpdateRegistration => ({
    installing: null,
    waiting: null,
    update: vi.fn(async () => undefined),
    ...over,
  });

  it('says offline without asking the network', async () => {
    const r = reg();
    expect(await checkForUpdate(r, false, gateSpy())).toBe('offline');
    expect(r.update).not.toHaveBeenCalled();
  });

  it('applies a version that is already waiting', async () => {
    const gate = gateSpy();
    expect(await checkForUpdate(reg({ waiting: {} }), true, gate)).toBe('updating');
    expect(gate.updateReady).toHaveBeenCalledTimes(1);
  });

  it('reports a newly found version as updating (the service worker hands it to the gate once installed)', async () => {
    const r = reg();
    r.update = vi.fn(async () => {
      (r as { installing: unknown }).installing = {};
    });
    expect(await checkForUpdate(r, true, gateSpy())).toBe('updating');
  });

  it('says latest when nothing new is found, or when there is no service worker', async () => {
    expect(await checkForUpdate(reg(), true, gateSpy())).toBe('latest');
    expect(await checkForUpdate(undefined, true, gateSpy())).toBe('latest');
  });

  it('says offline when the check fails', async () => {
    const r = reg({ update: vi.fn(async () => Promise.reject(new Error('net'))) });
    expect(await checkForUpdate(r, true, gateSpy())).toBe('offline');
  });
});
