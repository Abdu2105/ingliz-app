/** Grammatika: explanation cards for the topics covered so far, then the topics still ahead (locked). */
import type { App } from '../app/state';
import { uz } from '../i18n/uz';
import { h, ICONS, svgIcon } from './dom';
import { grammarCard } from './steps';

export function renderGrammarTab(app: App, el: HTMLElement): void {
  const covered: string[] = [];
  const ahead: { id: string; unit: number }[] = [];
  for (const unit of app.course.units) {
    for (const l of unit.lessons) {
      if (!l.grammar || covered.includes(l.grammar) || ahead.some((a) => a.id === l.grammar)) continue;
      if (app.lessons.has(l.id) || app.settings.unlockAll) covered.push(l.grammar);
      else ahead.push({ id: l.grammar, unit: unit.order });
    }
  }
  el.append(h('h1', { text: uz.grammarTab.title }));
  if (!covered.length) el.append(h('p', { class: 'muted', text: uz.grammarTab.empty }));
  else el.append(h('div', { class: 'stack' }, covered.map((id) => h('div', { class: 'card' }, grammarCard(app, id, undefined, false)))));

  if (!ahead.length) return;
  el.append(
    h('h2', { class: 'section', text: uz.grammarTab.ahead }),
    h(
      'ul',
      { class: 'ahead-list' },
      ahead.map(({ id, unit }) =>
        h(
          'li',
          null,
          h('span', { class: 'unit-lock', 'aria-hidden': 'true' }, svgIcon(ICONS.lock)),
          h('span', null, h('span', { class: 'en', lang: 'en', text: app.course.grammar.get(id)?.title ?? id }), h('span', { class: 'muted small', text: uz.grammarTab.opensIn(unit) })),
        ),
      ),
    ),
  );
}
