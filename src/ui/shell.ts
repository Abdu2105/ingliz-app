/** Navigation: four bottom tabs, full-screen pages, and the Android back button. */
import type { App } from '../app/state';
import { clockOffsetDays } from '../clock';
import { nextStep } from '../engine/path';
import { buildSession } from '../engine/session';
import { uz } from '../i18n/uz';
import { clear, h, ICONS, svgIcon } from './dom';
import { toast } from './feedback';
import { renderHome } from './home';
import { renderWords } from './words';
import { renderGrammarTab } from './grammarTab';
import { renderProfile } from './profile';
import { runSession, type SessionHost, type SessionSpec } from './session';
import { showPlacementIntro, showPlacementResult } from './placement';
import type { PlacementResult } from '../engine/placement';
import { appUpdates } from '../app/update';

export type Tab = 'home' | 'words' | 'grammar' | 'profile';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: uz.tabs.home, icon: ICONS.home },
  { id: 'words', label: uz.tabs.words, icon: ICONS.book },
  { id: 'grammar', label: uz.tabs.grammar, icon: ICONS.grammar },
  { id: 'profile', label: uz.tabs.profile, icon: ICONS.user },
];

export class Shell implements SessionHost {
  tab: Tab = 'home';
  private readonly main = h('main', { id: 'main' });
  private readonly tabbar: HTMLElement;
  private backGuard: (() => void) | null = null;
  private inFull = false;
  private ignorePop = false;

  constructor(
    readonly app: App,
    private readonly root: HTMLElement,
  ) {
    this.tabbar = h(
      'nav',
      { class: 'tabbar', 'aria-label': uz.appName },
      h(
        'div',
        { class: 'tabbar-inner' },
        TABS.map((t) =>
          h(
            'button',
            { class: 'tab', dataset: { tab: t.id }, on: { click: () => this.showTab(t.id) } },
            svgIcon(t.icon),
            h('span', { text: t.label }),
          ),
        ),
      ),
    );
    root.append(this.main, this.tabbar);
    if (clockOffsetDays()) document.body.append(h('div', { class: 'devclock', text: uz.home.fakeClock(clockOffsetDays()) }));
    window.addEventListener('popstate', () => this.onBack());
    app.onChange(() => {
      if (!this.inFull) this.render();
    });
  }

  /** Android back: inside a lesson ask first; on a sub page go back to the tab. */
  private onBack(): void {
    if (this.ignorePop) {
      this.ignorePop = false;
      return;
    }
    if (!this.inFull) return;
    if (this.backGuard) {
      history.pushState({ full: true }, '');
      this.backGuard();
    } else {
      this.inFull = false;
      this.showTab(this.tab);
    }
  }

  setBackGuard(guard: (() => void) | null): void {
    this.backGuard = guard;
  }

  showTab(tab: Tab): void {
    // Back on a tab: a downloaded update may now reload the app.
    appUpdates.setBusy(false);
    if (this.inFull && (history.state as { full?: boolean } | null)?.full) {
      // Drop the history entry the full-screen page added.
      this.ignorePop = true;
      history.back();
    }
    this.tab = tab;
    this.inFull = false;
    this.backGuard = null;
    this.tabbar.style.display = '';
    this.render();
    window.scrollTo({ top: 0 });
  }

  render(): void {
    for (const b of this.tabbar.querySelectorAll<HTMLButtonElement>('.tab')) {
      if (b.dataset.tab === this.tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    clear(this.main);
    const screen = h('div', { class: 'screen' });
    this.main.append(screen);
    switch (this.tab) {
      case 'home':
        renderHome(this, screen);
        break;
      case 'words':
        renderWords(this.app, screen);
        break;
      case 'grammar':
        renderGrammarTab(this.app, screen);
        break;
      case 'profile':
        renderProfile(this, screen);
        break;
    }
  }

  showFull(el: HTMLElement): void {
    // Lessons, reviews, tests, results and sub pages: never reload under the learner.
    appUpdates.setBusy(true);
    if (!this.inFull) history.pushState({ full: true }, '');
    this.inFull = true;
    this.tabbar.style.display = 'none';
    clear(this.main);
    this.main.append(el);
    window.scrollTo({ top: 0 });
  }

  /** A sub page (settings, credits) with a back arrow. */
  showPage(title: string, build: (el: HTMLElement) => void): void {
    const content = h('div', { class: 'stack' });
    const page = h(
      'div',
      { class: 'screen full' },
      h(
        'div',
        { class: 'top-bar' },
        h('button', { class: 'icon-btn', 'aria-label': uz.common.back, on: { click: () => this.showTab(this.tab) } }, svgIcon(ICONS.back)),
        h('h1', { text: title }),
      ),
      content,
    );
    this.backGuard = null;
    this.showFull(page);
    build(content);
  }

  home(): void {
    this.showTab('home');
  }

  start(spec: SessionSpec, then?: () => void): void {
    void runSession(this.app, this, spec, then);
  }

  startPlacement(): void {
    showPlacementIntro(this.app, this);
  }

  showPlacementResult(result: PlacementResult): void {
    showPlacementResult(this.app, this, result);
  }

  hasNext(): boolean {
    return nextStep(this.app.course, this.app.progress(), this.app.pathOptions()) !== null;
  }

  startNext(): boolean {
    const next = nextStep(this.app.course, this.app.progress(), this.app.pathOptions());
    if (!next) {
      this.home();
      return false;
    }
    this.start(next.kind === 'lesson' ? { kind: 'lesson', lessonId: next.lessonId } : { kind: 'test', unitId: next.unitId });
    return true;
  }

  /** The Boshlash button: due reviews, then the next lesson, else free practice. */
  boshlash(): void {
    const plan = buildSession(this.app.course, this.app.progress(), this.app.now(), this.app.pathOptions());
    if (plan.reviews.length) {
      this.start({ kind: 'review', items: plan.reviews }, plan.next ? () => this.startNext() : undefined);
    } else if (plan.next) {
      this.startNext();
    } else if (plan.practice.length) {
      this.start({ kind: 'practice', items: plan.practice });
    } else {
      toast(this.app.course.units.some((u) => !u.playable) ? uz.home.nothing : uz.home.allDone);
    }
  }
}
