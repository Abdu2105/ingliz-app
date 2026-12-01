/** Mualliflar va manbalar: sources, contributors, licences and per-sentence Tatoeba links. */
import type { App } from '../app/state';
import { uz } from '../i18n/uz';
import { append, h } from './dom';

export function renderCredits(app: App, el: HTMLElement): void {
  const { credits } = app.course;
  const tatoeba = [...app.course.words.values()].flatMap((w) =>
    w.examples.flatMap((e) => ('tatoeba' in e.source ? [{ id: e.source.tatoeba, en: e.en }] : [])),
  );
  append(el, [
    h('p', { text: uz.credits.licenceText }),
    h('h2', { text: uz.credits.sources }),
    ...credits.sources.map((s) =>
      h(
        'div',
        { class: 'card' },
        h('h3', null, h('a', { href: s.url, target: '_blank', rel: 'noopener', text: s.name })),
        h('div', { class: 'small', text: s.use }),
        h('div', { class: 'small muted' }, s.licenceUrl ? h('a', { href: s.licenceUrl, target: '_blank', rel: 'noopener', text: s.licence }) : s.licence),
        s.citation ? h('div', { class: 'small muted', lang: 'en', text: s.citation }) : null,
      ),
    ),
    h('h2', { text: uz.credits.contributors }),
    h('ul', { class: 'ex-list' }, credits.contributors.map((c) => h('li', null, h('b', { text: c.name }), h('span', { class: 'muted', text: c.role })))),
    tatoeba.length
      ? h(
          'details',
          { class: 'credits-more' },
          h('summary', null, h('h2', { text: uz.credits.tatoebaCount(tatoeba.length) })),
          h(
            'ul',
            { class: 'ex-list' },
            tatoeba.map((t) => h('li', null, h('a', { href: `https://tatoeba.org/en/sentences/show/${t.id}`, target: '_blank', rel: 'noopener', lang: 'en', text: `#${t.id} ${t.en}` }))),
          ),
        )
      : null,
    credits.files.length
      ? h(
          'div',
          null,
          h('h2', { text: uz.credits.files }),
          h('ul', { class: 'ex-list' }, credits.files.map((f) => h('li', null, h('a', { href: f.url, target: '_blank', rel: 'noopener', text: f.path }), h('span', { class: 'muted small', text: `${f.author}, ${f.licence}` })))),
        )
      : null,
    h('h2', { text: uz.credits.licence }),
    h('p', { class: 'small muted', text: uz.credits.licenceShort }),
  ]);
}
