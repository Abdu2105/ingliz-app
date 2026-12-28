/**
 * Drives the production build through the whole app at 360×800, in light and dark theme,
 * and saves screenshots. Start `npm run preview` first, then: npm run e2e [-- outDir]
 * Uses the locally installed Chrome (CHROME_PATH overrides). speechSynthesis is replaced by a
 * fake en-US voice so audio exercises can be answered from what was "spoken".
 */
import puppeteer from 'puppeteer-core';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const BASE = process.env.APP_URL ?? 'http://localhost:4173/ingliz-app/';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = resolve(process.argv[2] ?? 'e2e-out');
const themes = (process.env.THEMES ?? 'light,dark').split(',');

const FAKE_SPEECH = (withVoice) => `
  (() => {
    window.__spoken = [];
    window.__shared = [];
    const voices = ${withVoice} ? [{ lang: 'en-US', name: 'Fake US', localService: true, default: true, voiceURI: 'fake' }] : [];
    const synth = {
      getVoices: () => voices,
      addEventListener() {}, removeEventListener() {},
      cancel() {}, pause() {}, resume() {},
      speaking: false, pending: false,
      speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 30); },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    window.__files = [];
    navigator.share = async (d) => {
      if (d.files) for (const f of d.files) window.__files.push({ name: f.name, text: await f.text() });
      else window.__shared.push(d.text);
    };
    // Like Chrome on Android: only allow-listed file types (e.g. .txt, not .json) can be shared.
    navigator.canShare = (d) => !!(d && d.files && d.files.every((f) => /\.(txt|text|csv|pdf|png|jpe?g)$/i.test(f.name) && !/json/.test(f.type)));
  })();
`;

/** Runs in the page: answers the current step correctly (or wrongly when asked). */
const SOLVE = String.raw`
(async (wrong) => {
  const app = window.inglizcha;
  const body = document.querySelector('.lesson-body');
  if (!body) return 'none';
  const click = (el) => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); el.click(); };
  const fb = body.querySelector('.feedback .btn');
  if (fb) { click(fb); return 'continue'; }
  const last = () => window.__spoken[window.__spoken.length - 1] ?? '';
  const prompt = body.querySelector('.prompt')?.textContent ?? '';
  const hero = body.querySelector('.hero')?.textContent?.trim() ?? '';
  const words = [...app.course.words.values()];
  if (body.querySelector('.match')) {
    const pairs = new Map();
    for (const w of words) pairs.set(w.en, w.uz[0]);
    for (const l of app.course.letters.values()) pairs.set(l.example.en, l.example.uz);
    for (const s of app.course.sounds.values()) for (const p of s.pairs) for (const x of p) pairs.set(x.en, x.uz);
    const [left, right] = body.querySelectorAll('.match .col');
    for (const l of left.querySelectorAll('button')) {
      const r = [...right.querySelectorAll('button')].find((b) => b.textContent === pairs.get(l.textContent));
      click(l); click(r);
    }
    return 'match';
  }
  if (body.querySelector('.answer-area')) {
    const ex = [...app.course.exercises.values()].find((e) => e.uz === hero);
    const target = wrong ? ex.en.split(/\s+/).reverse() : ex.en.split(/\s+/);
    for (const t of target) {
      const word = t.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');
      const tile = [...body.querySelectorAll('.tile-bank .tile:not(.used)')].find((b) => b.textContent === word);
      if (tile) click(tile);
    }
    click(body.querySelector('.lesson-foot .btn'));
    return 'build';
  }
  const input = body.querySelector('input.text');
  if (input) {
    const w = words.find((x) => x.uz.join(', ') === hero);
    let v = wrong ? 'zzzz' : w.en;
    if (!wrong && w.en.length >= 5 && Math.random() < 0.3) v = w.en.slice(0, -1); // almost
    input.value = v;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    click(body.querySelector('.lesson-foot .btn'));
    return 'type';
  }
  const options = [...body.querySelectorAll('.options .option')];
  if (options.length) {
    let answer;
    if (prompt === 'Bu soʻz nimani anglatadi?') answer = words.find((w) => w.en === hero).uz[0];
    // Several words can share an Uzbek meaning (salom: hello, hi): pick the one offered.
    else if (prompt === 'Inglizchasini tanlang') answer = options.map((o) => o.textContent).find((t) => words.some((w) => w.en === t && w.uz.join(', ') === hero));
    else if (prompt === 'Qaysi harf aytildi?') answer = last().toUpperCase() + ' ' + last().toLowerCase();
    else if (prompt.startsWith('Bu soʻz qaysi harf')) answer = last()[0].toUpperCase() + ' ' + last()[0].toLowerCase();
    else if (prompt.startsWith('Eshiting. Bu gap') || prompt === 'Bu gap nimani anglatadi?') answer = words.flatMap((w) => w.examples).find((e) => (e.en === last() || e.en === hero) && options.some((o) => o.textContent === e.uz)).uz;
    else if (prompt.startsWith('Matnni eshiting') || prompt.startsWith('Oʻqing va savolga')) answer = [...app.course.lessons.values()].flatMap((l) => l.reading?.questions ?? []).find((q) => body.textContent.includes(q.uz) && options.some((o) => o.textContent === q.answer)).answer;
    else answer = last();
    const right = options.find((o) => o.textContent === answer);
    if (!right) return 'unsolved:' + prompt + ':' + answer;
    click(wrong ? options.find((o) => o !== right) : right);
    return 'choice';
  }
  const btn = body.querySelector('.lesson-foot .btn');
  if (btn) { click(btn); return 'card'; }
  return 'unknown';
})
`;

/** JSON with sorted keys and array order kept, so equal data compares equal. */
const canon = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x));
const sortBy = (d) => { for (const k of ['cards', 'lessons', 'units', 'days']) d[k].sort((a, b) => canon(a).localeCompare(canon(b))); return canon(d); };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MAX_STEPS = 200;
/** Closed after a failed run too, so a failure never leaves node waiting on Chrome. */
const openBrowsers = new Set();

/** Lesson ids of a unit in path order, read from the content the build ships. */
const DATA = process.env.DATA_DIR ?? resolve(import.meta.dirname, '..', '..', 'data');
const lessonIds = (file) => JSON.parse(readFileSync(join(DATA, 'units', file), 'utf8')).lessons.filter((l) => !l.reading || l.reading.status === 'approved').map((l) => l.id);

async function run(theme) {
  const dir = join(OUT, theme);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const downloads = join(dir, 'downloads');
  mkdirSync(downloads);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--lang=uz'] });
  openBrowsers.add(browser);
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
  await page.evaluateOnNewDocument(FAKE_SPEECH(true));
  const cdp = await page.createCDPSession();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  let n = 0;
  const shot = async (name, full = false) => {
    await sleep(150);
    await page.screenshot({ path: join(dir, `${String(++n).padStart(2, '0')}-${name}.png`), fullPage: full });
  };
  const clickText = async (text, sel = 'button') => {
    const ok = await page.evaluate(
      (text, sel) => {
        const el = [...document.querySelectorAll(sel)].find((b) => b.textContent.trim().includes(text) && !b.disabled);
        if (!el) return false;
        el.click();
        return true;
      },
      text,
      sel,
    );
    if (!ok) throw new Error(`no ${sel} with text "${text}"`);
    await sleep(200);
  };
  const solve = (wrong = false) => page.evaluate(`${SOLVE}(${wrong})`);
  const seen = new Set();
  /** Answers steps until a results screen appears. `wrongAt` lists step numbers to answer wrong. */
  const playSession = async (label, wrongAt = []) => {
    let answers = 0;
    // Unit tests can be long (unit 0: one question per letter, two per sound), so allow plenty of steps.
    for (let i = 0; i < MAX_STEPS; i++) {
      await sleep(350);
      if (await page.$('.results')) {
        await shot(`${label}-results`, true);
        return;
      }
      const kind = await page.evaluate(() => {
        const b = document.querySelector('.lesson-body');
        if (!b) return null;
        if (b.querySelector('.feedback')) return null;
        const p = b.querySelector('.prompt')?.textContent ?? '';
        return p;
      });
      if (kind && !seen.has(`${label}:${kind}`)) {
        seen.add(`${label}:${kind}`);
        await shot(`${label}-${kind.slice(0, 24).replace(/[^\p{L}\p{N}]+/gu, '_')}`);
      }
      const wantWrong = wrongAt.includes(answers);
      const r = await solve(wantWrong);
      if (r.startsWith('unsolved') || r === 'unknown' || r === 'none') throw new Error(`${label} step ${i}: ${r}`);
      if (['choice', 'type', 'build'].includes(r)) {
        answers++;
        if (wantWrong) await shot(`${label}-wrong-feedback`);
      }
    }
    throw new Error(`${label}: no results after ${MAX_STEPS} steps`);
  };

  // 1. Onboarding.
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await shot('onboarding-welcome');
  await page.type('#ob-name', 'Ali');
  await clickText('Keyingi');
  await shot('onboarding-goal');
  await clickText('10 daqiqa');
  await clickText('Keyingi');
  await clickText('Hello');
  await sleep(300);
  await shot('onboarding-voice');
  await clickText('Eshitmadim');
  await shot('onboarding-novoice-banner', true);
  await clickText('Eshitdim');
  await shot('onboarding-install', true);
  await clickText('Boshladik');
  await shot('home-start', true);

  // 2. Unit 0: every lesson in path order, then the unit test. The first lesson gets a wrong answer.
  for (const l of lessonIds('00-alifbo.json')) {
    await clickText('Boshlash');
    await playSession(l, l === 'u00l1' ? [2] : []);
    await clickText('Davom etish');
  }
  await clickText('Boshlash');
  await playSession('u00-test');
  await clickText('Davom etish');

  // 3. Unit 1, every lesson (the grammar lesson shows every exercise type).
  for (const l of lessonIds('01-salomlashish.json')) {
    await clickText('Boshlash');
    await playSession(l, l === 'u01l1' ? [1] : l === 'u01l2' ? [8, 13] : []);
    await clickText('Davom etish');
  }
  await shot('home-after-lessons', true);

  // 4. Review session after faking time forward.
  await page.goto(BASE + '?devclock=4', { waitUntil: 'networkidle0' });
  await shot('home-devclock', true);
  await clickText('Boshlash');
  await playSession('review', [1]);
  // Then the unit 1 test follows the reviews.
  await clickText('Davom etish');
  await playSession('u01-test');
  await clickText('Davom etish');
  await shot('home-after-test', true);

  // 5. Tabs.
  await clickText('Lugʻat', '.tab');
  await shot('tab-words', true);
  await clickText('Grammatika', '.tab');
  await shot('tab-grammar', true);
  await clickText('Profil', '.tab');
  await shot('tab-profile', true);

  // 6. Share text.
  await clickText('Natijamni ulashish');
  const shared = await page.evaluate(() => window.__shared[0]);

  // 7. Hidden unlock: tap the version 5 times.
  for (let i = 0; i < 5; i++) await page.click('.version');
  await sleep(200);
  await shot('unlock-toast');
  const unlocked = await page.evaluate(() => window.inglizcha.settings.unlockAll);

  // 8. Settings and credits.
  await clickText('Sozlamalar');
  await shot('settings', true);
  await clickText('Orqaga', '[aria-label]').catch(() => page.click('[aria-label="Orqaga"]'));
  await page.click('[aria-label="Orqaga"]').catch(() => {});
  await sleep(200);
  await clickText('Mualliflar va manbalar');
  await shot('credits', true);
  await page.click('[aria-label="Orqaga"]');
  await sleep(200);

  // 9. Export, wipe storage, import.
  const before = sortBy(await page.evaluate(() => window.inglizcha.exportData()));
  await clickText('Zaxira faylini yaratish');
  await sleep(500);
  const shared1 = await page.evaluate(() => window.__files[0]);
  if (!shared1 || !/^inglizcha-zaxira-\d{4}-\d{2}-\d{2}\.txt$/.test(shared1.name)) throw new Error('no backup shared');
  const file = shared1.name;
  writeFileSync(join(downloads, file), shared1.text);
  await shot('backup-shared', true);
  await page.goto('about:blank');
  await cdp.send('Storage.clearDataForOrigin', { origin: new URL(BASE).origin, storageTypes: 'indexeddb' });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  const wiped = await page.evaluate(() => window.inglizcha.cards.size);
  await shot('after-wipe');
  await page.type('#ob-name', 'X');
  await clickText('Keyingi');
  await clickText('Keyingi');
  await clickText('Eshitdim');
  await clickText('Boshladik');
  await clickText('Profil', '.tab');
  const [chooser] = await Promise.all([page.waitForFileChooser(), clickText('Zaxiradan tiklash')]);
  await chooser.accept([join(downloads, file)]);
  await sleep(500);
  await shot('import-confirm');
  await clickText('Almashtirish');
  await sleep(500);
  await shot('after-import', true);
  const after = sortBy(await page.evaluate(() => window.inglizcha.exportData()));
  const fileData = sortBy(JSON.parse(readFileSync(join(downloads, file), 'utf8')).data);

  await browser.close();
  return {
    theme,
    errors,
    shared,
    unlocked,
    backupFile: file,
    wipedCards: wiped,
    identicalToFile: after === fileData,
    identicalToBefore: after === before,
  };
}

mkdirSync(OUT, { recursive: true });
for (const t of themes) {
  try {
    console.log(JSON.stringify(await run(t), null, 2));
  } catch (e) {
    console.error(`[${t}]`, e);
    process.exitCode = 1;
    for (const b of openBrowsers) await b.close().catch(() => {});
    openBrowsers.clear();
  }
}
