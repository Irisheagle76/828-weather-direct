import { OUTLOOKS, COLORS, gaugeSvg, escapeXml as esc, timestamp, INGREDIENTS, trendArrow, needleAngle } from './model.js';
const ratingClass = value => ({ Unfavorable: 'unfavorable', Neutral: 'neutral', Favorable: 'favorable', 'Strongly Favorable': 'strong', Uncertain: 'uncertain' }[value]);
export function renderTracker(root, forecast, { draft = false, compact = false } = {}) {
  const previous = root.querySelector('.wc-needle')?.style.transform;
  root.classList.add('wc-card');
  root.innerHTML = `<header class="wc-heading"><img src="/images/828-weather-direct-logo.webp" alt="828 Weather Direct" width="130" height="72"><div><p class="wc-eyebrow">828 WHITE CHRISTMAS TRACKER</p><p>Asheville &amp; Western North Carolina | Christmas ${forecast?.year || 2026}</p></div></header>
  ${draft ? '<p class="wc-draft">UNPUBLISHED PREVIEW — for editorial review</p>' : ''}
  <div class="wc-dial">${gaugeSvg(forecast?.overallOutlook)}</div>
  <ol class="wc-mobile-legend" aria-label="Outlook scale">${OUTLOOKS.map((label, i) => `<li${forecast?.overallOutlook === label ? ' aria-current="true"' : ''}><span style="background:${COLORS[i]}" aria-hidden="true"></span>${label}</li>`).join('')}</ol>
  <h2 class="wc-outlook">${esc(forecast?.overallOutlook || 'No outlook published')}</h2>
  ${forecast ? `<div class="wc-ingredients">${INGREDIENTS.map(([key, label]) => `<div><h3>${label}</h3><span class="wc-rating ${ratingClass(forecast[key])}">${esc(forecast[key])}</span></div>`).join('')}</div><div class="wc-meta"><span>Forecast confidence <strong>${esc(forecast.confidence)}</strong></span><span>Outlook trend <strong>${trendArrow(forecast.trend)} ${esc(forecast.trend)}</strong></span></div>${!compact && forecast.assessment ? `<p class="wc-assessment">${esc(forecast.assessment)}</p>` : ''}<p class="wc-updated">${draft ? 'Preview only' : `Updated ${esc(timestamp(forecast.publishedAt))} · Version ${forecast.version}`}</p>${!compact && forecast.articleUrl ? `<a href="${esc(forecast.articleUrl)}" target="_blank" rel="noopener">Read the 828 Weather Update assessment ↗</a>` : ''}` : '<p class="wc-empty">The meteorologist’s Christmas outlook will appear here once published. No forecast has been assigned.</p>'}
  ${compact ? '<a class="wc-link" href="/white-christmas">View the full Christmas outlook →</a>' : ''}`;
  const needle = root.querySelector('.wc-needle');
  if (needle && previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    needle.style.transform = previous;
    requestAnimationFrame(() => requestAnimationFrame(() => { needle.style.transform = `rotate(${needleAngle(forecast.overallOutlook)}deg)`; }));
  }
}
export async function mountTracker(root) {
  let lastVersion;
  const status = document.createElement('p'); status.className = 'wc-status'; status.setAttribute('role', 'status'); root.after(status);
  async function refresh() {
    try {
      const response = await fetch('/api/white-christmas', { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const { forecast } = await response.json();
      if (lastVersion !== forecast?.version || !root.classList.contains('wc-card')) renderTracker(root, forecast, { compact: root.hasAttribute('data-compact') });
      lastVersion = forecast?.version; status.textContent = '';
    } catch { status.textContent = 'Unable to refresh the outlook. Please try again shortly.'; }
  }
  await refresh();
  const timer = setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
}
document.querySelectorAll('[data-white-christmas]').forEach(mountTracker);
