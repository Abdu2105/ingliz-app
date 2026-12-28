/** Bosh: streak, XP, the daily-goal ring, the lesson path and the Boshlash button. */
import { lessonState, nextStep, testState, unitState } from '../engine/path';
import { placementAvailable } from '../engine/placement';
import { buildSession } from '../engine/session';
import { canSkipUnit, lessonToSkip, SKIP_COST, testScoreToShow } from '../engine/skip';
import { backupReminderDue, daysSince } from '../storage/backup';
import { uz } from '../i18n/uz';
import { h, ICONS, svgIcon } from './dom';
import { confirmDialog } from './feedback';
import type { Shell } from './shell';

/** Units the learner opened by hand this session; they stay open when the path re-renders. */
const expanded = new Set<string>();

function ring(fraction: number, label: string): HTMLElement {
  const r = 27;
  const c = 2 * Math.PI * r;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '64');
  svg.setAttribute('height', '64');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  const mk = (stroke: string, dash?: string) => {
    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', '32');
    circle.setAttribute('cy', '32');
    circle.setAttribute('r', String(r));
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', stroke);
    circle.setAttribute('stroke-width', '7');
    circle.setAttribute('stroke-linecap', 'round');
    if (dash) circle.setAttribute('stroke-dasharray', dash);
    return circle;
  };
  svg.append(mk('var(--surface-2)'));
  if (fraction > 0) svg.append(mk(fraction >= 1 ? 'var(--ok)' : 'var(--primary)', `${Math.min(1, fraction) * c} ${c}`));
  return h('div', { class: 'ring', role: 'img', 'aria-label': `${uz.home.goalLabel}: ${label}` }, svg, h('div', { class: 'ring-label', text: label }));
}

export function renderHome(shell: Shell, el: HTMLElement): void {
  const { app } = shell;
  const progress = app.progress();
  const opts = app.pathOptions();
  const today = app.today();
  const goal = app.settings.dailyGoalMin;
  const minutes = Math.floor(today.activeMs / 60_000);
  const streak = app.streak().current;

  el.append(
    h(
      'header',
      { class: 'home-header' },
      h('div', { class: 'stat-chip', title: uz.home.streakLabel, 'aria-label': `${uz.home.streakLabel}: ${streak}` }, '🔥', uz.home.streak(streak)),
      h('div', { class: 'stat-chip', title: uz.home.xpLabel }, h('span', { style: { color: 'var(--gold)', display: 'inline-flex' } }, svgIcon(ICONS.star)), uz.home.xp(app.meta.xp)),
      h('div', { class: 'spacer' }),
      ring(today.activeMs / (goal * 60_000), uz.home.goal(minutes, goal)),
    ),
  );

  if (backupReminderDue(app.meta, app.now())) {
    const since = app.meta.lastBackupAt ?? app.meta.firstLessonAt!;
    el.append(
      h(
        'div',
        { class: 'banner', style: { marginBottom: '12px' } },
        h('p', { text: uz.home.backupReminder(daysSince(since, app.now())) }),
        h('button', { class: 'btn block', text: uz.home.backupReminderButton, on: { click: () => shell.showTab('profile') } }),
      ),
    );
  }

  // A newcomer may already know some English: offer the test until they start or take it.
  if (app.lessons.size === 0 && !app.meta.placement && placementAvailable(app.course)) {
    el.append(
      h(
        'div',
        { class: 'banner info', style: { marginBottom: '12px' } },
        h('p', { style: { fontWeight: '700' }, text: uz.placement.offerTitle }),
        h('p', { text: uz.placement.offerText }),
        h('button', { class: 'btn block', text: uz.placement.offerButton, on: { click: () => shell.startPlacement() } }),
      ),
    );
  }

  // Only the unit the learner is working on is open; the others fold to their title (tap to open).
  const next = nextStep(app.course, progress, opts);
  const currentUnit = next ? (next.kind === 'test' ? next.unitId : app.course.lessons.get(next.lessonId)?.unitId) : undefined;
  const skipLeft = app.skipBudgetLeft();
  let level: string | undefined;
  for (const unit of app.course.units) {
    if (level !== undefined && unit.cefr !== level) el.append(h('h2', { class: 'level-head', text: uz.home.level(unit.cefr) }));
    level = unit.cefr;
    const state = unitState(app.course, progress, unit.id, opts);
    const section = h(
      'details',
      { class: `unit ${state}`, open: unit.id === currentUnit || expanded.has(unit.id) },
      h(
        'summary',
        { class: 'unit-head' },
        h('h2', { text: uz.home.unitTitle(unit.order, unit.title) }),
        state === 'preparing'
          ? h('span', { class: 'badge warn', text: uz.home.preparing })
          : state === 'done'
            ? h('span', { class: 'badge ok', text: '✓' })
            : state === 'locked'
              ? h('span', { class: 'unit-lock', 'aria-label': uz.home.locked }, svgIcon(ICONS.lock))
              : null,
        h('span', { class: 'chevron', 'aria-hidden': 'true' }),
      ),
    );
    section.addEventListener('toggle', () => {
      if (section.open && unit.id !== currentUnit) expanded.add(unit.id);
      else expanded.delete(unit.id);
    });
    for (const lesson of unit.lessons) {
      const ls = lessonState(app.course, progress, lesson.id, opts);
      section.append(
        h(
          'button',
          {
            class: `node ${ls}`,
            disabled: ls === 'locked',
            'aria-label': `${uz.home.lesson(lesson.index)}: ${lesson.title ?? ''} — ${uz.home[ls]}`,
            on: { click: () => shell.start({ kind: 'lesson', lessonId: lesson.id }) },
          },
          h('span', { class: 'dot' }, ls === 'done' ? svgIcon(ICONS.check) : ls === 'locked' ? svgIcon(ICONS.lock) : String(lesson.index)),
          h('span', null, h('div', { style: { fontWeight: '700' }, text: uz.home.lesson(lesson.index) }), lesson.title ? h('div', { class: 'small muted', text: lesson.title }) : null),
        ),
      );
    }
    if (unit.playable) {
      const ts = testState(app.course, progress, unit.id, opts);
      const best = testScoreToShow(progress.units.get(unit.id));
      section.append(
        h(
          'button',
          {
            class: `node ${ts}`,
            disabled: ts === 'locked',
            'aria-label': `${uz.home.unitTest} — ${uz.home[ts]}`,
            on: { click: () => shell.start({ kind: 'test', unitId: unit.id }) },
          },
          h('span', { class: 'dot' }, ts === 'done' ? svgIcon(ICONS.check) : ts === 'locked' ? svgIcon(ICONS.lock) : '★'),
          h('span', null, h('div', { style: { fontWeight: '700' }, text: uz.home.unitTest }), best !== undefined ? h('div', { class: 'small muted', text: uz.common.percent(best) }) : null),
        ),
      );
    }
    if (canSkipUnit(app.course, progress, unit.id)) section.append(skipActions(shell, el, unit.id, skipLeft));
    el.append(section);
  }

  const plan = buildSession(app.course, progress, app.now(), opts);
  const sub = plan.reviews.length
    ? plan.next
      ? plan.next.kind === 'test'
        ? uz.home.startReviewsThenTest(plan.reviews.length)
        : uz.home.startReviews(plan.reviews.length)
      : uz.home.startReviewsOnly(plan.reviews.length)
    : plan.next
      ? plan.next.kind === 'test'
        ? uz.home.startTest
        : uz.home.startLesson
      : plan.practice.length
        ? uz.home.startPractice
        : app.course.units.some((u) => !u.playable)
          ? uz.home.nothing
          : uz.home.allDone;
  el.append(
    h(
      'div',
      { class: 'start-wrap' },
      h(
        'button',
        { class: 'btn primary block big', on: { click: () => shell.boshlash() } },
        h('span', null, h('div', { text: uz.home.start }), h('div', { class: 'small', style: { fontWeight: '500' }, text: sub })),
      ),
    ),
  );
}

/** "Bilaman": skip the next open lesson or the whole unit, within today's budget. */
function skipActions(shell: Shell, home: HTMLElement, unitId: string, left: number): HTMLElement {
  const { app } = shell;
  const unit = app.course.units.find((u) => u.id === unitId)!;
  const lessonId = lessonToSkip(app.course, app.progress(), unitId, app.pathOptions());
  const run = async (title: string, lessonIds: string[], skip: () => Promise<boolean>) => {
    const ok = await confirmDialog({
      title,
      text: uz.home.skipWhat(app.skipPreview(lessonIds)),
      extra: uz.home.skipNote,
      yes: uz.home.skipYes,
      no: uz.home.skipNo,
    });
    if (!ok) return;
    for (const b of home.querySelectorAll<HTMLButtonElement>('.unit-actions .btn')) b.disabled = true;
    // Success re-renders home through the app's change event; a refusal needs it done here.
    if (!(await skip())) shell.render();
  };
  return h(
    'div',
    { class: 'unit-actions' },
    lessonId
      ? h(
          'button',
          {
            class: 'btn block',
            disabled: left < SKIP_COST.lesson,
            on: {
              click: () =>
                void run(uz.home.skipLessonTitle(app.course.lessons.get(lessonId)!.index), [lessonId], () => app.skipLesson(lessonId)),
            },
          },
          h(
            'span',
            null,
            h('div', { text: uz.home.skipLesson }),
            left > 0 ? h('div', { class: 'small muted', style: { fontWeight: '500' }, text: uz.home.skipLeft(left) }) : null,
          ),
        )
      : null,
    h('button', {
      class: 'btn block',
      disabled: left < SKIP_COST.unit,
      text: uz.home.skipUnit,
      on: {
        click: () =>
          void run(
            uz.home.skipUnitTitle(uz.home.unitTitle(unit.order, unit.title)),
            unit.lessons.map((l) => l.id),
            () => app.skipUnit(unitId),
          ),
      },
    }),
    left === 0
      ? h('p', { class: 'small muted', text: uz.home.skipLimit })
      : left < SKIP_COST.unit
        ? h('p', { class: 'small muted', text: uz.home.skipUnitTomorrow })
        : null,
  );
}
