/* Injected before the app's own code runs, so the Health screen can be drawn
   knowing it is inside the app rather than redrawing a moment later.

   Every call returns a promise: WebKit's reply-handler message channel is
   request/response, so the page awaits HealthKit the same way it would await
   a fetch. */
(() => {
  const post = (call, args) => {
    try {
      return window.webkit.messageHandlers.gabikos.postMessage({ call, args: args || {} });
    } catch (err) {
      return Promise.reject(err);
    }
  };

  window.GabikNative = Object.freeze({
    platform: 'ios',
    version: 1,

    health: Object.freeze({
      /** Is there a Health database on this device at all? */
      available: () => post('health.available').then(r => !!(r && r.available)),
      /** Shows Apple's permission sheet the first time. */
      request: () => post('health.request').then(r => !!(r && r.granted)),
      /** One row per day, already in the shape the app ingests. */
      read: (days) => post('health.read', { days: days || 7 }).then(r => (r && r.samples) || []),
    }),

    haptic: (kind) => post('haptic', { kind: kind || 'light' }).catch(() => {}),
  });

  // Lets CSS and the Health screen tell at a glance where they are running.
  // This runs before the page is parsed, so on the very first tick there may
  // be no <html> yet to mark.
  const mark = () => { if (document.documentElement) document.documentElement.dataset.native = 'ios'; };
  mark();
  if (!document.documentElement) {
    new MutationObserver((_, obs) => { if (document.documentElement) { mark(); obs.disconnect(); } })
      .observe(document, { childList: true, subtree: true });
  }
})();
