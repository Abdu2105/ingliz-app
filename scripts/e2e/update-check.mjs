/**
 * Checks how a new deploy is applied: serve build A at <url>, run this, and when it prints
 * "BUILD B NOW" rebuild (any change) into the same dist. Expect: no reload during a lesson, then
 * one reload once the learner is back home. Usage: node scripts/e2e/update-check.mjs <url> <flagFile>
 * (the script waits until <flagFile> exists, which the caller creates after building B).
 */
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const [url = 'http://localhost:4173/ingliz-app/', flag] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
  let loads = 0;
  page.on('load', () => loads++);
  page.on('console', (m) => console.log('  [page]', m.text()));
  const swState = () => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { active: r?.active?.state, waiting: r?.waiting?.state ?? null, installing: r?.installing?.state ?? null }; });
  const waitLoads = async (n, ms) => { for (let t = 0; t < ms && loads < n; t += 250) await sleep(250); };
  const click = (t, sel = 'button') => page.evaluate((t, s) => { const b = [...document.querySelectorAll(s)].find((x) => x.textContent.includes(t)); b?.click(); return !!b; }, t, sel);
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  // A returning learner: the page is controlled by the installed service worker.
  await page.reload({ waitUntil: 'networkidle0' });
  console.log('controlled:', await page.evaluate(() => !!navigator.serviceWorker.controller));
  loads = 0;
  await page.type('#ob-name', 'Ali'); await click('Keyingi'); await sleep(200); await click('Keyingi'); await sleep(200);
  await click('Eshitdim'); await sleep(200); if (!(await click('Boshladik'))) await click('Keyinroq'); await sleep(300);
  await click('Boshlash'); await sleep(500);
  const inLesson = async () => page.evaluate(() => !!document.querySelector('.lesson-body'));
  console.log('in lesson before update:', await inLesson(), 'loads:', loads);
  console.log('BUILD B NOW');
  while (!existsSync(flag)) await sleep(500);
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await waitLoads(2, 15000);
  console.log('after update found, still in lesson:', await inLesson(), 'loads:', loads, JSON.stringify(await swState()));
  // Leave the lesson the way a learner does: ✕, then confirm.
  if (await inLesson()) { await page.click('.lesson-top .icon-btn'); await sleep(300); }
  await page.evaluate(() => [...document.querySelectorAll('dialog button, .dialog button, button')].find((b) => /Chiqish|Ha/.test(b.textContent))?.click());
  await waitLoads(2, 15000);
  console.log('after leaving the lesson: loads:', loads, 'home shown:', await page.evaluate(() => !!document.querySelector('.tab')));
} finally {
  await browser.close();
}
