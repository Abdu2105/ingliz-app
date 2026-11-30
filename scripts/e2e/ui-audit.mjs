/**
 * Quick UI audit of a deployed or previewed build at 360×800: for each main screen, in light and
 * dark and at 200% text size, lists unnamed controls, horizontal overflow, tap targets under 44 px
 * and text with contrast below WCAG AA. Usage: node scripts/e2e/ui-audit.mjs <url>
 */
import puppeteer from 'puppeteer-core';

const url = process.argv[2] ?? 'http://localhost:4173/ingliz-app/';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Runs in the page. */
const AUDIT = () => {
  const lum = (rgb) => {
    const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const parse = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
  const bgOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c.slice(0, 3);
    }
    return parse(getComputedStyle(document.body).backgroundColor).slice(0, 3);
  };
  const visible = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const label = (e) => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || '').trim();
  const desc = (e) => `${e.tagName.toLowerCase()}${e.className ? '.' + String(e.className).split(' ')[0] : ''} "${label(e).slice(0, 30)}"`;
  const controls = [...document.querySelectorAll('button, a[href], input, select, textarea, [role=button], [tabindex]')].filter(visible);
  const unnamed = controls.filter((e) => !label(e) && !(e.labels && e.labels.length) && !e.getAttribute('aria-labelledby') && !e.getAttribute('placeholder')).map(desc);
  const small = controls.filter((e) => { const r = e.getBoundingClientRect(); return e.tagName !== 'INPUT' || e.type !== 'hidden' ? r.height < 44 || r.width < 44 : false; })
    .filter((e) => !e.closest('p, li') ).map((e) => `${desc(e)} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`);
  const lowContrast = [];
  for (const e of document.querySelectorAll('body *')) {
    if (!visible(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(e);
    const fg = parse(cs.color).slice(0, 3);
    const bg = bgOf(e);
    const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    const ratio = (a + 0.05) / (b + 0.05);
    const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) lowContrast.push(`${desc(e)} ${ratio.toFixed(2)}`);
  }
  const tiny = [...document.querySelectorAll('body *')].filter((e) => visible(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 14).map(desc);
  return { overflowX: document.documentElement.scrollWidth - window.innerWidth, unnamed, small: [...new Set(small)].slice(0, 12), lowContrast: [...new Set(lowContrast)].slice(0, 12), tiny: [...new Set(tiny)].slice(0, 8) };
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const report = {};
try {
  for (const theme of ['light', 'dark']) {
    for (const scale of [1, 2]) {
      const ctx = await browser.createBrowserContext();
      const page = await ctx.newPage();
      await page.setViewport({ width: 360, height: 800, isMobile: true, hasTouch: true });
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
      // 200% text: double the app's own 18 px base (html and body set it).
      if (scale !== 1) await page.evaluateOnNewDocument((s) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = `${18 * s}px`; document.body.style.fontSize = `${18 * s}px`; }); }, scale);
      const click = async (text, sel = 'button') => {
        const ok = await page.evaluate((t, s) => { const b = [...document.querySelectorAll(s)].find((x) => x.textContent.includes(t)); b?.click(); return !!b; }, text, sel);
        await sleep(300);
        return ok;
      };
      const audit = async (name) => { report[`${theme} ×${scale} ${name}`] = await page.evaluate(AUDIT); };
      await page.goto(url, { waitUntil: 'networkidle0' });
      await audit('onboarding-1');
      await page.type('#ob-name', 'Ali'); await click('Keyingi');
      await audit('onboarding-goal');
      await click('Keyingi'); await audit('onboarding-voice');
      await click('Eshitdim'); await audit('onboarding-install');
      if (!(await click('Boshladik'))) await click('Keyinroq');
      await audit('home');
      for (const tab of ['Lugʻat', 'Grammatika', 'Profil']) { await click(tab, '.tab'); await audit(tab); }
      await click('Sozlamalar'); await audit('settings');
      await page.goBack().catch(() => {}); await sleep(200);
      await click('Uy', '.tab'); await click('Boshlash'); await sleep(500); await audit('lesson-first-step');
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
const clean = Object.fromEntries(Object.entries(report).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([, x]) => (Array.isArray(x) ? x.length : x > 0)))]).filter(([, v]) => Object.keys(v).length));
console.log(JSON.stringify(clean, null, 1));
console.log(`screens audited: ${Object.keys(report).length}, with findings: ${Object.keys(clean).length}`);
