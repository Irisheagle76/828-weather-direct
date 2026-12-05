import { FONT_STACK, mountainPaths } from './presentation.js';
export const OUTLOOKS = ['Very Unfavorable', 'Unfavorable', 'Uncertain', 'Favorable', 'Very Favorable'];
export const RATINGS = ['Unfavorable', 'Neutral', 'Favorable', 'Strongly Favorable', 'Uncertain'];
export const CONFIDENCE = ['Low', 'Moderate', 'High'];
export const TRENDS = ['Improving', 'Holding Steady', 'Deteriorating'];
export const INGREDIENTS = [['coldAir', 'Sustained Cold Air'], ['stormTrack', 'Storm Track'], ['timing', 'Cold Air + Moisture Timing']];
export const COLORS = ['#ad5c60', '#d99b59', '#aab3bf', '#70afd8', '#2464a5'];
export const TRACKER_URL = 'https://avlweather.com/white-christmas';
export const trendArrow = value => ({ Improving: '↑', 'Holding Steady': '→', Deteriorating: '↓' }[value] || '');
export const escapeXml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
export function timestamp(value) {
  return value ? new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(value)) : 'Not published';
}
export function validateForecast(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Forecast must be an object.');
  const result = {};
  if (!Number.isInteger(input.year) || input.year < 2026 || input.year > 2100) throw new Error('Choose a year from 2026 to 2100.');
  result.year = input.year;
  for (const [key, values] of Object.entries({ overallOutlook: OUTLOOKS, coldAir: RATINGS, stormTrack: RATINGS, timing: RATINGS, confidence: CONFIDENCE, trend: TRENDS })) {
    if (!values.includes(input[key])) throw new Error(`Choose a valid ${key}.`);
    result[key] = input[key];
  }
  for (const [key, limit] of [['location', 80], ['assessment', 420], ['articleUrl', 500]]) {
    const value = input[key] ?? (key === 'location' ? 'Asheville, NC' : '');
    if (typeof value !== 'string' || value.length > limit || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error(`Invalid ${key} (maximum ${limit} characters).`);
    result[key] = value.trim();
  }
  if (!result.location) throw new Error('Location is required.');
  if (result.articleUrl) {
    let url;
    try { url = new URL(result.articleUrl); } catch { throw new Error('Article link must be an HTTPS URL.'); }
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Article link must be an HTTPS URL.');
    result.articleUrl = url.href;
  }
  return result;
}
export function needleAngle(outlook) { return -72 + OUTLOOKS.indexOf(outlook) * 36; }
function point(radius, degrees) {
  const radians = degrees * Math.PI / 180;
  return [400 + radius * Math.cos(radians), 340 - radius * Math.sin(radians)];
}
export function gaugeSvg(outlook, { id = 'christmas-dial', staticImage = false } = {}) {
  const selected = OUTLOOKS.indexOf(outlook);
  const segments = OUTLOOKS.map((label, i) => {
    const start = 180 - i * 36 - 1, end = 180 - (i + 1) * 36 + 1;
    const a = point(275, start), b = point(275, end), c = point(218, end), d = point(218, start);
    const p = point(315, 162 - i * 36);
    if (i === 0) p[0] = 65;
    if (i === 4) p[0] = 735;
    const words = label.split(' ');
    return `<path d="M${a} A275 275 0 0 1 ${b} L${c} A218 218 0 0 0 ${d} Z" fill="${COLORS[i]}"/><text x="${p[0]}" y="${p[1] - (words.length > 1 ? 9 : 0)}" text-anchor="middle" font-size="19" font-weight="700" fill="#122A5A">${words.map((word, j) => `<tspan x="${p[0]}" dy="${j ? 23 : 0}">${word}</tspan>`).join('')}</text>`;
  }).join('');
  const needle = selected < 0 ? '' : `<g class="wc-needle" ${staticImage ? `transform="rotate(${needleAngle(outlook)} 400 340)"` : `style="transform:rotate(${needleAngle(outlook)}deg);transform-origin:400px 340px"`}><path d="M389 340 L400 129 L411 340 Z" fill="#122A5A"/><circle cx="400" cy="340" r="19" fill="#F47D27" stroke="#122A5A" stroke-width="7"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 410" role="img" aria-labelledby="${id}" font-family="${FONT_STACK}"><title id="${id}">White Christmas outlook: ${escapeXml(outlook || 'No outlook published')}. Five qualitative categories, from Very Unfavorable to Very Favorable.</title>${mountainPaths()}${segments}${needle}</svg>`;
}
