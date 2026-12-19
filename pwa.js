/* Like Crown, keep updates separate from gameplay. No forced refresh. */
(() => {
  if (!('serviceWorker' in navigator))return;
  const bar = document.createElement('div');
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  bar.id = 'loc-update-notice';
  bar.style.cssText = 'position:fixed;z-index:100;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 8px);transform:translateX(-50%);width:max-content;max-width:90vw;background:#292929;color:#d4e57d;border:1px solid #787878;border-radius:4px;padding:7px 11px;font:12px/1.35 "Courier New",monospace;text-align:center;text-transform:none;pointer-events:none;display:none';
  document.body.appendChild(bar);
  let hideTimer, checking = false, registration, updateShown = false, updateChecking = false;
  function show(message, ms = 0) {
    clearTimeout(hideTimer);
    bar.textContent = message;
    bar.style.display = 'block';
    if (ms)hideTimer = setTimeout(() => bar.style.display = 'none', ms);
  }
  function updateNotice() {
    updateShown = true;
    show('Update ready. Close and reopen Lords of Conquest when you finish playing.', 7000);
  }
  function verify(worker) {
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timeout = setTimeout(() => {
        channel.port1.close();
        reject(Error('Offline check timed out'));
      }, 15000);
      channel.port1.onmessage = e => {
        clearTimeout(timeout);
        channel.port1.close();
        resolve(e.data);
      };
      try {
        worker.postMessage({type: 'LOC_OFFLINE_STATUS'}, [channel.port2]);
      } catch (e) {
        clearTimeout(timeout);
        channel.port1.close();
        reject(e);
      }
    });
  }
  async function check() {
    if (registration?.waiting) {
      updateNotice();
      return;
    }
    if (checking || !registration?.active)return;
    checking = true;
    try {
      const result = await verify(registration.active);
      if (registration.waiting) {
        updateNotice();
        return;
      }
      if (result.ready) {
        let prior = null;
        try {
          prior = localStorage.getItem('loc.offlineReady');
          localStorage.setItem('loc.offlineReady', result.version);
        } catch{}
        if (!updateShown && (prior !== result.version || bar.textContent === 'Preparing offline play…'))show('Ready for offline play', 6500);
        if (navigator.storage?.persist)navigator.storage.persist().catch(() => {});
      } else if (!updateShown)show('Offline files incomplete. Reconnect and reopen Lords of Conquest.');
    } catch{
      // The pre-notice worker has no status endpoint; don't mistake it for broken offline files.
      if (registration?.waiting)updateNotice();
      else if (!navigator.serviceWorker.controller && !updateShown)show('Offline check failed. Reconnect and reopen Lords of Conquest.');
    } finally {
      checking = false;
    }
  }
  function watch(worker) {
    if (!worker)return;
    const state = () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller)updateNotice();
      if (worker.state === 'activated')check();
      if (worker.state === 'redundant' && !registration?.active)show('Offline setup failed. Reconnect and reopen Lords of Conquest.');
    };
    worker.addEventListener('statechange', state);
    state();
  }
  async function lookForUpdate() {
    if (!registration || !navigator.onLine || updateChecking)return;
    updateChecking = true;
    try {
      await registration.update();
      if (registration.waiting)updateNotice();
    } catch{} finally {
      updateChecking = false;
    }
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => check());
  if (!navigator.serviceWorker.controller)show('Preparing offline play…');
  navigator.serviceWorker.register('./sw.js', {scope: './', updateViaCache: 'none'}).then(reg => {
    registration = reg;
    watch(reg.installing);
    watch(reg.waiting);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    navigator.serviceWorker.ready.then(() => check());
    if (reg.active)check();
    lookForUpdate();
    window.addEventListener('online', () => {
      lookForUpdate();
      check();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        if (reg.waiting)updateNotice();
        lookForUpdate();
      }
    });
  }).catch(() => show('Offline setup unavailable. Reconnect and reopen Lords of Conquest.'));
})();
