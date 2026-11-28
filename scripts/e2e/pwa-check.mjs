/**
 * Checks a deployed (or previewed) URL: Chrome's installability errors, and that the app
 * loads with the network offline after one visit. Usage: node scripts/e2e/pwa-check.mjs <url>
 */
import puppeteer from 'puppeteer-core';

const url = process.argv[2] ?? 'http://localhost:4173/ingliz-app/';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
await page.goto(url, { waitUntil: 'networkidle0' });
// Wait for the service worker to take control and finish precaching.
const sw = await page.evaluate(async () => {
  const timeout = (ms) => new Promise((r) => setTimeout(r, ms));
  const reg = await Promise.race([navigator.serviceWorker.ready, timeout(15000)]);
  if (!navigator.serviceWorker.controller) await Promise.race([new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true })), timeout(15000)]);
  return { registered: !!reg, controlled: !!navigator.serviceWorker.controller };
});
console.log('service worker:', JSON.stringify(sw));
await new Promise((r) => setTimeout(r, 1500));
const cdp = await page.createCDPSession();
const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
const manifest = await cdp.send('Page.getAppManifest');
const cached = await page.evaluate(async () => {
  const names = await caches.keys();
  let n = 0;
  const data = [];
  for (const name of names) {
    for (const req of await (await caches.open(name)).keys()) {
      n++;
      if (req.url.endsWith('.json')) data.push(req.url.split('/').pop());
    }
  }
  return { n, data };
});

await page.setOfflineMode(true);
await page.reload({ waitUntil: 'networkidle0' });
await new Promise((r) => setTimeout(r, 1000));
const offline = await page.evaluate(() => ({
  ok: !!window.inglizcha && window.inglizcha.course.units.length > 0,
  text: document.body.innerText.slice(0, 80).replace(/\s+/g, ' '),
}));
console.log(JSON.stringify({ url, installabilityErrors, manifestErrors: manifest.errors, precached: cached.n, dataFiles: cached.data, offline }, null, 2));
await browser.close();
if (installabilityErrors.length || !offline.ok) process.exitCode = 1;
