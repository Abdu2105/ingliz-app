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

/** The parts of a ServiceWorkerRegistration a manual check needs. */
export interface UpdateRegistration {
  readonly installing: unknown;
  readonly waiting: unknown;
  update(): Promise<unknown>;
}

export type UpdateCheck = 'updating' | 'latest' | 'offline';

let registration: UpdateRegistration | undefined;

/** Set when the service worker is registered. */
export function setUpdateRegistration(r: UpdateRegistration | undefined): void {
  registration = r;
}

/**
 * Asks the server for a newer version. A version already waiting is applied through the gate; a
 * newly found one installs in the background and reaches the gate through `updateReady`.
 */
export async function checkForUpdate(reg: UpdateRegistration | undefined, online: boolean, gate: UpdateGate): Promise<UpdateCheck> {
  if (!online) return 'offline';
  if (!reg) return 'latest';
  if (reg.waiting) {
    gate.updateReady();
    return 'updating';
  }
  try {
    await reg.update();
  } catch {
    return 'offline';
  }
  return reg.installing || reg.waiting ? 'updating' : 'latest';
}

/** The Profil button's check, with the app's registration and gate. */
export function checkAppUpdate(): Promise<UpdateCheck> {
  return checkForUpdate(registration, navigator.onLine, appUpdates);
}
