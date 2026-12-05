export const BRAND = { navy: '#122A5A', dark: '#0F2247', blue: '#0A4DC6', orange: '#F47D27', pale: '#EAF2FA' };
export const FONT_STACK = 'Arial, Helvetica, Liberation Sans, sans-serif';
export const WORDMARK = '/images/828-weather-update-wordmark.png';
export function ratingColor(value) { return ({ Unfavorable: '#ad5c60', Neutral: '#7c8a9b', Uncertain: '#7c8a9b', Favorable: '#4385b7', 'Strongly Favorable': '#2464a5' })[value] || '#7c8a9b'; }
export function mountainPaths() {
  return '<g aria-hidden="true"><path d="M0 318 C58 318 85 259 137 270 S211 318 265 284 S343 224 404 263 S481 315 532 280 S612 238 663 268 S743 312 800 273 V410 H0Z" fill="#eaf2fa"/><path d="M0 351 C66 301 107 331 157 320 S250 284 302 324 S379 361 431 323 S519 306 565 331 S650 291 700 323 S761 342 800 318 V410 H0Z" fill="#dfebf6"/></g>';
}
export function ingredientIcon(key) {
  const paths = {
    coldAir: '<path d="M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7M8 4l4 3 4-3M8 20l4-3 4 3M3 11l4-2-1-5M21 13l-4 2 1 5M3 13l4 2-1 5M21 11l-4-2 1-5"/>',
    stormTrack: '<path d="M3 16h14a4 4 0 0 0 0-8 6 6 0 0 0-11-1 4.5 4.5 0 0 0-3 8M5 21h13m-4-3 4 3-4 3"/>',
    timing: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>'
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${BRAND.navy}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${paths[key] || ''}</svg>`;
}

export const DESIGN_REVISION = '2026-weather-update';
