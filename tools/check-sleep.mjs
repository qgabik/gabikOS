/* ═══════════════════════════════════════════════════════════════
   The sleep algorithm, checked without an iPhone.

   HealthBridge.sleepByMorning is the most intricate code in the app and
   the only part no other check can reach: the Simulator has no Health
   database, so the build can prove the app launches but never that a
   night adds up. This mirrors the Swift, case for case, and runs it on
   data shaped the way Health actually hands it over.

   It is a mirror, not the real thing — it cannot catch a mistake made in
   the Swift alone. What it does is pin down what the Swift is supposed to
   do, which is how the double-counting below was found in the first place:
   a Watch and a sleep app both recording the same night were added
   together, and a normal night came out at fifteen hours.

   HealthKit category values, which is what the Swift matches on because
   Apple renamed the enum cases in iOS 16 but not the numbers:
     0 in bed · 1 asleep · 2 awake · 3 core · 4 deep · 5 REM

   Usage:  node tools/check-sleep.mjs
   ═══════════════════════════════════════════════════════════════ */

const ASLEEP = new Set([1, 3, 4, 5]);
const THREE_HOURS = 3 * 3600 * 1000;

const at = iso => new Date(`${iso}:00Z`).getTime();
const hhmm = ms => new Date(ms).toISOString().slice(11, 16);
const day = ms => new Date(ms).toISOString().slice(0, 10);

/** The port. Reads [value, start, end]; returns { 'YYYY-MM-DD': {bed, wake, minutes} }. */
function sleepByMorning(samples) {
  const asleep = samples.filter(([v]) => ASLEEP.has(v)).sort((a, b) => a[1] - b[1]);

  // Blocks, split on a gap of more than three hours, measured against the
  // furthest point slept to so far rather than the previous sample's end:
  // samples from two sources overlap, and one lying wholly inside another
  // must not read as a gap.
  const blocks = [];
  let reach = -Infinity;
  for (const s of asleep) {
    if (blocks.length && s[1] - reach <= THREE_HOURS) {
      blocks[blocks.length - 1].push(s);
      reach = Math.max(reach, s[2]);
    } else {
      blocks.push([s]);
      reach = s[2];
    }
  }

  const best = {};
  for (const block of blocks) {
    // Merge before measuring, or an overlap is counted twice.
    const merged = [];
    for (const [, start, end] of block) {
      const last = merged[merged.length - 1];
      if (last && start <= last[1]) last[1] = Math.max(last[1], end);
      else merged.push([start, end]);
    }
    const minutes = Math.trunc(merged.reduce((n, [s, e]) => n + (e - s), 0) / 60000);
    if (minutes <= 0) continue;
    const bed = merged[0][0], wake = merged[merged.length - 1][1];
    const key = day(wake);
    if (best[key] && best[key].minutes >= minutes) continue;
    best[key] = { bed, wake, minutes };
  }
  return best;
}

/* ─── A night as a Watch records it: stages, with a short wake in the middle ─── */
const NIGHT = [
  [3, at('2026-12-01T23:12'), at('2026-12-02T00:40')],   // core
  [4, at('2026-12-02T00:40'), at('2026-12-02T01:25')],   // deep
  [5, at('2026-12-02T01:25'), at('2026-12-02T02:10')],   // REM
  [2, at('2026-12-02T02:10'), at('2026-12-02T02:22')],   // awake — not sleep
  [3, at('2026-12-02T02:22'), at('2026-12-02T04:50')],   // core
  [5, at('2026-12-02T04:50'), at('2026-12-02T05:30')],   // REM
  [3, at('2026-12-02T05:30'), at('2026-12-02T06:48')],   // core
];

const CASES = [
  { what: 'stages, with twelve minutes awake in the middle',
    samples: NIGHT,
    want: { on: '2026-12-02', bed: '23:12', wake: '06:48', minutes: 444 } },

  { what: 'a forty-minute nap the same afternoon does not replace the night',
    samples: [...NIGHT, [1, at('2026-12-02T14:00'), at('2026-12-02T14:40')]],
    want: { on: '2026-12-02', bed: '23:12', wake: '06:48', minutes: 444 } },

  { what: 'an hour in bed reading is not an hour asleep',
    samples: [[0, at('2026-12-02T22:00'), at('2026-12-02T23:00')],
              [1, at('2026-12-02T23:00'), at('2026-12-03T06:00')]],
    want: { on: '2026-12-03', bed: '23:00', wake: '06:00', minutes: 420 } },

  { what: 'the same night recorded by two apps is still one night',
    samples: [...NIGHT, [1, at('2026-12-01T23:10'), at('2026-12-02T06:50')]],
    want: { on: '2026-12-02', bed: '23:10', wake: '06:50', minutes: 460 } },

  { what: 'a sample lying wholly inside another',
    samples: [[1, at('2026-12-02T23:00'), at('2026-12-03T07:00')],
              [4, at('2026-12-03T01:00'), at('2026-12-03T02:00')],
              [5, at('2026-12-03T02:30'), at('2026-12-03T03:00')]],
    want: { on: '2026-12-03', bed: '23:00', wake: '07:00', minutes: 480 } },

  { what: 'two naps and no night at all: the longer one wins',
    samples: [[1, at('2026-12-03T13:00'), at('2026-12-03T13:25')],
              [1, at('2026-12-03T17:00'), at('2026-12-03T18:10')]],
    want: { on: '2026-12-03', bed: '17:00', wake: '18:10', minutes: 70 } },

  { what: 'a night either side of a day off counts as two',
    samples: [[1, at('2026-12-01T23:00'), at('2026-12-02T07:00')],
              [1, at('2026-12-02T23:30'), at('2026-12-03T06:30')]],
    want: { on: '2026-12-03', bed: '23:30', wake: '06:30', minutes: 420 } },

  { what: 'nothing recorded at all',
    samples: [[2, at('2026-12-02T03:00'), at('2026-12-02T03:20')]],
    want: null },
];

const problems = [];
for (const { what, samples, want } of CASES) {
  const got = sleepByMorning(samples);
  if (want === null) {
    if (Object.keys(got).length) problems.push(`${what}: expected no night, got ${JSON.stringify(Object.keys(got))}`);
    else console.log(`  ok   ${what}`);
    continue;
  }
  const night = got[want.on];
  if (!night) {
    problems.push(`${what}: nothing filed under ${want.on}, only ${JSON.stringify(Object.keys(got))}`);
    continue;
  }
  const had = { bed: hhmm(night.bed), wake: hhmm(night.wake), minutes: night.minutes };
  const wanted = { bed: want.bed, wake: want.wake, minutes: want.minutes };
  if (JSON.stringify(had) !== JSON.stringify(wanted)) {
    problems.push(`${what}: expected ${wanted.bed}→${wanted.wake} ${wanted.minutes}min, `
      + `got ${had.bed}→${had.wake} ${had.minutes}min`);
    continue;
  }
  const h = Math.floor(night.minutes / 60), m = String(night.minutes % 60).padStart(2, '0');
  console.log(`  ok   ${what}\n       ${want.on}  ${had.bed} → ${had.wake}  ${h}h ${m}m`);
}

if (problems.length) {
  console.error(`\n✗ ${problems.length} wrong`);
  for (const p of problems) console.error(`  · ${p}`);
  process.exit(1);
}
console.log(`\n✓ ${CASES.length} nights add up the way the app says they should`);
