import { describe, expect, it, vi } from 'vitest';
import { createUpdateGate } from '../src/app/update';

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
