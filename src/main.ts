import './ui/styles.css';
import { registerSW } from 'virtual:pwa-register';
import { App } from './app/state';
import { fetchCourse } from './app/content';
import { now } from './clock';
import { openAppDb } from './storage/db';
import { Repo } from './storage/repo';
import { uz } from './i18n/uz';
import { h } from './ui/dom';
import { toast } from './ui/feedback';
import { captureInstallPrompt, renderOnboarding } from './ui/onboarding';
import { Shell } from './ui/shell';
import { applyTheme } from './ui/theme';
import { appUpdates, setUpdateApplier, setUpdateRegistration } from './app/update';

captureInstallPrompt();

const root = document.getElementById('app')!;

// "Works offline now" arrives on the very first visit, usually during onboarding, where a toast
// would cover the welcome text; it waits for the home screen instead.
let shellShown = false;
let offlineReadyPending = false;
function announceOfflineReady(): void {
  if (shellShown) toast(uz.update.offlineReady);
  else offlineReadyPending = true;
}

async function boot(): Promise<void> {
  root.replaceChildren(h('div', { class: 'screen', text: uz.common.loading }));
  let app: App;
  try {
    const [course, db] = await Promise.all([fetchCourse(), openAppDb()]);
    const repo = new Repo(db);
    app = new App(course, repo, await repo.loadAll(now()));
  } catch (e) {
    console.error(e);
    root.replaceChildren(h('div', { class: 'screen' }, h('div', { class: 'banner', role: 'alert', text: uz.errors.contentFailed })));
    // Nothing to interrupt here: let a waiting update (perhaps the fix) reload the app.
    appUpdates.setBusy(false);
    return;
  }
  applyTheme(app.settings.theme);
  app.onChange(() => applyTheme(app.settings.theme));
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => applyTheme(app.settings.theme));
  void app.speaker.init();
  // Exposed for debugging in DevTools only.
  (window as unknown as { inglizcha: App }).inglizcha = app;

  const startShell = () => {
    root.replaceChildren();
    new Shell(app, root).showTab('home');
    shellShown = true;
    if (offlineReadyPending) toast(uz.update.offlineReady);
    offlineReadyPending = false;
  };
  if (app.settings.onboarded) startShell();
  else renderOnboarding(app, root, startShell);
}

// A new deploy downloads in the background and is applied when the learner is not busy
// (see src/app/update.ts); it never reloads the page in the middle of a lesson.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    appUpdates.updateReady();
  },
  onOfflineReady() {
    announceOfflineReady();
  },
  onRegisteredSW(_url, registration) {
    setUpdateRegistration(registration);
  },
});
setUpdateApplier(() => void updateSW(true));

void boot();
