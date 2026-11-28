/** Sozlamalar: daily goal, accent, uzRead, theme, sound effects, name. */
import type { App } from '../app/state';
import type { Settings } from '../storage/schema';
import { uz } from '../i18n/uz';
import { h } from './dom';
import { applyTheme } from './theme';
import { noVoiceBanner } from './voice';

function segmented<T extends string | number>(value: T, options: { value: T; label: string }[], onPick: (v: T) => void): HTMLElement {
  const wrap = h('div', { class: 'segmented', role: 'group' });
  const buttons = options.map((o) =>
    h('button', {
      class: 'btn',
      'aria-pressed': String(o.value === value),
      text: o.label,
      on: {
        click: () => {
          for (const b of buttons) b.setAttribute('aria-pressed', 'false');
          buttons[options.indexOf(o)]!.setAttribute('aria-pressed', 'true');
          onPick(o.value);
        },
      },
    }),
  );
  wrap.append(...buttons);
  return wrap;
}

function toggle(id: string, label: string, hint: string | null, checked: boolean, onChange: (v: boolean) => void): HTMLElement {
  const input = h('input', { class: 'switch', type: 'checkbox', id, checked });
  input.addEventListener('change', () => onChange(input.checked));
  return h('label', { class: 'switch-row', for: id }, h('span', null, h('div', { text: label }), hint ? h('div', { class: 'small muted', text: hint }) : null), input);
}

export function renderSettings(app: App, el: HTMLElement): void {
  const s = app.settings;
  const set = (patch: Partial<Settings>) => void app.updateSettings(patch);
  const name = h('input', { class: 'text', type: 'text', value: s.name, maxlength: '40', autocomplete: 'given-name', 'aria-label': uz.settings.name });
  name.addEventListener('change', () => set({ name: name.value.trim() }));
  const voiceSlot = h('div');

  el.append(
    h('section', { class: 'section' }, h('h3', { text: uz.settings.goal }), segmented(s.dailyGoalMin, [5, 10, 15].map((m) => ({ value: m as 5 | 10 | 15, label: uz.common.minutes(m) })), (v) => set({ dailyGoalMin: v }))),
    h(
      'section',
      { class: 'section' },
      h('h3', { text: uz.settings.accent }),
      segmented(s.accent, [
        { value: 'us', label: uz.settings.accentUs },
        { value: 'gb', label: uz.settings.accentGb },
      ], (v) => set({ accent: v })),
      h('button', {
        class: 'btn block',
        style: { marginTop: '10px' },
        text: `▶ ${uz.settings.voiceTest}`,
        on: {
          click: async () => {
            const ok = await app.speaker.init();
            voiceSlot.replaceChildren();
            if (ok) void app.speaker.speak('Hello');
            else voiceSlot.append(noVoiceBanner(app, () => voiceSlot.replaceChildren()));
          },
        },
      }),
      voiceSlot,
    ),
    h('section', { class: 'section' }, toggle('set-uzread', uz.settings.uzRead, uz.settings.uzReadHint, s.uzRead, (v) => set({ uzRead: v }))),
    h(
      'section',
      { class: 'section' },
      h('h3', { text: uz.settings.theme }),
      segmented(s.theme, [
        { value: 'auto', label: uz.settings.themeAuto },
        { value: 'light', label: uz.settings.themeLight },
        { value: 'dark', label: uz.settings.themeDark },
      ], (v) => {
        set({ theme: v });
        applyTheme(v);
      }),
    ),
    h('section', { class: 'section' }, toggle('set-sfx', uz.settings.sfx, null, s.sfx, (v) => set({ sfx: v }))),
    h('section', { class: 'section' }, h('h3', { text: uz.settings.name }), name),
  );
}
