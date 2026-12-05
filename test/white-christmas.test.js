import test from 'node:test';
import assert from 'node:assert/strict';
import { OUTLOOKS, validateForecast, needleAngle, gaugeSvg } from '../public/js/white-christmas/model.js';
import { saveUpdate } from '../lib/white-christmas/service.js';
import { EMPTY_STATE, namespace } from '../lib/white-christmas/store.js';
import { renderPng, layoutAssessment } from '../lib/white-christmas/image.js';
import { createHandler } from '../lib/api-routes/white-christmas.js';

export const fixture = { year: 2026, location: 'Asheville, NC', overallOutlook: 'Unfavorable', coldAir: 'Unfavorable', stormTrack: 'Neutral', timing: 'Uncertain', confidence: 'Low', trend: 'Holding Steady', assessment: 'TEST FIXTURE — not a forecast.', articleUrl: '' };
function memory() {
  let state = structuredClone(EMPTY_STATE); const history = new Map(), images = new Map();
  return { state: async () => structuredClone(state), record: async v => history.get(Number(v)), png: async v => images.get(Number(v)), history: async () => [...history.values()], commit: async (revision, next, record, png) => { if (state.revision !== revision) throw Object.assign(new Error('Conflict'), { status: 409 }); state = structuredClone(next); if (record) { history.set(record.version, record); images.set(record.version, png.toString('base64')); } } };
}
test('validation rejects bad enums, year, URLs, types and excessive text; confidence stays independent', () => {
  for (const overallOutlook of OUTLOOKS) assert.equal(validateForecast({ ...fixture, overallOutlook }).confidence, 'Low');
  for (const change of [{ year: '2026' }, { confidence: 'Certain' }, { timing: 'Low' }, { overallOutlook: 60 }, { assessment: 'x'.repeat(421) }, { articleUrl: 'javascript:alert(1)' }, { articleUrl: 'https://user:pass@example.com' }, { location: '' }]) assert.throws(() => validateForecast({ ...fixture, ...change }));
  assert.equal(validateForecast({ ...fixture, version: 999, publishedAt: 'spoofed' }).version, undefined);
});
test('all five needle positions occupy the correct segment, and no unpublished needle is shown', () => {
  OUTLOOKS.forEach((value, i) => { assert.equal(needleAngle(value), -72 + i * 36); assert.match(gaugeSvg(value), new RegExp(`rotate\\(${needleAngle(value)}deg`)); });
  assert.doesNotMatch(gaugeSvg(null), /class="wc-needle"/);
});
test('private draft, atomic publication, immutable history, render failure and conflict', async () => {
  const store = memory(), render = async r => Buffer.from(`png:${r.version}:${r.overallOutlook}`);
  await saveUpdate(store, render, { action: 'draft', revision: 0, forecast: fixture });
  assert.equal((await store.state()).published, null);
  await saveUpdate(store, render, { action: 'publish', revision: 1, forecast: fixture }, () => '2026-12-04T15:00:00.000Z');
  const published = (await store.state()).published;
  assert.equal(published.version, 1); assert.equal(published.publishedAt, '2026-12-04T15:00:00.000Z');
  assert.equal(Buffer.from(await store.png(1), 'base64').toString(), 'png:1:Unfavorable');
  await saveUpdate(store, render, { action: 'draft', revision: 2, forecast: { ...fixture, overallOutlook: 'Favorable' } });
  assert.deepEqual((await store.state()).published, published);
  await assert.rejects(saveUpdate(store, async () => { throw new Error('renderer failed'); }, { action: 'publish', revision: 3, forecast: fixture }));
  assert.equal((await store.state()).revision, 3);
  const results = await Promise.allSettled([1, 2].map(() => saveUpdate(store, render, { action: 'publish', revision: 3, forecast: fixture })));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal((await store.history()).length, 2); assert.deepEqual(await store.record(1), published);
});
function response() { return { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(v) { this.body = v; return this; }, send(v) { this.body = v; return this; } }; }
test('API denies unauthenticated reads/writes and CSRF, public cannot see draft, image is version-pinned', async () => {
  process.env.ADMIN_SESSION_SECRET = 'test-only-secret';
  const store = memory(), handler = createHandler(store, async r => Buffer.from(`image version ${r.version}`));
  const call = async (route, method = 'GET', headers = {}, body, v) => { const res = response(); await handler({ query: { route, ...(v ? { v } : {}) }, method, headers, body }, res); return res; };
  assert.equal((await call('white-christmas/admin')).code, 401);
  assert.equal((await call('white-christmas/admin', 'POST')).code, 401);
  const cookie = '828_admin_session=test-only-secret';
  assert.equal((await call('white-christmas/admin', 'POST', { cookie })).code, 403);
  const headers = { cookie, 'content-type': 'application/json', 'x-white-christmas-editor': '1' };
  assert.equal((await call('white-christmas/admin', 'POST', { ...headers, 'sec-fetch-site': 'cross-site' })).code, 403);
  assert.equal((await call('white-christmas', 'POST', headers)).code, 405);
  assert.equal((await call('white-christmas/admin', 'POST', headers, { action: 'draft', revision: 0, forecast: fixture })).code, 200);
  assert.deepEqual((await call('white-christmas')).body, { forecast: null, imageUrl: null });
  assert.equal((await call('white-christmas/gauge.png')).code, 404);
  await call('white-christmas/admin', 'POST', headers, { action: 'publish', revision: 1, forecast: fixture });
  assert.equal((await call('white-christmas')).body.forecast.version, 1);
  const png = await call('white-christmas/gauge.png', 'GET', {}, null, '1');
  assert.equal(png.body.toString(), 'image version 1'); assert.equal(png.headers['X-Forecast-Version'], '1');
  assert.match(png.headers['Cache-Control'], /immutable/);
  assert.equal((await call('white-christmas/gauge.png', 'GET', {}, null, '999')).code, 404);
  delete process.env.ADMIN_SESSION_SECRET;
});
test('renderer produces a real 1600 × 900 PNG for every category, including max-length escaped text', async () => {
  for (const overallOutlook of OUTLOOKS) {
    const png = await renderPng({ ...fixture, overallOutlook, assessment: '<&>'.repeat(140), publishedAt: '2026-12-04T15:00:00Z', version: 1 });
    assert.equal(png.subarray(1, 4).toString(), 'PNG'); assert.equal(png.readUInt32BE(16), 1600); assert.equal(png.readUInt32BE(20), 900);
  }
});
test('preview storage is isolated from production', () => {
  const previous = process.env.VERCEL_ENV;
  process.env.VERCEL_ENV = 'preview'; const preview = namespace();
  process.env.VERCEL_ENV = 'production'; assert.notEqual(namespace(), preview);
  if (previous === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = previous;
});


test('assessment layout preserves every character without clipping or rewriting', () => {
  for (const text of ['W'.repeat(420), '<&>'.repeat(140), 'Cold air, then moisture.\nTiming stays uncertain.  Exact commentary.', ('Cold air '.repeat(60)).slice(0, 420)]) {
    const layout = layoutAssessment(text);
    assert.equal(layout.lines.join(''), text);
    assert.ok(layout.lines.length * layout.lineHeight <= 96);
    assert.ok(layout.size >= 15, 'maximum allowed narrative remains legible');
  }
});
test('new design export uses the exact published record and leaves archival images/data unchanged', async () => {
  const store = memory();
  const original = await saveUpdate(store, async () => Buffer.from('original graphic'), { action: 'publish', revision: 0, forecast: fixture }, () => '2026-12-04T15:00:00Z');
  const before = await store.state(); let rendered;
  const handler = createHandler(store, async record => { rendered = record; return Buffer.from('new presentation'); });
  const res = response();
  await handler({ method: 'GET', headers: {}, query: { route: 'white-christmas/gauge.png', v: '1', design: '2026-weather-update' } }, res);
  assert.equal(res.body.toString(), 'new presentation');
  assert.deepEqual(rendered, original.published);
  assert.deepEqual(await store.state(), before);
  assert.equal(Buffer.from(await store.png(1), 'base64').toString(), 'original graphic');
  const latest = response(); await handler({ method: 'GET', headers: {}, query: { route: 'white-christmas' } }, latest);
  assert.equal(latest.body.imageUrl, '/api/white-christmas/gauge.png?v=1&design=2026-weather-update');
});
