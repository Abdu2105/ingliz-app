/**
 * The app clock. A developer override shifts time forward to test reviews:
 * open the app with `?devclock=3` (days) and `?devclock=0` to clear it.
 * It is never shown in the UI except as a warning badge while active.
 */
const KEY = 'inglizcha.devClockDays';
const DAY = 86_400_000;

function readOffsetDays(): number {
  try {
    const url = new URL(location.href);
    const param = url.searchParams.get('devclock');
    if (param !== null) {
      const days = Number(param);
      if (Number.isFinite(days) && days !== 0) localStorage.setItem(KEY, String(days));
      else localStorage.removeItem(KEY);
      url.searchParams.delete('devclock');
      history.replaceState(history.state, '', url.toString());
    }
    const stored = Number(localStorage.getItem(KEY) ?? 0);
    return Number.isFinite(stored) ? stored : 0;
  } catch {
    return 0;
  }
}

let offsetDays = typeof location === 'undefined' ? 0 : readOffsetDays();

export function now(): number {
  return Date.now() + offsetDays * DAY;
}

export function clockOffsetDays(): number {
  return offsetDays;
}

export function setClockOffsetDays(days: number): void {
  offsetDays = days;
  if (days) localStorage.setItem(KEY, String(days));
  else localStorage.removeItem(KEY);
}
