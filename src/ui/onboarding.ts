/** First launch: welcome + name, daily goal, voice check, then the install offer. */
import type { App } from '../app/state';
import { uz } from '../i18n/uz';
import { h } from './dom';
import { noVoiceBanner } from './voice';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let installEvent: BeforeInstallPromptEvent | null = null;

/** Call early, before the browser fires the event. */
export function captureInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e as BeforeInstallPromptEvent;
  });
}

function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function renderOnboarding(app: App, root: HTMLElement, onDone: () => void): void {
  let name = app.settings.name;
  let goal = app.settings.dailyGoalMin;
  const screen = h('div', { class: 'screen full' });
  root.replaceChildren(screen);

  const page = (...children: (HTMLElement | null)[]) => {
    screen.replaceChildren(h('div', { class: 'stack pop', style: { flex: '1', display: 'flex', flexDirection: 'column' } }, ...children));
    window.scrollTo({ top: 0 });
  };
  const dots = (i: number) =>
    h(
      'div',
      { class: 'row', style: { justifyContent: 'center', gap: '8px' }, 'aria-hidden': 'true' },
      [0, 1, 2].map((k) => h('span', { style: { width: '10px', height: '10px', borderRadius: '50%', background: k === i ? 'var(--primary)' : 'var(--border)' } })),
    );

  const stepWelcome = () => {
    const input = h('input', { class: 'text', type: 'text', value: name, maxlength: '40', autocomplete: 'given-name', placeholder: uz.onboarding.namePlaceholder, id: 'ob-name' });
    const go = () => {
      name = input.value.trim();
      stepGoal();
    };
    input.addEventListener('keydown', (e) => e.key === 'Enter' && go());
    page(
      dots(0),
      h('div', { style: { fontSize: '4rem', textAlign: 'center' }, text: '👋' }),
      h('h1', { text: uz.onboarding.welcomeTitle }),
      h('p', { text: uz.onboarding.welcomeText }),
      h('label', { for: 'ob-name', style: { fontWeight: '700' }, text: uz.onboarding.nameLabel }),
      input,
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn primary block big', text: uz.common.next, on: { click: go } }),
    );
  };

  const stepGoal = () => {
    const options = [5, 10, 15] as const;
    const buttons = options.map((m) =>
      h('button', {
        class: 'option',
        'aria-pressed': String(goal === m),
        text: uz.onboarding.goalOptions[m]!,
        on: {
          click: () => {
            goal = m;
            buttons.forEach((b, i) => {
              b.classList.toggle('selected', options[i] === m);
              b.setAttribute('aria-pressed', String(options[i] === m));
            });
          },
        },
      }),
    );
    buttons[options.indexOf(goal)]?.classList.add('selected');
    page(
      dots(1),
      h('h1', { text: uz.onboarding.goalTitle }),
      h('p', { text: uz.onboarding.goalText }),
      h('div', { class: 'options' }, ...buttons),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn primary block big', text: uz.common.next, on: { click: () => stepVoice() } }),
      h('button', { class: 'btn link block', text: uz.common.back, on: { click: () => stepWelcome() } }),
    );
  };

  const stepVoice = () => {
    const slot = h('div');
    const play = h('button', {
      class: 'btn primary block big',
      text: uz.onboarding.voicePlay,
      on: {
        click: async () => {
          play.disabled = true;
          play.textContent = uz.onboarding.voiceWaiting;
          const ok = await app.speaker.init();
          play.disabled = false;
          play.textContent = uz.onboarding.voicePlay;
          if (ok) void app.speaker.speak('Hello');
          else slot.replaceChildren(noVoiceBanner(app, () => slot.replaceChildren()));
        },
      },
    });
    page(
      dots(2),
      h('h1', { text: uz.onboarding.voiceTitle }),
      h('p', { text: uz.onboarding.voiceText }),
      play,
      slot,
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn primary block big', text: uz.onboarding.voiceHeard, on: { click: () => void finish() } }),
      h('button', {
        class: 'btn block',
        text: uz.onboarding.voiceNotHeard,
        on: { click: () => slot.replaceChildren(noVoiceBanner(app, () => slot.replaceChildren())) },
      }),
    );
  };

  const finish = async () => {
    await app.updateSettings({ name, dailyGoalMin: goal, onboarded: true });
    if (isStandalone()) onDone();
    else stepInstall();
  };

  const stepInstall = () => {
    const manual = h(
      'div',
      { class: 'card stack' },
      h('h3', { text: uz.onboarding.installManualTitle }),
      h('p', { text: uz.onboarding.installChrome }),
      h('p', { text: uz.onboarding.installSamsung }),
    );
    page(
      h('div', { style: { fontSize: '4rem', textAlign: 'center' }, text: '📲' }),
      h('h1', { text: uz.onboarding.installTitle }),
      h('p', { text: uz.onboarding.installText }),
      installEvent
        ? h('button', {
            class: 'btn primary block big',
            text: uz.onboarding.installButton,
            on: {
              click: async () => {
                const ev = installEvent;
                installEvent = null;
                await ev?.prompt();
                await ev?.userChoice.catch(() => undefined);
                onDone();
              },
            },
          })
        : manual,
      h('div', { class: 'spacer' }),
      h('button', { class: installEvent ? 'btn block' : 'btn primary block big', text: installEvent ? uz.onboarding.installLater : uz.onboarding.done, on: { click: () => onDone() } }),
    );
  };

  stepWelcome();
}
