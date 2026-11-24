// Opt-in TV navigation: token stays in memory, not browser storage.
const targets = { overview: '#overview', charts: '.chart-panel', intelligence: '#events', portfolio: '#broker-panel', sources: '#sources' };
export function startRemoteNavigation() {
  const token = new URLSearchParams(location.hash.slice(1)).get('oracleRemote');
  if (!token || !/^[a-f0-9]{48,128}$/i.test(token)) return;
  history.replaceState(null, '', location.pathname + location.search);
  let revision = null;
  const poll = async () => {
    try {
      const response = await fetch('/api/remote/state', { cache: 'no-store', headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(3000) });
      if (response.status === 401 || response.status === 404) return;
      if (response.ok) {
        const state = await response.json();
        if (revision !== null && state.revision > revision && Object.hasOwn(targets, state.page)) {
          const target = document.querySelector(targets[state.page]);
          if (target && !target.hidden && target.getClientRects().length) target.scrollIntoView({ behavior: 'instant', block: 'start' });
        }
        revision = state.revision;
      }
    } catch { /* Retry transient connectivity failure. */ }
    setTimeout(poll, 350);
  };
  void poll();
}
