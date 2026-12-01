/** Lugʻat: the words the learner has met, with search, audio, status and a qiyin filter. */
import type { App } from '../app/state';
import { isQiyin } from '../engine/srs';
import { wordStatus } from '../engine/results';
import { uz } from '../i18n/uz';
import { h } from './dom';
import { playButton } from './voice';

let query = '';
let onlyHard = false;

export function renderWords(app: App, el: HTMLElement): void {
  const words = app
    .wordsMet()
    .map(({ id, card }) => ({ word: app.course.words.get(id)!, card }))
    .sort((a, b) => a.word.en.localeCompare(b.word.en));
  const list = h('div');
  const count = h('p', { class: 'muted small' });
  const left = app.course.words.size - words.length;
  const ahead = left > 0 ? h('p', { class: 'muted small', text: uz.words.ahead(left, words.length) }) : null;

  const draw = () => {
    const q = query.trim().toLowerCase();
    const shown = words.filter(
      ({ word, card }) =>
        (!onlyHard || isQiyin(card)) && (!q || word.en.toLowerCase().includes(q) || word.uz.some((m) => m.toLowerCase().includes(q))),
    );
    count.textContent = uz.words.count(shown.length);
    list.replaceChildren(
      ...(words.length === 0
        ? [h('p', { class: 'muted', text: uz.words.empty })]
        : shown.length === 0
          ? [h('p', { class: 'muted', text: uz.words.noResults })]
          : shown.map(({ word, card }) => {
              const status = wordStatus(card);
              return h(
                'div',
                { class: 'word-row' },
                playButton(app, word.en, { label: `${uz.common.play}: ${word.en}` }),
                h(
                  'div',
                  { class: 'w' },
                  h('div', { class: 'en', lang: 'en', text: word.en }),
                  h('div', { class: 'muted small', text: `/${app.settings.accent === 'gb' ? word.ipa.gb : word.ipa.us}/${app.settings.uzRead ? ` [${word.uzRead}]` : ''}` }),
                  h('div', { text: word.uz.join(', ') }),
                ),
                h(
                  'div',
                  { style: { display: 'grid', gap: '4px', justifyItems: 'end' } },
                  h('span', { class: `badge ${status === 'known' ? 'ok' : ''}`, text: uz.words.status[status] }),
                  isQiyin(card) ? h('span', { class: 'badge bad', text: uz.words.hard }) : null,
                ),
              );
            })),
    );
  };

  const search = h('input', { class: 'text', type: 'search', placeholder: uz.words.search, 'aria-label': uz.words.search, value: query });
  search.addEventListener('input', () => {
    query = search.value;
    draw();
  });
  const hard = h('input', { class: 'switch', type: 'checkbox', id: 'only-hard', checked: onlyHard });
  hard.addEventListener('change', () => {
    onlyHard = hard.checked;
    draw();
  });
  el.append(
    h('h1', { text: uz.words.title }),
    h('div', { class: 'stack' }, search, h('label', { class: 'switch-row', for: 'only-hard' }, h('span', { text: uz.words.onlyHard }), hard), count),
    list,
    ...(ahead ? [ahead] : []),
  );
  draw();
}
