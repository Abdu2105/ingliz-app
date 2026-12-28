/** Runs a lesson, review, practice or unit test full screen, then shows its results. */
import type { App, LessonOutcome, TestOutcome } from '../app/state';
import { canRecord } from '../audio/recorder';
import { ActiveTimer } from '../engine/daily';
import type { ItemKey } from '../engine/items';
import { parseItemKey } from '../engine/items';
import {
  composeLesson,
  composeReview,
  composeUnitTest,
  requeueStep,
  type ComposeContext,
  type Exercise,
  type Step,
} from '../engine/lesson';
import { commitReviewAnswer, SessionLog, type Answer } from '../engine/results';
import { uz } from '../i18n/uz';
import { h, ICONS, svgIcon } from './dom';
import { confirmDialog, playSfx, toast } from './feedback';
import { renderStep, type Answered } from './steps';
import { noVoiceBanner } from './voice';

export type SessionSpec =
  | { kind: 'lesson'; lessonId: string }
  | { kind: 'test'; unitId: string }
  | { kind: 'review'; items: ItemKey[] }
  | { kind: 'practice'; items: ItemKey[] };

export interface SessionHost {
  /** Show a full-screen element (tab bar hidden). */
  showFull(el: HTMLElement): void;
  /** Ask before leaving when the Android back button is pressed. */
  setBackGuard(guard: (() => void) | null): void;
  home(): void;
  /** Start the next new lesson or unit test, if any. */
  startNext(): boolean;
  hasNext(): boolean;
}

function composeContext(app: App): ComposeContext {
  return { course: app.course, introduced: new Set(app.cards.keys()), rng: Math.random, audio: app.speaker.hasVoice, record: canRecord() };
}

function stepsFor(app: App, spec: SessionSpec): Step[] {
  const ctx = composeContext(app);
  const asSteps = (ex: Exercise[]): Step[] => ex.map((exercise) => ({ kind: 'exercise', exercise }));
  switch (spec.kind) {
    case 'lesson':
      return composeLesson(spec.lessonId, ctx);
    case 'test':
      return asSteps(composeUnitTest(spec.unitId, ctx));
    case 'review':
    case 'practice':
      return asSteps(composeReview(spec.items, app.cards, ctx));
  }
}

export async function runSession(app: App, host: SessionHost, spec: SessionSpec, then?: () => void): Promise<void> {
  await app.speaker.init();
  const steps = stepsFor(app, spec);
  const log = new SessionLog();
  const requeued = new Set<Exercise>();
  const rated = spec.kind === 'review' || spec.kind === 'practice';
  let pos = 0;
  let shownAt = app.now();
  let finished = false;
  /** Lets go of what the step on screen holds (the microphone). */
  let leaveStep: (() => void) | undefined;

  // Active time for the daily goal.
  const timer = new ActiveTimer();
  timer.start(app.now());
  const onInput = () => timer.input(app.now());
  const onVisibility = () => timer.setHidden(document.hidden, app.now());
  document.addEventListener('pointerdown', onInput, true);
  document.addEventListener('keydown', onInput, true);
  document.addEventListener('visibilitychange', onVisibility);
  const flush = async () => {
    if (await app.addActiveTime(timer.take(app.now()))) toast(uz.home.goalMet);
  };
  const flushTimer = setInterval(() => void flush(), 5000);
  const cleanup = async () => {
    clearInterval(flushTimer);
    document.removeEventListener('pointerdown', onInput, true);
    document.removeEventListener('keydown', onInput, true);
    document.removeEventListener('visibilitychange', onVisibility);
    timer.stop(app.now());
    await flush();
    host.setBackGuard(null);
  };

  // Layout.
  const bar = h('div');
  const progress = h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, bar);
  const exit = async () => {
    const lessonLike = spec.kind === 'lesson' || spec.kind === 'test';
    const ok = await confirmDialog({
      title: uz.lesson.exitTitle,
      text: lessonLike ? uz.lesson.exitConfirm : uz.lesson.reviewExitConfirm,
      yes: uz.lesson.exitYes,
      no: uz.lesson.exitNo,
      danger: true,
    });
    if (!ok || finished) return;
    finished = true;
    app.speaker.stop();
    leaveStep?.();
    await cleanup();
    app.emit();
    host.home();
  };
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': uz.common.close, on: { click: () => void exit() } }, svgIcon(ICONS.close));
  const body = h('div', { class: 'lesson-body' });
  const needsVoice = steps.some((s) => s.kind === 'exercise' && (s.exercise.type === 'sound' || s.exercise.type === 'listen' || s.exercise.type === 'sentence' || s.exercise.type === 'passage'));
  const banner = !app.speaker.hasVoice && (needsVoice || spec.kind === 'lesson') ? noVoiceBanner(app, undefined, true) : null;
  const screen = h('div', { class: 'screen full' }, h('div', { class: 'lesson-top' }, closeBtn, progress), banner, body);
  host.showFull(screen);
  host.setBackGuard(() => void exit());

  const updateProgress = () => {
    const pct = Math.round((pos / steps.length) * 100);
    bar.style.width = `${pct}%`;
    progress.setAttribute('aria-valuenow', String(pct));
  };

  const requeue = (ex: Exercise) => {
    if (spec.kind === 'test' || requeued.has(ex)) return;
    requeued.add(ex);
    requeueStep(steps, { kind: 'exercise', exercise: ex });
  };

  const showFeedback = (ex: Exercise, a: Answered) => {
    const cls = a.outcome === 'correct' ? 'ok' : a.outcome === 'almost' ? 'almost' : 'bad';
    const title =
      a.outcome === 'correct'
        ? uz.lesson.correct[Math.floor(Math.random() * uz.lesson.correct.length)]!
        : a.outcome === 'almost'
          ? uz.lesson.almost(a.expected)
          : uz.lesson.wrong(a.expected);
    const explain = h('div', { class: 'small' });
    if (a.outcome !== 'correct') {
      void app.explainer
        .explainMistake({ exercise: ex, given: a.given, expected: a.expected, outcome: a.outcome })
        .then((t) => t && (explain.textContent = t));
    }
    const cont = h('button', { class: 'btn primary block big', text: uz.common.continue, on: { click: () => next() } });
    body.append(h('div', { class: `feedback ${cls} pop`, role: 'status', 'aria-live': 'polite' }, h('div', { class: 'title', text: title }), explain, cont));
    cont.focus({ preventScroll: true });
    cont.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const onAnswered = (ex: Exercise) => async (a: Answered) => {
    const answer: Answer = { item: ex.item, type: ex.type, outcome: a.outcome, ms: app.now() - shownAt };
    playSfx(a.outcome === 'wrong' ? 'wrong' : 'correct', app.settings.sfx);
    if (a.outcome === 'wrong') {
      void app.speaker.speak(a.speak);
      requeue(ex);
    }
    showFeedback(ex, a);
    if (rated) {
      const card = app.cards.get(ex.item);
      const updated = card ? commitReviewAnswer(card, log, answer, app.now()) : (log.record(answer), null);
      // The card is rated once (first answer); XP and the day's answer count follow every answer,
      // so a right answer to a re-queued item earns its +1 like the results screen shows.
      if (updated) await app.putCards([updated]);
      await app.recordReviewAnswer(a.outcome);
    } else {
      log.record(answer);
    }
  };

  const show = () => {
    updateProgress();
    const step = steps[pos]!;
    shownAt = app.now();
    const env = {
      app,
      answered: (a: Answered) => void onAnswered((step as Extract<Step, { kind: 'exercise' }>).exercise)(a),
      done: () => next(),
      onLeave: (fn: () => void) => (leaveStep = fn),
    };
    body.replaceChildren(renderStep(step, env));
    window.scrollTo({ top: 0 });
  };

  const next = () => {
    leaveStep?.();
    leaveStep = undefined;
    // A long text may still be playing.
    if (spec.kind === 'lesson' && app.course.lessons.get(spec.lessonId)?.reading) app.speaker.stop();
    pos++;
    if (pos < steps.length) show();
    else void finish();
  };

  const finish = async () => {
    if (finished) return;
    finished = true;
    updateProgress();
    await cleanup();
    playSfx('done', app.settings.sfx);
    let outcome: LessonOutcome | TestOutcome;
    if (spec.kind === 'lesson') outcome = await app.finishLesson(spec.lessonId, log);
    else if (spec.kind === 'test') outcome = await app.finishTest(spec.unitId, log);
    else {
      outcome = { xp: log.correct, accuracy: log.accuracy, toWatch: log.toWatch(), goalJustMet: false };
      app.emit();
    }
    host.showFull(resultsView(app, host, spec, outcome, then));
  };

  if (steps.length === 0) {
    finished = true;
    await cleanup();
    host.home();
    return;
  }
  show();
}

function watchLabel(app: App, key: ItemKey): string | null {
  const { kind, id } = parseItemKey(key);
  if (kind === 'word') {
    const w = app.course.words.get(id);
    return w ? `${w.en} — ${w.uz.join(', ')}` : null;
  }
  if (kind === 'exercise') {
    const e = app.course.exercises.get(id);
    return e ? `${e.en} — ${e.uz}` : null;
  }
  if (kind === 'letter') return `${id.toUpperCase()} ${id}`;
  if (kind === 'text') {
    const [lessonId, part = ''] = id.split(':');
    const example = app.course.words.get(part)?.examples[0];
    if (example) return `${example.en} — ${example.uz}`;
    const q = app.course.lessons.get(lessonId!)?.reading?.questions[Number(part) - 1];
    return q ? `${q.uz} — ${q.answer}` : null;
  }
  const s = app.course.sounds.get(id);
  return s ? `${s.ipa} — ${s.title}` : null;
}

function resultsView(app: App, host: SessionHost, spec: SessionSpec, o: LessonOutcome | TestOutcome, then?: () => void): HTMLElement {
  const title =
    spec.kind === 'lesson'
      ? uz.results.lessonDone
      : spec.kind === 'review'
        ? uz.results.reviewDone
        : spec.kind === 'practice'
          ? uz.results.practiceDone
          : uz.results.testScore;
  const test = 'passed' in o ? o : null;
  const watch = o.toWatch.map((k) => watchLabel(app, k)).filter((x): x is string => x !== null);
  const buttons: HTMLElement[] = [];
  if (test && !test.passed) {
    buttons.push(
      h('button', {
        class: 'btn primary block big',
        text: uz.results.retry,
        on: { click: () => void runSession(app, host, spec) },
      }),
      h('button', { class: 'btn block', text: uz.common.home, on: { click: () => host.home() } }),
    );
  } else if (then) {
    buttons.push(h('button', { class: 'btn primary block big', text: uz.common.continue, on: { click: () => then() } }));
  } else {
    buttons.push(h('button', { class: 'btn primary block big', text: uz.common.continue, on: { click: () => host.home() } }));
    if (host.hasNext() && spec.kind !== 'review') {
      buttons.push(h('button', { class: 'btn block', text: uz.results.nextLesson, on: { click: () => host.startNext() } }));
    }
  }
  return h(
    'div',
    { class: 'screen full results stack' },
    h('div', { style: { fontSize: '3.5rem' }, text: test ? (test.passed ? '🎉' : '💪') : '⭐' }),
    h('h1', { text: title }),
    test ? h('div', { class: 'big-num', text: uz.common.percent(test.score) }) : null,
    test ? h('p', { text: test.passed ? uz.results.testPassed : uz.results.testFailed }) : null,
    h(
      'div',
      { class: 'stats-grid' },
      h('div', { class: 'stat' }, h('div', { class: 'v', text: uz.results.xp(o.xp) }), h('div', { class: 'k', text: uz.results.xpLabel })),
      h('div', { class: 'stat' }, h('div', { class: 'v', text: uz.common.percent(o.accuracy) }), h('div', { class: 'k', text: uz.results.accuracy })),
    ),
    o.goalJustMet ? h('div', { class: 'banner info', text: uz.results.goalMet }) : null,
    test?.uzReadTurnedOff ? h('div', { class: 'banner info', text: uz.results.uzReadOff }) : null,
    watch.length
      ? h('div', { class: 'card', style: { textAlign: 'left' } }, h('h3', { text: uz.results.toWatch }), h('ul', { class: 'ex-list' }, watch.map((w) => h('li', { lang: 'en', text: w }))))
      : h('p', { text: uz.results.perfect }),
    ...buttons,
  );
}
