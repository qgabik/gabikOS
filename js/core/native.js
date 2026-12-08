/* ═══════════════════════════════════════════════════════════════
   GabikOS — the bits that only exist inside the iOS app

   Safari gives a web page no access to HealthKit whatsoever, which is why
   the web version has to go the long way round: a Shortcut you assemble by
   hand, a key, a URL, and a tap every morning. Inside the app there is a
   native bridge behind the page, and Health is simply readable.

   Everything here degrades to nothing on the web. `isNative()` is false in
   Safari, on the desktop and on the claude.ai copy, and every screen keeps
   the behaviour it already had.
   ═══════════════════════════════════════════════════════════════ */

const bridge = () => (typeof window !== 'undefined' ? window.GabikNative : null) || null;

/** Running inside the sideloaded app, rather than in a browser. */
export const isNative = () => !!bridge();

/** Which app — for now there is only the one. */
export const nativePlatform = () => bridge()?.platform || '';

/**
 * Is there a Health database here at all? False on an iPad without Health,
 * and false if the entitlement did not survive signing — a free Apple ID
 * may not be allowed to grant HealthKit, and the app has to cope rather
 * than insist.
 */
export async function healthAvailable() {
  try { return await bridge()?.health?.available?.() ?? false; }
  catch { return false; }
}

/** Shows Apple's own permission sheet the first time it is called. */
export async function healthRequest() {
  try { return await bridge()?.health?.request?.() ?? false; }
  catch { return false; }
}

/**
 * One row per day, already shaped the way normalizeSample() reads them:
 * date, steps, sleepMinutes, bedtime, wake, restingHr, weight,
 * activeEnergy, exerciseMinutes.
 */
export async function healthRead(days = 7) {
  try { return await bridge()?.health?.read?.(days) ?? []; }
  catch { return []; }
}

/**
 * Tell the app which theme is showing. Inside the app the status bar sits on
 * top of the page rather than above it, so it has to be told whether it is
 * drawing on something light or dark — otherwise the clock is white on white
 * the moment Daylight or Paper is chosen. Nothing happens in a browser, where
 * the `theme-color` meta tag does the same job.
 */
export function setNativeTheme(mode, color) {
  try { bridge()?.theme?.(mode, color); } catch { /* not here, never mind */ }
}

/** A tap that answers. Silently nothing on the web. */
export function haptic(kind = 'light') {
  try { bridge()?.haptic?.(kind); } catch { /* not here, never mind */ }
}
