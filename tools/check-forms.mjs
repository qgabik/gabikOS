/* ═══════════════════════════════════════════════════════════════
   Does a form save what you typed into it?

   Every form in this app is built from a list of field descriptions and
   read back the same way, which makes a whole form easy to get right and
   one field easy to lose without anybody noticing. One was lost: the
   button that opens "New task" passes a preset — today's date, and the
   project you are filtered to — and that preset was being spread back
   over the answers after the form closed. So the date picker did
   nothing. Every task you made got today, whatever you set it to, from
   every entry point in the app. It looked like it worked.

   This fills every field of every create form with something
   distinctive, saves, and reads the record back out of storage field by
   field. Nothing can be quietly dropped again.

   Needs Playwright, so it is a tool you run rather than a deploy gate:
     node tools/check-forms.mjs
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

let chromium, devices;
try { ({ chromium, devices } = await import('playwright')); }
catch {
  try { ({ chromium, devices } = await import('/opt/node22/lib/node_modules/playwright/index.mjs')); }
  catch {
    console.error('This needs Playwright:  npm i -D playwright');
    process.exit(2);
  }
}

const srv = createServer(async (req, res) => {
  try {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    const file = join(ROOT, rel === '/' ? 'index.html' : rel.replace(/^\//, ''));
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end('not found'); }
});
await new Promise(r => srv.listen(PORT, r));

const problems = [];
const browser = await chromium.launch();
const page = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
page.setDefaultTimeout(12000);
page.on('pageerror', e => problems.push(`page error: ${e.message}`));

await page.goto(`http://localhost:${PORT}/index.html`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#obGo');
await page.click('#obGo');
await page.waitForTimeout(600);

const FUTURE = await page.evaluate(() => {
  const d = new Date(); d.setDate(d.getDate() + 11);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
});

const go = async hash => {
  await page.evaluate(h => { location.hash = h; }, hash);
  await page.waitForTimeout(750);
  await page.evaluate(() => document.querySelectorAll('#toasts .toast').forEach(t => t.remove()));
};

/** Put something distinctive in every field the open form offers. */
const fillAll = (mark, future) => page.evaluate(([m, f]) => {
  const put = {};
  const fire = el => { el.dispatchEvent(new Event('input', { bubbles: true }));
                       el.dispatchEvent(new Event('change', { bubbles: true })); };
  for (const el of document.querySelectorAll('#modal [name]')) {
    const n = el.name;
    if (el.type === 'hidden' || el.type === 'color') continue;   // the swatches own the colour
    if (el.tagName === 'SELECT') {
      const opts = [...el.options].map(o => o.value).filter(v => v !== '');
      if (!opts.length) continue;
      el.value = opts[opts.length - 1];            // never the default
      fire(el); put[n] = el.value;
    } else if (el.type === 'checkbox') { el.checked = !el.checked; fire(el); put[n] = el.checked; }
    else if (el.type === 'date') { el.value = f; fire(el); put[n] = f; }
    else if (el.type === 'time') { el.value = '21:47'; fire(el); put[n] = '21:47'; }
    else if (el.type === 'number' || el.type === 'range') {
      const v = String(Math.min(Number(el.max || 99), Math.max(Number(el.min || 0), 7)));
      el.value = v; fire(el); put[n] = Number(v);
    } else { const v = `${m} ${n}`; el.value = v; fire(el); put[n] = v; }
  }
  return put;
}, [mark, future]);

const FORMS = [
  ['New task', '#/tasks', '[data-new-task]', 'tasks'],
  ['New task, from the dashboard', '#/dashboard', '[data-d="task"]', 'tasks'],
  ['New habit', '#/habits', '[data-new-habit]', 'habits'],
  ['New goal', '#/goals', '[data-new-goal]', 'goals'],
  ['New event', '#/calendar', '[data-new-event]', 'events'],
  ['New transaction', '#/finance?view=history', '[data-new-tx]', 'transactions'],
  ['New workout', '#/health?tab=training', '[data-new-workout]', 'workouts'],
  ['New lesson', '#/school', '[data-new-lesson]', 'lessons'],
];

let checked = 0;
for (const [label, hash, opener, coll] of FORMS) {
  await go(hash);
  const btn = page.locator(opener).first();
  if (!(await btn.count())) { problems.push(`${label}: no ${opener} to open it with`); continue; }
  await btn.tap();
  await page.waitForTimeout(800);
  if (!(await page.evaluate(() => !document.querySelector('#modal').hidden))) {
    problems.push(`${label}: the form did not open`); continue;
  }
  const mark = 'ZZ' + Math.random().toString(36).slice(2, 6);
  const put = await fillAll(mark, FUTURE);
  await page.waitForTimeout(250);
  await page.tap('.modal__foot .btn--primary');
  await page.waitForTimeout(900);

  const rec = await page.evaluate(([c, m]) => {
    const s = JSON.parse(localStorage.getItem('gabikos:v1'));
    const rows = Array.isArray(s[c]) ? s[c] : Object.values(s[c] || {}).flat();
    return rows.find(r => JSON.stringify(r).includes(m)) || rows[0] || null;
  }, [coll, mark]);
  if (!rec) { problems.push(`${label}: nothing landed in ${coll}`); continue; }

  for (const [k, want] of Object.entries(put)) {
    if (k === 'subject') continue;                   // the lesson form turns this into a subjectId
    const got = rec[k];
    const same = typeof want === 'boolean' ? !!got === want
      : typeof want === 'number' ? Number(got) === want
      : String(got ?? '').includes(String(want));
    if (!same) problems.push(`${label}: "${k}" was typed as ${JSON.stringify(want)} and stored as ${JSON.stringify(got)}`);
    checked++;
  }
}

await browser.close();
await new Promise(r => srv.close(r));

if (problems.length) {
  console.error('Forms that lose what you type:\n' + problems.map(p => '  ✗ ' + p).join('\n'));
  process.exit(1);
}
console.log(`✓ ${FORMS.length} forms, ${checked} fields — everything typed came back out`);
