/* ═══════════════════════════════════════════════════════════════
   What only the iPhone app does, checked without an iPhone.

   1. Does the app keep clear of the notch and the home indicator?
      The app hands the page the entire screen — status bar, sensor
      housing and all — on the understanding that the stylesheet stays
      out of the way. The rules that do that were written for a site
      installed to the home screen, and a web view does not report
      itself as one: display-mode is always "browser" in there, with no
      API to change it. So they have to be aimed at the app as well, and
      if that aim ever slips the header sits under the clock.

      A desktop browser reports every safe-area inset as 0px, so the
      real values can never be seen here. The stylesheet is therefore
      served with the insets swapped for a variable holding an iPhone's
      actual numbers, which makes both the cascade and the width
      scoping measurable: a rule that is not applying reads as 0.

   2. Does the app get told which theme is showing?
      The status bar is drawn on top of the page, not above it, so the app
      has to be told whether it is sitting on something light or dark. Get
      that wrong and the clock is white on white the moment one of the two
      light themes is picked. Checked on boot and across a theme change.

   3. Does the Health screen tell the truth when iOS says no?
      Whether a free Apple ID may grant the HealthKit entitlement is the one
      thing about this app that cannot be settled without a phone. So the
      path where iOS refuses matters as much as the one where it agrees: it
      must not claim to be connected, and it must not send you looking in
      Health's own settings for a permission the app was never allowed to
      ask for.

   4. Do the taps reach the bridge?
      Inside the app a toast is also felt. This stands a stub in for
      window.GabikNative and checks that checking a task off and
      completing a habit each send exactly one tap — and that a browser
      with no bridge at all is untouched and silent.

   Usage:  node tools/check-native.mjs
   ═══════════════════════════════════════════════════════════════ */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const PORT = 8349;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

// An iPhone 15's real insets, portrait.
const SA_TOP = 59, SA_BOTTOM = 34;

let chromium;
try { ({ chromium } = await import('playwright')); }
catch {
  try { ({ chromium } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
  catch {
    console.error('This needs Playwright:  npm i -D playwright');
    process.exit(2);
  }
}

const srv = createServer(async (req, res) => {
  try {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    const file = join(ROOT, rel === '/' ? 'index.html' : rel.replace(/^\//, ''));
    if (file.endsWith('shell.css')) {
      const css = (await readFile(file, 'utf8'))
        .replaceAll('env(safe-area-inset-top,0px)', 'var(--sa-top)')
        .replaceAll('env(safe-area-inset-bottom,0px)', 'var(--sa-bottom)');
      res.writeHead(200, { 'content-type': 'text/css' });
      return res.end(`:root{--sa-top:${SA_TOP}px;--sa-bottom:${SA_BOTTOM}px}\n${css}`);
    }
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise(r => srv.listen(PORT, r));
const URL_ = `http://localhost:${PORT}/index.html`;

const browser = await chromium.launch();
const problems = [];
const errors = [];

/** A context that looks like the app, or like a plain browser tab. */
async function open({ native, width, height, seed }) {
  const ctx = await browser.newContext({
    viewport: { width, height }, isMobile: width <= 1000, hasTouch: width <= 1000,
  });
  await ctx.addInitScript(([seeded]) => {
    localStorage.setItem('gabikos:v1', seeded);
  }, [seed || JSON.stringify({ profile: { name: 'Gabik', onboarded: true } })]);
  if (native) {
    // Precisely what ios/GabikOS/Resources/bridge.js does, at the same moment.
    await ctx.addInitScript(() => {
      window.__taps = [];
      window.__themes = [];
      window.__health = window.__health || 'refused';
      window.GabikNative = Object.freeze({
        platform: 'ios', version: 1,
        health: Object.freeze({
          available: () => Promise.resolve(window.__health !== 'absent'),
          request: () => Promise.resolve(window.__health === 'granted'),
          read: () => Promise.resolve([]),
        }),
        haptic: (kind) => { window.__taps.push(kind); return Promise.resolve(); },
        theme: (mode, color) => { window.__themes.push(`${mode} ${color}`); return Promise.resolve(); },
      });
      const mark = () => { if (document.documentElement) document.documentElement.dataset.native = 'ios'; };
      mark();
      if (!document.documentElement) {
        new MutationObserver((_, o) => { if (document.documentElement) { mark(); o.disconnect(); } })
          .observe(document, { childList: true, subtree: true });
      }
    });
  }
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push(`${native ? 'in the app' : 'in a browser'}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') errors.push(`${native ? 'in the app' : 'in a browser'}: ${m.text()}`); });
  return { ctx, page };
}

const padding = page => page.evaluate(() => {
  const px = (sel, prop) => {
    const el = document.querySelector(sel);
    return el ? getComputedStyle(el)[prop] : null;
  };
  return { top: px('.topbar', 'paddingTop'), tab: px('.tabbar', 'paddingBottom'), view: px('.view', 'paddingBottom') };
});

/* ─── 1. the notch ─── */
const want = (what, got, expected) => {
  if (got !== expected) problems.push(`${what}: expected ${expected}, got ${got}`);
};

{
  const web = await open({ native: false, width: 390, height: 844 });
  await web.page.goto(URL_, { waitUntil: 'load' });
  await web.page.waitForTimeout(1200);
  const inBrowser = await padding(web.page);

  const app = await open({ native: true, width: 390, height: 844 });
  await app.page.goto(URL_, { waitUntil: 'load' });
  await app.page.waitForTimeout(1200);
  const inApp = await padding(app.page);

  const wide = await open({ native: true, width: 1200, height: 900 });
  await wide.page.goto(URL_, { waitUntil: 'load' });
  await wide.page.waitForTimeout(1200);
  const onTablet = await padding(wide.page);

  want('a browser tab must not gain top padding', inBrowser.top, '0px');
  want('the app must clear the status bar', inApp.top, `${SA_TOP}px`);
  want('the app must clear the home indicator', inApp.tab, `${SA_BOTTOM + 2}px`);
  want('a phone in the app keeps its own bottom padding', inApp.view, inBrowser.view);
  want('a wide layout keeps the wide bottom padding', onTablet.view, `${90 + SA_BOTTOM}px`);

  console.log(`  notch     browser top=${inBrowser.top}  ·  app top=${inApp.top} bottom=${inApp.tab}  ·  wide bottom=${onTablet.view}`);
  await web.ctx.close(); await app.ctx.close(); await wide.ctx.close();
}

/* ─── 2. the theme ─── */
{
  const app = await open({ native: true, width: 390, height: 844 });
  await app.page.goto(URL_, { waitUntil: 'load' });
  await app.page.waitForTimeout(1500);
  const onBoot = await app.page.evaluate(() => window.__themes.slice());
  if (!onBoot.length) problems.push('the app is never told which theme is showing');

  // Switching to a light theme has to reach the app, or the status bar stays
  // white-on-white until the next launch.
  const after = await app.page.evaluate(async () => {
    window.__themes.length = 0;
    const { setTheme } = await import('./js/core/theme.js');
    setTheme('daylight');
    return window.__themes.slice();
  });
  if (!after.some(t => t.startsWith('light '))) {
    problems.push(`switching to a light theme should tell the app so, it said ${JSON.stringify(after)}`);
  }
  const meta = await app.page.evaluate(() => document.querySelector('meta[name=theme-color]')?.content);
  if (after[0] && !after[0].endsWith(meta)) {
    problems.push(`the colour the app was told (${after[0]}) is not the page's own theme-color (${meta})`);
  }

  console.log(`  theme     on boot ${JSON.stringify(onBoot[0] || null)}  ·  after switching ${JSON.stringify(after[0] || null)}`);
  await app.ctx.close();
}

/* ─── 3. Health, when iOS refuses ─── */
{
  for (const [outcome, expect] of [
    ['refused', /would not let the app ask/i],
    ['absent',  /no Health data/i],
    ['granted', /connected/i],
  ]) {
    const app = await open({ native: true, width: 390, height: 844 });
    await app.ctx.addInitScript(([o]) => { window.__health = o; }, [outcome]);
    await app.page.goto(`${URL_}#/health`, { waitUntil: 'load' });
    await app.page.waitForTimeout(1500);
    const said = await app.page.evaluate(async (o) => {
      window.__health = o;                                  // the page is already up
      const { connectNativeHealth } = await import('./js/apps/health.js');
      await connectNativeHealth();
      await new Promise(r => setTimeout(r, 400));
      return {
        toast: [...document.querySelectorAll('.toast')].map(n => n.innerText).join(' | '),
        // Where the app itself looks: setSetting('health.linked') splits on the
        // dot, so the flag lives at settings().health.linked and reading it as
        // a flat key returns null for every outcome — a check that cannot fail.
        linked: (await import('./js/core/store.js')).settings().health?.linked ?? null,
      };
    }, outcome);

    if (!expect.test(said.toast)) {
      problems.push(`Health "${outcome}": expected something matching ${expect}, said ${JSON.stringify(said.toast)}`);
    } else if (outcome !== 'granted' && said.linked === true) {
      problems.push(`Health "${outcome}": claimed to be connected when it is not`);
    } else if (outcome === 'granted' && said.linked !== true) {
      problems.push(`Health "granted": did not record the connection (linked=${said.linked}), `
        + 'so the refusal cases above prove nothing');
    } else {
      console.log(`  health    iOS ${outcome.padEnd(8)} -> ${JSON.stringify(said.toast.slice(0, 64))} linked=${said.linked}`);
    }
    await app.ctx.close();
  }
}

/* ─── 4. the taps ─── */
{
  const seed = JSON.stringify({
    profile: { name: 'Gabik', tagline: '', onboarded: true },
    tasks: [{ id: 't1', title: 'Tap me', done: false, priority: 2, due: new Date().toISOString().slice(0, 10) }],
    habits: [{ id: 'h1', name: 'Water', target: 1, schedule: 'daily', created: new Date().toISOString().slice(0, 10) }],
    habitLogs: [],
  });
  const app = await open({ native: true, width: 390, height: 844, seed });
  const taps = () => app.page.evaluate(() => window.__taps.splice(0));

  await app.page.goto(`${URL_}#/tasks`, { waitUntil: 'load' });
  await app.page.waitForTimeout(1500);
  await taps();                                        // ignore anything from boot
  await app.page.locator('[data-toggle]').first().click();
  await app.page.waitForTimeout(500);
  const onTask = await taps();
  if (onTask.join() !== 'success') problems.push(`checking a task off should send one success tap, sent ${JSON.stringify(onTask)}`);

  await app.page.goto(`${URL_}#/habits`, { waitUntil: 'load' });
  await app.page.waitForTimeout(1200);
  await taps();
  await app.page.locator('[data-bump]').first().click();
  await app.page.waitForTimeout(500);
  const onHabit = await taps();
  if (onHabit.join() !== 'success') problems.push(`completing a habit should send one success tap, sent ${JSON.stringify(onHabit)}`);

  console.log(`  taps      task ${JSON.stringify(onTask)}  ·  habit ${JSON.stringify(onHabit)}`);
  await app.ctx.close();

  // And the same gestures in a browser, where there is no bridge to call.
  const web = await open({ native: false, width: 390, height: 844, seed });
  await web.page.goto(`${URL_}#/tasks`, { waitUntil: 'load' });
  await web.page.waitForTimeout(1500);
  await web.page.locator('[data-toggle]').first().click();
  await web.page.waitForTimeout(500);
  await web.ctx.close();
}

await browser.close();
srv.close();

for (const e of errors) problems.push(`threw — ${e}`);
if (problems.length) {
  console.error(`\n✗ ${problems.length} problem${problems.length > 1 ? 's' : ''}`);
  for (const p of problems) console.error(`  · ${p}`);
  process.exit(1);
}
console.log('\n✓ the app clears the notch and the home indicator, the taps reach the bridge, and a browser is untouched');
