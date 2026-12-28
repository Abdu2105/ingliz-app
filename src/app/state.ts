/** The running app: content, the learner's data, and every write to storage. */
import type { Course } from '../content/loader';
import type { Explainer } from '../ai/explainer';
import { StaticExplainer } from '../ai/static';
import { now as clockNow } from '../clock';
import { computeStreak, dayKey, type StreakResult } from '../engine/daily';
import type { ItemKey } from '../engine/items';
import { isKind, parseItemKey } from '../engine/items';
import type { PathOptions } from '../engine/path';
import { placementSpreadDays, placementUnits, type PlacementResult } from '../engine/placement';
import type { LessonRecord, Progress, UnitRecord } from '../engine/progress';
import {
  addActiveTime,
  addAnswerToDay,
  addXpToDay,
  commitLesson,
  emptyDay,
  nextLessonRecord,
  nextUnitRecord,
  shouldAutoDisableUzRead,
  type SessionLog,
} from '../engine/results';
import { canSkipUnit, lessonToSkip, planSkip, SKIP_COST, skipBudgetLeft, skipCounts, skippedUnitRecord } from '../engine/skip';
import { isQiyin, type CardRecord } from '../engine/srs';
import { lessonXp } from '../engine/xp';
import { shouldRequestPersist } from '../storage/backup';
import type { Repo } from '../storage/repo';
import type { AppData, DayRecord, Meta, Settings } from '../storage/schema';
import { Speaker } from '../tts/speech';
import type { Outcome } from '../engine/answer';
import { UNIT_TEST_PASS } from '../engine/lesson';

export interface LessonOutcome {
  xp: number;
  accuracy: number;
  toWatch: ItemKey[];
  goalJustMet: boolean;
}

export interface TestOutcome extends LessonOutcome {
  score: number;
  passed: boolean;
  uzReadTurnedOff: boolean;
}

export class App {
  settings!: Settings;
  meta!: Meta;
  cards = new Map<ItemKey, CardRecord>();
  lessons = new Map<string, LessonRecord>();
  units = new Map<string, UnitRecord>();
  days = new Map<string, DayRecord>();
  readonly speaker: Speaker;
  readonly explainer: Explainer;
  private listeners = new Set<() => void>();

  constructor(
    readonly course: Course,
    private readonly repo: Repo,
    data: AppData,
  ) {
    this.apply(data);
    this.speaker = new Speaker(this.settings.accent);
    this.explainer = new StaticExplainer(course);
  }

  private apply(data: AppData): void {
    this.settings = data.settings;
    // Data from before skips started the reminder clock may lack this: count from the earliest lesson.
    const firstLessonAt = data.meta.firstLessonAt ?? (data.lessons.length ? Math.min(...data.lessons.map((l) => l.doneAt)) : undefined);
    this.meta = firstLessonAt === undefined ? data.meta : { ...data.meta, firstLessonAt };
    this.cards = new Map(data.cards.map((c) => [c.key, c]));
    this.lessons = new Map(data.lessons.map((l) => [l.id, l]));
    this.units = new Map(data.units.map((u) => [u.id, u]));
    this.days = new Map(data.days.map((d) => [d.day, d]));
  }

  now(): number {
    return clockNow();
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(): void {
    for (const fn of this.listeners) fn();
  }

  progress(): Progress {
    return { cards: this.cards, lessons: this.lessons, units: this.units };
  }

  pathOptions(): PathOptions {
    return { unlockAll: this.settings.unlockAll };
  }

  todayKey(): string {
    return dayKey(this.now());
  }

  today(): DayRecord {
    return this.days.get(this.todayKey()) ?? emptyDay(this.todayKey());
  }

  streak(): StreakResult {
    const met = new Map([...this.days.values()].map((d) => [d.day, d.goalMet]));
    return computeStreak(met, this.todayKey());
  }

  /** Words met (with a card) whose content is still approved. */
  wordsMet(): { id: string; card: CardRecord }[] {
    return [...this.cards.values()]
      .filter((c) => isKind(c.key, 'word'))
      .map((c) => ({ id: parseItemKey(c.key).id, card: c }))
      .filter((w) => this.course.words.has(w.id));
  }

  /** Letters and sounds met (with a card) that are still in the course. */
  lettersAndSoundsMet(): { letters: number; sounds: number } {
    let letters = 0;
    let sounds = 0;
    for (const key of this.cards.keys()) {
      const { kind, id } = parseItemKey(key);
      if (kind === 'letter' && this.course.letters.has(id)) letters++;
      else if (kind === 'sound' && this.course.sounds.has(id)) sounds++;
    }
    return { letters, sounds };
  }

  qiyinWords(): string[] {
    return this.wordsMet()
      .filter((w) => isQiyin(w.card))
      .sort((a, b) => b.card.lapses - a.card.lapses)
      .map((w) => this.course.words.get(w.id)!.en);
  }

  totalActiveMs(): number {
    let sum = 0;
    for (const d of this.days.values()) sum += d.activeMs;
    return sum;
  }

  exportData(): AppData {
    return {
      settings: this.settings,
      meta: this.meta,
      cards: [...this.cards.values()],
      lessons: [...this.lessons.values()],
      units: [...this.units.values()],
      days: [...this.days.values()],
    };
  }

  // ---------------------------------------------------------------- writes

  async updateSettings(patch: Partial<Settings>): Promise<void> {
    this.settings = { ...this.settings, ...patch };
    if (patch.accent) this.speaker.setAccent(patch.accent);
    await this.repo.saveSettings(this.settings);
    this.emit();
  }

  async updateMeta(patch: Partial<Meta>): Promise<void> {
    this.meta = { ...this.meta, ...patch };
    await this.repo.saveMeta(this.meta);
  }

  async putCards(cards: CardRecord[]): Promise<void> {
    for (const c of cards) this.cards.set(c.key, c);
    await this.repo.putCards(cards);
  }

  private async saveDay(d: DayRecord): Promise<boolean> {
    const before = this.days.get(d.day)?.goalMet ?? false;
    this.days.set(d.day, d);
    await this.repo.putDay(d);
    const justMet = !before && d.goalMet;
    if (justMet) {
      const best = Math.max(this.meta.bestStreak, this.streak().current);
      if (best !== this.meta.bestStreak) await this.updateMeta({ bestStreak: best });
    }
    return justMet;
  }

  /** Adds active time to today. Returns true when this made today's goal. */
  async addActiveTime(ms: number): Promise<boolean> {
    if (ms <= 0) return false;
    return this.saveDay(addActiveTime(this.today(), ms, this.settings.dailyGoalMin));
  }

  /** A review or practice answer: counted and rewarded at once. */
  async recordReviewAnswer(outcome: Outcome): Promise<void> {
    await this.saveDay(addAnswerToDay(this.today(), outcome));
    if (outcome !== 'wrong') await this.updateMeta({ xp: this.meta.xp + 1 });
  }

  private async addSessionToDay(log: SessionLog, xp: number): Promise<boolean> {
    let d = this.today();
    for (const a of log.answers) d = addAnswerToDay(d, a.outcome);
    // addAnswerToDay already gave +1 per correct answer; add the bonuses on top.
    d = addXpToDay(d, xp - log.correct);
    await this.updateMeta({ xp: this.meta.xp + xp });
    return this.saveDay(d);
  }

  async finishLesson(lessonId: string, log: SessionLog): Promise<LessonOutcome> {
    const lesson = this.course.lessons.get(lessonId)!;
    const t = this.now();
    const { cards, xp } = commitLesson(lesson, log, this.cards, t);
    await this.putCards(cards);
    const rec = nextLessonRecord(this.lessons.get(lessonId), lessonId, log.accuracy, t);
    this.lessons.set(lessonId, rec);
    await this.repo.putLesson(rec);
    if (this.meta.firstLessonAt === undefined) await this.updateMeta({ firstLessonAt: t });
    const goalJustMet = await this.addSessionToDay(log, xp);
    await this.maybeRequestPersist();
    this.emit();
    return { xp, accuracy: log.accuracy, toWatch: log.toWatch(), goalJustMet };
  }

  async finishTest(unitId: string, log: SessionLog): Promise<TestOutcome> {
    const t = this.now();
    const score = log.answers.length ? log.correct / log.answers.length : 0;
    const passed = score >= UNIT_TEST_PASS;
    // A skipped unit ("Bilaman") has passedAt but no passing score: it was never really passed.
    const prev = this.units.get(unitId);
    const wasPassed = prev?.passedAt !== undefined && prev.bestScore >= UNIT_TEST_PASS;
    const rec = nextUnitRecord(this.units.get(unitId), unitId, score, t);
    this.units.set(unitId, rec);
    await this.repo.putUnit(rec);
    const xp = lessonXp({ correct: log.correct, mistakes: log.mistakes });
    const goalJustMet = await this.addSessionToDay(log, xp);
    let uzReadTurnedOff = false;
    if (passed && !wasPassed && shouldAutoDisableUzRead(this.course, unitId, this.meta.uzReadAutoOffDone)) {
      await this.updateMeta({ uzReadAutoOffDone: true });
      uzReadTurnedOff = this.settings.uzRead;
      await this.updateSettings({ uzRead: false });
    }
    this.emit();
    return { xp, accuracy: log.accuracy, toWatch: log.toWatch(), goalJustMet, score, passed, uzReadTurnedOff };
  }

  // ------------------------------------------------- skipping ("Bilaman")

  /** Lesson skips left today (a unit needs SKIP_COST.unit). */
  skipBudgetLeft(): number {
    return skipBudgetLeft(this.course, this.progress(), this.now(), this.meta.placement?.skippedAt);
  }

  /** What skipping these lessons would mark as learned. */
  skipPreview(lessonIds: string[]): { words: number; letters: number; sounds: number } {
    return skipCounts(planSkip(this.course, this.progress(), lessonIds, this.now()).cards);
  }

  /** Marks the unit's next open lesson as known. No XP, study time or streak. */
  async skipLesson(lessonId: string): Promise<boolean> {
    const lesson = this.course.lessons.get(lessonId);
    if (!lesson || this.skipBudgetLeft() < SKIP_COST.lesson) return false;
    if (lessonToSkip(this.course, this.progress(), lesson.unitId, this.pathOptions()) !== lessonId) return false;
    await this.applySkip([lessonId]);
    this.emit();
    return true;
  }

  /** Marks a whole unit as known: every unfinished lesson, and the unit test as passed. */
  async skipUnit(unitId: string): Promise<boolean> {
    const unit = this.course.units.find((u) => u.id === unitId);
    if (!unit || this.skipBudgetLeft() < SKIP_COST.unit || !canSkipUnit(this.course, this.progress(), unitId)) return false;
    await this.applyUnitSkips([unitId], this.now());
    this.emit();
    return true;
  }

  /** Remembers a placement result and, when asked, marks every unit before the starting unit as known. */
  async applyPlacement(result: PlacementResult, skip: boolean): Promise<void> {
    const t = this.now();
    const { passed, total } = result;
    const unitIds = skip ? placementUnits(this.course, this.progress(), result.startUnitId) : [];
    // Saved first: if the app closes midway, the skips already written still count as the test's.
    // Skips from a retake on the same day share the first one's moment, so both stay outside the daily limit.
    const before = this.meta.placement?.skippedAt;
    const sameDay = before !== undefined && dayKey(before) === dayKey(t);
    const skippedAt = unitIds.length && !sameDay ? t : before;
    await this.updateMeta({ placement: { at: t, passed, total, ...(skippedAt === undefined ? {} : { skippedAt }) } });
    if (unitIds.length && skippedAt !== undefined) {
      const lessonIds = this.lessonsOf(unitIds);
      const cards = planSkip(this.course, this.progress(), lessonIds, skippedAt).cards.length;
      await this.applyUnitSkips(unitIds, skippedAt, placementSpreadDays(cards));
    }
    this.emit();
  }

  private lessonsOf(unitIds: string[]): string[] {
    return this.course.units.filter((u) => unitIds.includes(u.id)).flatMap((u) => u.lessons.map((l) => l.id));
  }

  private async applyUnitSkips(unitIds: string[], t: number, spreadDays?: number): Promise<void> {
    await this.applySkip(this.lessonsOf(unitIds), t, spreadDays);
    for (const id of unitIds) {
      const rec = skippedUnitRecord(this.units.get(id), id, t);
      this.units.set(id, rec);
      await this.repo.putUnit(rec);
    }
  }

  private async applySkip(lessonIds: string[], t = this.now(), spreadDays?: number): Promise<void> {
    const { cards, lessons } = planSkip(this.course, this.progress(), lessonIds, t, spreadDays);
    await this.putCards(cards);
    for (const rec of lessons) {
      this.lessons.set(rec.id, rec);
      await this.repo.putLesson(rec);
    }
    // Skips are progress worth backing up too, so they start the reminder clock.
    if (lessons.length && this.meta.firstLessonAt === undefined) await this.updateMeta({ firstLessonAt: t });
  }

  private async maybeRequestPersist(): Promise<void> {
    if (!shouldRequestPersist(this.meta, this.lessons.size)) return;
    await this.updateMeta({ persistRequested: true });
    try {
      await navigator.storage?.persist?.();
    } catch {
      // Not supported: nothing to do.
    }
  }

  async markBackedUp(): Promise<void> {
    await this.updateMeta({ lastBackupAt: this.now() });
    this.emit();
  }

  async replaceAll(data: AppData): Promise<void> {
    await this.repo.replaceAll(data);
    this.apply(data);
    this.speaker.setAccent(this.settings.accent);
    this.emit();
  }
}
