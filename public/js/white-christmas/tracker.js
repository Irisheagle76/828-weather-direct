import { OUTLOOKS, COLORS, gaugeSvg, escapeXml as esc, timestamp, INGREDIENTS, trendArrow, needleAngle, TRACKER_URL } from './model.js';
import { WORDMARK, ingredientIcon, ratingColor } from './presentation.js';
let dialId = 0;
export function renderTracker(root, forecast, { draft = false, compact = false } = {}) {
  const previous = root.querySelector('.wc-needle')?.style.transform;
  root.classList.add('wc-card');
  root.innerHTML = `<header class="wc-heading"><img src="${WORDMARK}" alt="828 Weather Update — Asheville & Western NC"><div><p class="wc-eyebrow">WHITE CHRISTMAS TRACKER</p><p>Asheville &amp; Western North Carolina | Christmas ${forecast?.year || 2026}</p></div></header>
  ${draft ? '<p class="wc-draft">UNPUBLISHED PREVIEW — for editorial review</p>' : ''}
  <div class="wc-dial">${gaugeSvg(forecast?.overallOutlook, { id: `christmas-dial-${++dialId}` })}</div>
  <div class="wc-outlook-wrap"><h2 class="wc-outlook">${esc(forecast?.overallOutlook || 'No outlook published')}</h2></div>
  <ol class="wc-mobile-legend" aria-label="Outlook scale">${OUTLOOKS.map((label, i) => `<li${forecast?.overallOutlook === label ? ' aria-current="true"' : ''}><span style="background:${COLORS[i]}" aria-hidden="true"></span>${label}</li>`).join('')}</ol>
  ${forecast ? `<div class="wc-ingredients">${INGREDIENTS.map(([key, label]) => `<div style="--rating-color:${ratingColor(forecast[key])}"><div class="wc-ingredient-heading">${ingredientIcon(key)}<h3>${label}</h3></div><span class="wc-rating">${esc(forecast[key])}</span></div>`).join('')}</div><div class="wc-meta"><span>Forecast Confidence: <strong>${esc(forecast.confidence)}</strong></span><span>Trend: <strong>${trendArrow(forecast.trend)} ${esc(forecast.trend)}</strong></span></div>${!compact && forecast.assessment ? `<section class="wc-assessment"><h3>Meteorologist’s Assessment</h3><p>${esc(forecast.assessment)}</p></section>` : ''}${!compact && forecast.articleUrl ? `<a class="wc-article" href="${esc(forecast.articleUrl)}" target="_blank" rel="noopener">Read the 828 Weather Update assessment ↗</a>` : ''}` : '<p class="wc-empty">The meteorologist’s Christmas outlook will appear here once published. No forecast has been assigned.</p>'}
  <footer class="wc-footer"><span class="wc-updated">${draft ? 'Unpublished preview' : forecast ? `Updated ${esc(timestamp(forecast.publishedAt))} · Version ${forecast.version}` : 'Awaiting the first published outlook'}</span><a href="${compact ? '/white-christmas' : TRACKER_URL}">${compact ? 'View the full outlook →' : 'avlweather.com/white-christmas'}</a></footer>`;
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
