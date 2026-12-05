import { Resvg } from '@resvg/resvg-js';
import fs from 'node:fs/promises';
import path from 'node:path';
import { gaugeSvg, escapeXml as esc, timestamp, INGREDIENTS, trendArrow } from '../../public/js/white-christmas/model.js';
const assets = path.join(process.cwd(), 'lib/white-christmas/assets');
function lines(text, width = 91) {
  const result = []; let line = '';
  // Break long words as well, so editorial text cannot escape the canvas.
  for (const word of text.split(/\s+/u)) {
    const parts = word.match(new RegExp(`.{1,${width}}`, 'gu')) || [];
    for (const part of parts) {
      if ((line + ' ' + part).trim().length > width) { result.push(line); line = part; }
      else line = (line + ' ' + part).trim();
    }
  }
  if (line) result.push(line);
  return result.length > 4 ? [...result.slice(0, 3), result.slice(3).join(' ')] : result;
}
export async function renderPng(record) {
  const logo = await fs.readFile(path.join(assets, 'logo.png'));
  const dial = gaugeSvg(record.overallOutlook, { staticImage: true }).replace('<svg ', '<svg x="385" y="170" width="830" height="426" ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#edf3f9"/><rect x="24" y="24" width="1552" height="852" rx="26" fill="white"/>
  <path d="M24 50 Q24 24 50 24 H1550 Q1576 24 1576 50 V160 H24Z" fill="#112d50"/>
  <image x="52" y="42" width="175" height="96" href="data:image/png;base64,${logo.toString('base64')}"/>
  <g font-family="Lato" fill="#162e4d">
  <text x="270" y="87" font-size="43" font-weight="700" fill="white">828 WHITE CHRISTMAS TRACKER</text>
  <text x="272" y="128" font-size="25" fill="#dce9f7">Asheville &amp; Western North Carolina | Christmas ${record.year}</text>
  ${dial}
  <text x="800" y="590" text-anchor="middle" font-size="39" font-weight="700">${esc(record.overallOutlook)}</text>
  ${INGREDIENTS.map(([key, label], i) => `<rect x="${64 + i * 493}" y="617" width="480" height="83" rx="12" fill="#edf3f9"/><text x="${304 + i * 493}" y="646" text-anchor="middle" font-size="21">${label.replace('&', '&amp;')}</text><text x="${304 + i * 493}" y="679" text-anchor="middle" font-size="26" font-weight="700">${esc(record[key])}</text>`).join('')}
  <text x="80" y="737" font-size="23">Confidence: ${esc(record.confidence)}</text><text x="650" y="737" font-size="23">Trend: ${trendArrow(record.trend)} ${esc(record.trend)}</text>
  ${lines(record.assessment, 118).slice(0, 4).map((line, i) => `<text x="80" y="${768 + i * 23}" font-size="20"${[...line].reduce((w, c) => w + (/[WM@%]/.test(c) ? 20 : /[il., :;!]/.test(c) ? 6 : /[A-Z]/.test(c) ? 15 : 11), 0) > 1440 ? ' textLength="1440" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(line)}</text>`).join('')}
  <text x="80" y="862" font-size="18">Updated ${esc(timestamp(record.publishedAt))} · v${record.version}</text>
  <text x="1520" y="862" text-anchor="end" font-size="22" fill="#205ea3">Latest outlook: avlweather.com/white-christmas</text>
  </g></svg>`;
  return Buffer.from(new Resvg(svg, { font: { fontFiles: [path.join(assets, 'Lato-Regular.ttf')], loadSystemFonts: false, defaultFontFamily: 'Lato' } }).render().asPng());
}
