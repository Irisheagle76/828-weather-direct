export function startAssessmentRefresh({ fetcher = fetch, onData, onError, schedule = setTimeout, cancel = clearTimeout, visibility = globalThis.document } = {}) {
  let timer, stopped = false, running = false, lastCheck = 0, controller;
  async function refresh() {
    if (stopped || running) return;
    cancel(timer);
    running = true;
    controller = new AbortController();
    const timeout = schedule(() => controller.abort(), 45000);
    let delay = 5 * 60000;
    try {
      const response = await fetcher('/api/router?route=awpi/current', { cache: 'no-store', signal: controller.signal });
      const data = await response.json();
      if (!data?.status) throw new Error('Invalid assessment');
      if (!stopped) onData(data);
      if (data.refreshing) delay = 20000;
      else if (data.status === 'unavailable' || data.refreshError) delay = 60000;
    } catch (error) {
      delay = 60000;
      if (!stopped) onError(error);
    } finally {
      cancel(timeout); running = false; lastCheck = Date.now();
      if (!stopped) timer = schedule(refresh, delay);
    }
  }
  const visible = () => { if (!visibility.hidden && Date.now() - lastCheck >= 60000) refresh(); };
  visibility?.addEventListener('visibilitychange', visible);
  refresh();
  return { refresh, stop() { stopped=true;cancel(timer);controller?.abort();visibility?.removeEventListener('visibilitychange',visible); } };
}
