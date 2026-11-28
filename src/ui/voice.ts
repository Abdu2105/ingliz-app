/** Play buttons and the no-English-voice banner. */
import type { App } from '../app/state';
import { uz } from '../i18n/uz';
import { h, ICONS, svgIcon } from './dom';

export function playButton(app: App, text: string, opts: { slow?: boolean; size?: 'huge'; label?: string } = {}): HTMLButtonElement {
  const btn = h(
    'button',
    {
      class: `icon-btn ${opts.slow ? '' : 'primary'} ${opts.size ?? ''}`,
      'aria-label': opts.label ?? (opts.slow ? uz.common.slow : uz.common.play),
      title: opts.slow ? uz.common.slow : uz.common.play,
      on: {
        click: (e) => {
          e.stopPropagation();
          void app.speaker.speak(text, opts.slow);
        },
      },
    },
    svgIcon(opts.slow ? ICONS.slow : ICONS.play),
  );
  return btn;
}

export function audioRow(app: App, text: string, size?: 'huge'): HTMLElement {
  return h('div', { class: 'audio-row' }, playButton(app, text, size ? { size } : {}), playButton(app, text, { slow: true }));
}

/** `compact` starts collapsed to one line (used inside lessons). */
export function noVoiceBanner(app: App, onFound?: () => void, compact = false): HTMLElement {
  const status = h('p', { class: 'small muted', text: uz.noVoice.note });
  return h(
    'details',
    { class: 'banner', role: 'alert', open: !compact },
    h('summary', { style: { fontWeight: '700', cursor: 'pointer', minHeight: '32px' }, text: uz.noVoice.title }),
    h('p', { text: uz.noVoice.intro }),
    h('ol', null, uz.noVoice.steps.map((s) => h('li', { text: s }))),
    status,
    h('button', {
      class: 'btn block',
      text: uz.noVoice.retry,
      on: {
        click: async () => {
          if (await app.speaker.recheck()) {
            onFound?.();
          }
        },
      },
    }),
  );
}
