/** Days, active time, daily goal and streak. See docs/LEARNING.md "Session" and docs/PRODUCT.md "Gamification". */

/** The learning day starts at 04:00 local time. */
export const DAY_START_HOUR = 4;
/** Active time pauses after this long without input. */
export const IDLE_MS = 60_000;

const pad = (n: number) => String(n).padStart(2, '0');

/** "YYYY-MM-DD" of the learning day containing `now` (local time, shifted by the 04:00 start). */
export function dayKey(now: number): string {
  const d = new Date(now);
  d.setHours(d.getHours() - DAY_START_HOUR);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function formatUtcDay(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(day: string, n: number): string {
  const d = parseDay(day);
  d.setUTCDate(d.getUTCDate() + n);
  return formatUtcDay(d);
}

/** Whole days from `a` to `b` (b − a). */
export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
}

/** ISO-8601 week, e.g. "2026-W11". */
export function isoWeekKey(day: string): string {
  const d = parseDay(day);
  const weekday = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - weekday + 3); // Thursday of this week
  const year = d.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(year, 0, 4));
  firstThursday.setUTCDate(firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${year}-W${pad(week)}`;
}

export function goalReached(activeMs: number, goalMinutes: number): boolean {
  return activeMs >= goalMinutes * 60_000;
}

/**
 * Measures active time in lessons, reviews, unit tests and practice. Time counts only while the page is visible
 * and at most IDLE_MS after the latest input.
 */
export class ActiveTimer {
  private running = false;
  private hidden = false;
  private lastInput = 0;
  private lastMark = 0;
  private pending = 0;

  constructor(private readonly idleMs = IDLE_MS) {}

  private countable(now: number): number {
    if (!this.running || this.hidden) return 0;
    return Math.max(0, Math.min(now, this.lastInput + this.idleMs) - this.lastMark);
  }

  private mark(now: number): void {
    this.pending += this.countable(now);
    this.lastMark = now;
  }

  start(now: number): void {
    this.mark(now);
    this.running = true;
    this.lastInput = now;
    this.lastMark = now;
  }

  input(now: number): void {
    this.mark(now);
    this.lastInput = now;
  }

  setHidden(hidden: boolean, now: number): void {
    this.mark(now);
    this.hidden = hidden;
    if (!hidden) this.lastInput = now;
  }

  stop(now: number): void {
    this.mark(now);
    this.running = false;
  }

  /** Active milliseconds since the previous take(). */
  take(now: number): number {
    this.mark(now);
    const v = this.pending;
    this.pending = 0;
    return v;
  }
}

export interface StreakResult {
  current: number;
  /** Missed days covered by a muzlatish, newest first. */
  frozen: string[];
}

/**
 * Current streak. A day counts when its goal was met. Today counts once met, and an unmet today
 * does not break the streak. One muzlatish per ISO week covers a single missed day (the day
 * before it must be a counted day); freezes do not accumulate.
 */
export function computeStreak(goalMet: ReadonlyMap<string, boolean>, today: string): StreakResult {
  const isMet = (d: string) => goalMet.get(d) === true;
  const usedWeeks = new Set<string>();
  const frozen: string[] = [];
  let current = 0;
  let day = isMet(today) ? today : addDays(today, -1);
  // Never walk further back than the oldest recorded day.
  const oldest = [...goalMet.keys()].sort()[0];
  if (oldest === undefined) return { current: 0, frozen };
  while (day >= oldest) {
    if (isMet(day)) {
      current++;
    } else {
      const week = isoWeekKey(day);
      const before = addDays(day, -1);
      if (usedWeeks.has(week) || !isMet(before)) break;
      usedWeeks.add(week);
      frozen.push(day);
    }
    day = addDays(day, -1);
  }
  return { current, frozen };
}
