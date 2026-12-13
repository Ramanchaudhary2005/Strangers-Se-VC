(() => {
  const badge = document.querySelector('[data-presence]');
  if (!badge) return;
  const label = badge.querySelector('[data-presence-label]');
  let id;
  try {
    id = sessionStorage.getItem('ssvc-presence-id');
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem('ssvc-presence-id', id);
    }
  } catch {
    try { id = crypto.randomUUID(); } catch { return; }
  }
  let pending = false;
  async function heartbeat() {
    if (document.hidden || pending) return;
    pending = true;
    try {
      const response = await fetch('/api/presence', {
        method: 'POST', cache: 'no-store',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({id}),
        signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) throw new Error('Unavailable');
      const {count} = await response.json();
      if (!Number.isSafeInteger(count) || count < 1) throw new Error('Invalid count');
      label.textContent = count.toLocaleString() + (count === 1 ? ' visitor online' : ' visitors online');
      badge.dataset.state = 'live';
    } catch {
      label.textContent = 'Count unavailable';
      badge.dataset.state = 'unavailable';
    } finally { pending = false; }
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) heartbeat();
  });
  heartbeat();
  setInterval(heartbeat, 45_000);
})();
