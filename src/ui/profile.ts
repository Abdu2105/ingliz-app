/** Profil: statistics, sharing, backup, settings, credits and the version (hidden unlock). */
import type { App } from '../app/state';
import { placementAvailable } from '../engine/placement';
import { buildShareText } from '../engine/share';
import { BACKUP_MIME, backupFileName, createBackup, daysSince, parseBackup } from '../storage/backup';
import { uz } from '../i18n/uz';
import { h } from './dom';
import { confirmDialog, toast } from './feedback';
import { savedPlacement } from './placement';
import { renderSettings } from './settings';
import { renderCredits } from './credits';
import { checkAppUpdate } from '../app/update';
import type { Shell } from './shell';


function stat(value: string, label: string): HTMLElement {
  return h('div', { class: 'stat' }, h('div', { class: 'v', text: value }), h('div', { class: 'k', text: label }));
}

export function shareTextFor(app: App): string {
  return buildShareText({
    name: app.settings.name,
    streak: app.streak().current,
    todayMinutes: Math.floor(app.today().activeMs / 60_000),
    lessons: app.lessons.size,
    ...app.lettersAndSoundsMet(),
    words: app.wordsMet().length,
    qiyin: app.qiyinWords(),
  });
}

async function share(app: App): Promise<void> {
  const text = shareTextFor(app);
  try {
    if (navigator.share) {
      await navigator.share({ text });
      return;
    }
  } catch (e) {
    if ((e as DOMException).name === 'AbortError') return;
  }
  try {
    await navigator.clipboard.writeText(text);
    toast(uz.profile.copied);
  } catch {
    toast(uz.profile.shareFailed);
  }
}

async function exportBackup(app: App): Promise<void> {
  const name = backupFileName(app.now());
  const json = JSON.stringify(createBackup(app.exportData(), app.now()), null, 1);
  const file = new File([json], name, { type: BACKUP_MIME });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      await app.markBackedUp();
      toast(uz.profile.exported);
      return;
    }
  } catch (e) {
    if ((e as DOMException).name === 'AbortError') return;
  }
  // Fallback: download.
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  await app.markBackedUp();
  toast(uz.profile.exported);
}

function importBackup(app: App, shell: Shell): void {
  const input = h('input', { type: 'file', accept: '.txt,.json,text/plain,application/json', style: { display: 'none' } });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    const r = parseBackup(await file.text());
    if (!r.ok) {
      toast(uz.profile.importErrors[r.error], 4000);
      return;
    }
    const date = new Date(r.summary.exportedAt).toLocaleDateString('uz-Latn-UZ');
    const ok = await confirmDialog({
      title: uz.profile.importTitle,
      text: uz.profile.importSummary({ ...r.summary, date }),
      extra: uz.profile.importWarning,
      yes: uz.profile.importConfirm,
      danger: true,
    });
    if (!ok) return;
    await app.replaceAll(r.data);
    toast(uz.profile.imported);
    shell.showTab('profile');
  });
  document.body.append(input);
  input.click();
}

let versionTaps = 0;
let versionTimer: ReturnType<typeof setTimeout> | undefined;

export function renderProfile(shell: Shell, el: HTMLElement): void {
  const { app } = shell;
  const streak = app.streak().current;
  const minutesToday = Math.floor(app.today().activeMs / 60_000);
  const totalMin = Math.floor(app.totalActiveMs() / 60_000);
  const saved = savedPlacement(app);
  const lastBackup = app.meta.lastBackupAt === undefined ? null : daysSince(app.meta.lastBackupAt, app.now());

  const version = h('div', { class: 'version', role: 'button', tabindex: '0', text: uz.profile.version(__APP_VERSION__) });
  version.addEventListener('click', async () => {
    versionTaps++;
    clearTimeout(versionTimer);
    versionTimer = setTimeout(() => (versionTaps = 0), 2000);
    if (versionTaps >= 5) {
      versionTaps = 0;
      const on = !app.settings.unlockAll;
      await app.updateSettings({ unlockAll: on });
      toast(on ? uz.profile.unlockOn : uz.profile.unlockOff);
    }
  });

  el.append(
    h('h1', { text: app.settings.name || uz.profile.title }),
    h(
      'section',
      { class: 'section' },
      h('h2', { text: uz.profile.stats }),
      h(
        'div',
        { class: 'stats-grid' },
        stat(`🔥 ${streak}`, uz.profile.streak),
        stat(String(Math.max(app.meta.bestStreak, streak)), uz.profile.bestStreak),
        stat(String(app.meta.xp), uz.profile.xp),
        stat(String(app.wordsMet().length), uz.profile.words),
        stat(uz.common.minutesShort(minutesToday), uz.profile.today),
        stat(uz.common.minutesShort(totalMin), uz.profile.total),
        stat(String(app.lessons.size), uz.profile.lessons),
      ),
    ),
    placementAvailable(app.course)
      ? h(
          'section',
          { class: 'section card stack' },
          h('h2', { text: uz.placement.title }),
          h('p', {
            class: 'small',
            text: app.meta.placement ? uz.placement.last(uz.placement.level(app.meta.placement.passed, app.meta.placement.total)) : uz.placement.offerText,
          }),
          saved ? h('button', { class: 'btn block', text: uz.placement.showResult, on: { click: () => shell.showPlacementResult(saved) } }) : null,
          h('button', { class: 'btn block', text: uz.placement.offerButton, on: { click: () => shell.startPlacement() } }),
        )
      : '',
    h('section', { class: 'section' }, h('button', { class: 'btn primary block big', text: `📤 ${uz.profile.share}`, on: { click: () => void share(app) } })),
    h(
      'section',
      { class: 'section card stack' },
      h('h2', { text: uz.profile.backup }),
      h('p', { class: 'small', text: uz.profile.backupExplain }),
      h('p', { style: { fontWeight: '700' }, text: uz.profile.lastBackup(lastBackup) }),
      h('button', { class: 'btn primary block', text: uz.profile.export, on: { click: () => void exportBackup(app) } }),
      h('button', { class: 'btn block', text: uz.profile.import, on: { click: () => importBackup(app, shell) } }),
    ),
    h(
      'section',
      { class: 'section stack' },
      h('button', { class: 'list-btn', on: { click: () => shell.showPage(uz.settings.title, (c) => renderSettings(app, c)) } }, uz.profile.settings, h('span', { text: '›' })),
      h('button', { class: 'list-btn', on: { click: () => shell.showPage(uz.credits.title, (c) => renderCredits(app, c)) } }, uz.profile.credits, h('span', { text: '›' })),
    ),
    h('section', { class: 'section' }, h('button', { class: 'btn block', text: uz.update.check, on: { click: (e) => void checkUpdate(e.currentTarget as HTMLButtonElement) } })),
    version,
  );
}

async function checkUpdate(button: HTMLButtonElement): Promise<void> {
  button.disabled = true;
  button.textContent = uz.update.checking;
  const result = await checkAppUpdate();
  button.disabled = false;
  button.textContent = uz.update.check;
  toast(uz.update[result]);
}
