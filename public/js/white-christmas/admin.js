import { DESIGN_REVISION } from './presentation.js';
import { OUTLOOKS, RATINGS, CONFIDENCE, TRENDS, INGREDIENTS, TRACKER_URL, timestamp, escapeXml as esc } from './model.js';
import { renderTracker } from './tracker.js';
const form = document.querySelector('#editor'), status = document.querySelector('#status');
let state;
document.querySelector('#controls').innerHTML = `<label>Christmas year<input name="year" type="number" min="2026" max="2100" value="2026" required></label><label>Location<input name="location" maxlength="80" value="Asheville, NC" required></label>` + [['overallOutlook', 'Overall Outlook', OUTLOOKS], ...INGREDIENTS.map(([key, label]) => [key, label, RATINGS]), ['confidence', 'Forecast Confidence', CONFIDENCE], ['trend', 'Outlook Trend', TRENDS]].map(([key, label, values]) => `<label>${label}<select name="${key}" required><option value="">Choose…</option>${values.map(v => `<option>${v}</option>`).join('')}</select></label>`).join('');
function values() { const value = Object.fromEntries(new FormData(form)); value.year = Number(value.year); return value; }
function preview() {
  const data = values();
  renderTracker(document.querySelector('#preview'), data.overallOutlook ? data : null, { draft: true });
}
async function api(options) {
  const response = await fetch('/api/white-christmas/admin', { cache: 'no-store', ...options });
  if (response.status === 401) { location.href = '/admin/login.html?next=/admin/white-christmas/'; throw new Error('Sign in to continue.'); }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to save.');
  return data;
}
function publicationStatus() {
  document.querySelector('#last-published').textContent = `Last published: ${timestamp(state.published?.publishedAt)}`;
  document.querySelector('#export').disabled = !state.published;
}
async function load() {
  state = await api();
  const draft = state.draft || state.published;
  if (draft) for (const [key, value] of Object.entries(draft)) if (form.elements.namedItem(key)) form.elements.namedItem(key).value = value;
  document.querySelector('#fields').disabled = false;
  document.querySelector('#history').innerHTML = state.history?.length ? `<ol>${state.history.map(r => `<li><details><summary>${esc(timestamp(r.publishedAt))} — ${esc(r.overallOutlook)} (v${r.version})</summary><p>${INGREDIENTS.map(([key, label]) => `${label}: ${esc(r[key])}`).join(' · ')}</p><p>Confidence: ${esc(r.confidence)} · Trend: ${esc(r.trend)}</p><p>${esc(r.assessment)}</p><a href="/api/white-christmas/gauge.png?v=${r.version}" target="_blank" rel="noopener">View this version’s PNG</a></details></li>`).join('')}</ol>` : '<p>No published updates.</p>';
  publicationStatus(); preview(); status.textContent = 'Ready. Draft changes do not affect the public forecast.';
}
async function save(action) {
  if (!form.reportValidity()) return;
  const forecast = values();
  document.querySelector('#fields').disabled = true;
  status.textContent = action === 'publish' ? 'Rendering and publishing…' : 'Saving private draft…';
  try {
    state = await api({ method: 'POST', headers: { 'Content-Type': 'application/json', 'X-White-Christmas-Editor': '1' }, body: JSON.stringify({ action, revision: state.revision, forecast }) });
    await load(); status.textContent = action === 'publish' ? `Published version ${state.version}. Website and PNG are ready.` : 'Draft saved privately.';
  } catch (error) { status.textContent = error.message; }
  finally { document.querySelector('#fields').disabled = false; }
}
form.addEventListener('input', preview);
form.addEventListener('submit', event => { event.preventDefault(); save('publish'); });
document.querySelector('#save-draft').addEventListener('click', () => save('draft'));
document.querySelector('#copy-url').addEventListener('click', async () => { try { await navigator.clipboard.writeText(TRACKER_URL); status.textContent = 'Tracker URL copied.'; } catch { status.textContent = TRACKER_URL; } });
document.querySelector('#export').addEventListener('click', async () => {
  try {
    const version = state.published.version;
    const response = await fetch(`/api/white-christmas/gauge.png?v=${version}&design=${DESIGN_REVISION}`);
    if (!response.ok) throw new Error('PNG unavailable. Please try again.');
    const url = URL.createObjectURL(await response.blob()), link = document.createElement('a');
    link.href = url; link.download = `828-white-christmas-${state.published.year}-v${version}.png`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (error) { status.textContent = error.message; }
});
load().catch(error => { status.textContent = error.message; });
