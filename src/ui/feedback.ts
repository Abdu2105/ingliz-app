/** Toasts, confirmation dialogs and sound effects. */
import { h } from './dom';
import { uz } from '../i18n/uz';

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function toast(message: string, ms = 2600): void {
  document.querySelector('.toast')?.remove();
  clearTimeout(toastTimer);
  const el = h('div', { class: 'toast pop', role: 'status', 'aria-live': 'polite', text: message });
  document.body.appendChild(el);
  toastTimer = setTimeout(() => el.remove(), ms);
}

export interface ConfirmOptions {
  title: string;
  text?: string;
  extra?: string;
  yes: string;
  no?: string;
  danger?: boolean;
}

/** A bottom-sheet dialog. Resolves true for yes. */
export function confirmDialog(o: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const close = (v: boolean) => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
    };
    const overlay = h(
      'div',
      { class: 'overlay', on: { click: (e) => e.target === overlay && close(false) } },
      h(
        'div',
        { class: 'dialog pop', role: 'dialog', 'aria-modal': 'true', 'aria-label': o.title },
        h('h2', { text: o.title }),
        o.text ? h('p', { text: o.text }) : null,
        o.extra ? h('p', { class: 'muted', text: o.extra }) : null,
        h(
          'div',
          { class: 'actions' },
          h('button', { class: `btn block ${o.danger ? '' : 'primary'}`, text: o.yes, on: { click: () => close(true) } }),
          h('button', { class: `btn block ${o.danger ? 'primary' : ''}`, text: o.no ?? uz.common.cancel, on: { click: () => close(false) } }),
        ),
      ),
    );
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey);
    (overlay.querySelector('.btn.primary') as HTMLButtonElement | null)?.focus();
  });
}

// ---------------------------------------------------------------- sound effects (generated, no files)

let audioCtx: AudioContext | null = null;

function tone(freq: number, start: number, dur: number, ctx: AudioContext): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
  gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + dur + 0.05);
}

export function playSfx(kind: 'correct' | 'wrong' | 'done', enabled: boolean): void {
  if (!enabled) return;
  try {
    audioCtx ??= new AudioContext();
    if (kind === 'correct') {
      tone(660, 0, 0.12, audioCtx);
      tone(880, 0.1, 0.16, audioCtx);
    } else if (kind === 'wrong') {
      tone(220, 0, 0.25, audioCtx);
    } else {
      tone(523, 0, 0.12, audioCtx);
      tone(659, 0.12, 0.12, audioCtx);
      tone(784, 0.24, 0.22, audioCtx);
    }
  } catch {
    // Audio not available.
  }
}
