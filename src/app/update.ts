/**
 * Applying a new deploy. The service worker downloads an update in the background; it is applied
 * (one reload) only while the learner is not busy, so a lesson, review or onboarding is never cut off.
 * See docs/PRODUCT.md "Updates, offline and testing aids".
 */
export interface UpdateGate {
  /** A new version is downloaded and waiting. */
  updateReady(): void;
  /** True while a session or onboarding is on screen. */
  setBusy(busy: boolean): void;
}

let applyUpdate: () => void = () => {};

/** The app's gate: busy until onboarding is done; the shell marks full-screen sessions busy. */
export const appUpdates = createUpdateGate(() => applyUpdate(), true);

/** Set once the service worker is registered: reloads into the waiting version. */
export function setUpdateApplier(fn: () => void): void {
  applyUpdate = fn;
}

export function createUpdateGate(apply: () => void, startBusy = false): UpdateGate {
  let busy = startBusy;
  let waiting = false;
  let applied = false;
  const tryApply = () => {
    if (waiting && !busy && !applied) {
      applied = true;
      apply();
    }
  };
  return {
    updateReady() {
      waiting = true;
      tryApply();
    },
    setBusy(b) {
      busy = b;
      tryApply();
    },
  };
}
