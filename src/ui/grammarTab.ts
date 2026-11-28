/** Grammatika: explanation cards for the topics covered so far. */
import type { App } from '../app/state';
import { uz } from '../i18n/uz';
import { h } from './dom';
import { grammarCard } from './steps';

export function renderGrammarTab(app: App, el: HTMLElement): void {
  const covered: string[] = [];
  for (const unit of app.course.units) {
    for (const l of unit.lessons) {
      if (l.grammar && (app.lessons.has(l.id) || app.settings.unlockAll) && !covered.includes(l.grammar)) covered.push(l.grammar);
    }
  }
  el.append(h('h1', { text: uz.grammarTab.title }));
  if (!covered.length) {
    el.append(h('p', { class: 'muted', text: uz.grammarTab.empty }));
    return;
  }
  el.append(h('div', { class: 'stack' }, covered.map((id) => h('div', { class: 'card' }, grammarCard(app, id, undefined, false)))));
}
