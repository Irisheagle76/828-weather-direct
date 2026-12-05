import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { gaugeSvg, escapeXml as esc, timestamp, INGREDIENTS, trendArrow } from '../../public/js/white-christmas/model.js';
import { ingredientIcon, ratingColor } from '../../public/js/white-christmas/presentation.js';
const assets = path.join(process.cwd(), 'lib/white-christmas/assets');
const options = { font: { fontFiles: [path.join(assets, 'LiberationSans-Regular.ttf'), path.join(assets, 'LiberationSans-Bold.ttf')], loadSystemFonts: false, defaultFontFamily: 'Liberation Sans', sansSerifFamily: 'Liberation Sans' } };
const widths = new Map();
function textWidth(text, size) {
  // Measure the bundled export font, rather than guessing from character counts.
  const key = `${size}:${text}`;
  if (!widths.has(key)) {
    if (widths.size > 1200) widths.clear();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="10000" height="100"><text x="0" y="50" font-family="Liberation Sans" font-size="${size}" xml:space="preserve">${esc(text)}</text></svg>`;
    widths.set(key, new Resvg(svg, options).innerBBox()?.width || 0);
  }
  return widths.get(key);
}
export function layoutAssessment(text, maxWidth = 1456, maxHeight = 96) {
  if (!text) return { lines: [], size: 22, lineHeight: 26 };
  // Wrapping changes only line layout. Every original character is retained.
  for (let size = 22; size >= 8; size--) {
    const lines = []; let line = '';
    for (const token of text.match(/\s+|\S+/gu) || []) {
      if (textWidth(line + token, size) <= maxWidth) { line += token; continue; }
      if (line) { lines.push(line); line = ''; }
      if (textWidth(token, size) <= maxWidth) { line = token; continue; }
      for (const char of token) {
        if (textWidth(line + char, size) > maxWidth && line) { lines.push(line); line = ''; }
        line += char;
      }
    }
    if (line) lines.push(line);
    const lineHeight = size + 4;
    if (lines.length * lineHeight <= maxHeight) return { lines, size, lineHeight };
  }
  throw new Error('Assessment does not fit the graphic.');
}
export async function renderPng(record) {
  const logo = await fs.readFile(path.join(assets, 'wordmark.png'));
  const dial = gaugeSvg(record.overallOutlook, { staticImage: true }).replace('<svg ', '<svg x="400" y="175" width="800" height="400" ');
  const narrative = layoutAssessment(record.assessment);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <defs><linearGradient id="header" x2="1" y2="0"><stop stop-color="#0F2247"/><stop offset="1" stop-color="#173e79"/></linearGradient></defs>
  <rect width="1600" height="900" fill="white"/>
  <rect width="1600" height="155" fill="url(#header)"/>
  <image x="48" y="12" width="365" height="132" preserveAspectRatio="xMidYMid meet" href="data:image/png;base64,${logo.toString('base64')}"/>
  <path d="M0 155H1600" stroke="#F47D27" stroke-width="4"/>
  <g font-family="Liberation Sans" fill="#122A5A">
  <text x="475" y="76" font-size="44" font-weight="700" fill="white">WHITE CHRISTMAS TRACKER</text>
  <text x="477" y="117" font-size="24" fill="#e2edfa">Asheville &amp; Western North Carolina | Christmas ${record.year}</text>
  ${dial}
  <rect x="490" y="537" width="620" height="55" rx="6" fill="#122A5A"/>
  <text x="800" y="575" text-anchor="middle" font-size="34" font-weight="700" fill="white">${esc(record.overallOutlook.toUpperCase())}</text>
  ${INGREDIENTS.map(([key, label], i) => {
    const x = 64 + i * 496;
    const icon = ingredientIcon(key).replace('<svg ', `<svg x="${x + 18}" y="634" width="32" height="32" `);
    return `<rect x="${x}" y="611" width="480" height="83" rx="6" fill="#EAF2FA"/><path d="M${x + 6} 612H${x + 474}" stroke="${ratingColor(record[key])}" stroke-width="4"/>${icon}<text x="${x + 68}" y="642" font-size="20">${esc(label)}</text><text x="${x + 68}" y="676" font-size="26" font-weight="700">${esc(record[key])}</text>`;
  }).join('')}
  <text x="64" y="728" font-size="22">Forecast Confidence: <tspan font-weight="700">${esc(record.confidence)}</tspan></text>
  <text x="1040" y="728" font-size="22">Trend: <tspan font-weight="700">${trendArrow(record.trend)} ${esc(record.trend)}</tspan></text>
  ${record.assessment ? `<path d="M64 747V831" stroke="#F47D27" stroke-width="3"/>${narrative.lines.map((line, i) => `<text x="80" y="${746 + narrative.size + i * narrative.lineHeight}" font-size="${narrative.size}" xml:space="preserve">${esc(line)}</text>`).join('')}` : ''}
  <rect y="852" width="1600" height="48" fill="#0F2247"/><path d="M0 852H1600" stroke="#F47D27" stroke-width="2"/>
  <text x="64" y="883" font-size="18" fill="white">Updated ${esc(timestamp(record.publishedAt))} · Version ${record.version}</text>
  <text x="1536" y="883" text-anchor="end" font-size="21" font-weight="700" fill="white">Latest outlook: avlweather.com/white-christmas</text>
  </g></svg>`;
  return Buffer.from(new Resvg(svg, options).render().asPng());
}
