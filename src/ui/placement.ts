/** Daraja testi: intro, the questions, and the result with its choice. See docs/PRODUCT.md "Placement test". */
import type { App } from '../app/state';
import { PlacementRun, placementStart, placementUnits, type PlacementQuestion, type PlacementResult } from '../engine/placement';
import { uz } from '../i18n/uz';
import { h, ICONS, svgIcon } from './dom';
import { confirmDialog, playSfx } from './feedback';
import type { SessionHost } from './session';
import { readingStep, renderStep, sentenceStep, type Answered, type StepEnv } from './steps';
import { noVoiceBanner } from './voice';

/** How long the marked answer stays on screen before the next question. */
const NEXT_DELAY_MS = 900;

export function showPlacementIntro(app: App, host: SessionHost): void {
  // Looking for a voice can take a moment: show that, and do not start twice.
  const start = h('button', {
    class: 'btn primary block big',
    text: uz.home.start,
    on: {
      click: () => {
        start.disabled = true;
        start.textContent = uz.common.loading;
        void runPlacement(app, host);
      },
    },
  });
  host.setBackGuard(null);
  host.showFull(
    h(
      'div',
      { class: 'screen full results stack' },
      h('div', { style: { fontSize: '3.5rem' }, text: '🎯' }),
      h('h1', { text: uz.placement.title }),
      h('p', { text: uz.placement.intro }),
      h('ul', { class: 'card', style: { textAlign: 'left', paddingLeft: '32px' } }, uz.placement.introPoints.map((p) => h('li', { text: p }))),
      start,
      h('button', { class: 'btn block', text: uz.common.back, on: { click: () => host.home() } }),
    ),
  );
}

function questionView(q: PlacementQuestion, env: StepEnv): HTMLElement {
  if (q.kind === 'exercise') return renderStep({ kind: 'exercise', exercise: q.exercise }, env);
  return q.kind === 'sentence' ? sentenceStep(q, env) : readingStep(q, env);
}

async function runPlacement(app: App, host: SessionHost): Promise<void> {
  const intro = document.querySelector('.results');
  await app.speaker.init();
  // The learner went back while the voice was loading.
  if (!intro?.isConnected) return;
  const run = new PlacementRun(app.course, { rng: Math.random, audio: app.speaker.hasVoice });
  let finished = false;

  const bar = h('div');
  const progress = h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, bar);
  const exit = async () => {
    const ok = await confirmDialog({
      title: uz.lesson.exitTitle,
      text: uz.placement.exitConfirm,
      yes: uz.lesson.exitYes,
      no: uz.lesson.exitNo,
      danger: true,
    });
    if (!ok || finished) return;
    finished = true;
    host.home();
  };
  const stageLabel = h('div', { class: 'small muted' });
  const body = h('div', { class: 'lesson-body' });
  const closeBtn = h('button', { class: 'icon-btn', 'aria-label': uz.common.close, on: { click: () => void exit() } }, svgIcon(ICONS.close));
  host.showFull(h('div', { class: 'screen full' }, h('div', { class: 'lesson-top' }, closeBtn, progress), app.speaker.hasVoice ? null : noVoiceBanner(app, undefined, true), stageLabel, body));
  host.setBackGuard(() => void exit());

  const show = () => {
    if (finished) return;
    const q = run.current;
    if (!q) {
      finished = true;
      host.setBackGuard(null);
      playSfx('done', app.settings.sfx);
      const result = run.result();
      // Saved before the choice, so leaving this screen does not lose the test. Profil shows it again.
      void app.applyPlacement(result, false);
      host.showFull(resultView(app, host, result));
      return;
    }
    const { stage, stages, question, questions } = run.position;
    const pct = Math.round((question / questions) * 100);
    bar.style.width = `${pct}%`;
    progress.setAttribute('aria-valuenow', String(pct));
    stageLabel.textContent = uz.placement.stage(stage + 1, stages);

    let answered = false;
    const take = (ok: boolean, delay: number) => {
      if (answered) return;
      answered = true;
      dontKnow.disabled = true;
      run.answer(ok);
      setTimeout(show, delay);
    };
    const dontKnow = h('button', { class: 'btn link block', text: uz.placement.dontKnow, on: { click: () => take(false, 0) } });
    const env: StepEnv = {
      app,
      answered: (a: Answered) => {
        playSfx(a.outcome === 'wrong' ? 'wrong' : 'correct', app.settings.sfx);
        take(a.outcome !== 'wrong', NEXT_DELAY_MS);
      },
      done: () => {},
    };
    body.replaceChildren(questionView(q, env), dontKnow);
    window.scrollTo({ top: 0 });
  };
  show();
}

/** The last result, while it still leaves units to skip; null otherwise, or when the stages have changed. */
export function savedPlacement(app: App): PlacementResult | null {
  const saved = app.meta.placement;
  if (!saved || saved.total !== app.course.placement.length) return null;
  const startUnitId = placementStart(app.course, saved.passed);
  if (!placementUnits(app.course, app.progress(), startUnitId).length) return null;
  return { passed: saved.passed, total: saved.total, startUnitId, skills: [] };
}

/** Shows a saved result again, with its choice. */
export function showPlacementResult(app: App, host: SessionHost, result: PlacementResult): void {
  host.setBackGuard(null);
  host.showFull(resultView(app, host, result));
}

function resultView(app: App, host: SessionHost, r: PlacementResult): HTMLElement {
  const start = app.course.units.find((u) => u.id === r.startUnitId);
  const toSkip = placementUnits(app.course, app.progress(), r.startUnitId);
  const buttons: HTMLButtonElement[] = [];
  const finish = async (skip: boolean) => {
    for (const b of buttons) b.disabled = true;
    if (skip) await app.applyPlacement(r, true);
    host.home();
  };
  const button = (text: string, cls: string, skip: boolean) => buttons.push(h('button', { class: `btn block ${cls}`, text, on: { click: () => void finish(skip) } }));
  if (toSkip.length) {
    button(start ? uz.placement.skipTo(start.order) : uz.placement.skipAll, 'primary big', true);
    button(uz.placement.learnAll, '', false);
  } else {
    button(uz.common.continue, 'primary big', false);
  }
  const advice = !start ? uz.placement.knowsAll : r.passed === 0 ? uz.placement.fromZero : uz.placement.startAt(uz.home.unitTitle(start.order, start.title));
  return h(
    'div',
    { class: 'screen full results stack' },
    h('div', { style: { fontSize: '3.5rem' }, text: '🎯' }),
    h('h1', { text: uz.placement.resultTitle }),
    h('div', { class: 'big-num', text: uz.placement.level(r.passed, r.total) }),
    h('p', { text: advice }),
    r.skills.length
      ? h(
          'div',
          { class: 'stats-grid' },
          r.skills.map((s) => h('div', { class: 'stat' }, h('div', { class: 'v', text: `${s.correct}/${s.asked}` }), h('div', { class: 'k', text: uz.placement.skills[s.skill] }))),
        )
      : null,
    toSkip.length ? h('p', { text: uz.placement.skipNote }) : null,
    ...buttons,
  );
}
