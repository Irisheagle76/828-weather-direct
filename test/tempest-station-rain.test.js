import test from 'node:test';
import assert from 'node:assert/strict';
import { tempestObservationPrecipRate, normalizeTempestDeviceObservation } from '../lib/tempest/normalize-observation.js';
import handler from '../lib/api-routes/tempest/device.js';
import { buildCurrentComfort } from '../public/js/intel/current-comfort.js';

const now = Date.parse('2026-12-06T22:35:14Z');
const raw = { timestamp: now / 1000, air_temperature: 17, dew_point: 17,
  relative_humidity: 96, wind_avg: 1, wind_gust: 1, solar_radiation: 0,
  precip: 0.225565, precip_accum_last_1hr: 9.641695, precip_accum_local_day: 24.346827 };

test('station minute accumulation becomes hourly rain without using accumulated totals', () => {
  assert.equal(tempestObservationPrecipRate(raw), 13.5339);
  assert.equal(normalizeTempestDeviceObservation(raw).precipRate, 13.5339);
  assert.equal(tempestObservationPrecipRate({ ...raw, precip: 0 }), 0);
  assert.equal(tempestObservationPrecipRate({ ...raw, precip: undefined }), 0);
  for (const alias of ['precipRate', 'precip_rate']) {
    assert.equal(tempestObservationPrecipRate({ ...raw, [alias]: 2.5 }), 2.5);
    assert.equal(tempestObservationPrecipRate({ ...raw, [alias]: 0 }), 0);
  }
});

test('real station object rain reaches endpoint and current FEELSCORE without radar', async () => {
  const keys = ['TEMPEST_TOKEN', 'TEMPEST_STATION_ID', 'JCC_TEMPEST_TOKEN'];
  const saved = keys.map(key => process.env[key]);
  const originalFetch = globalThis.fetch;
  process.env.TEMPEST_TOKEN = 'test-token';
  process.env.TEMPEST_STATION_ID = '127602';
  delete process.env.JCC_TEMPEST_TOKEN;
  globalThis.fetch = async url => ({ ok: true, json: async () =>
    String(url).includes('better_forecast') ? { current_conditions: raw }
      : { status: { status_code: 0 }, station_id: String(url).includes('144737') ? 144737 : 127602, obs: [raw] } });
  try {
    let payload;
    await handler({ query: {} }, { status() { return this; }, json(value) { payload = value; } });
    assert.equal(payload.current_conditions.precipRate, 13.5339);
    assert.equal(payload.current_conditions.rainRateObservedAt, now);
    const model = buildCurrentComfort({ current: payload.current_conditions }, { now });
    assert.equal(model.precipOverride.mode, 'active');
    assert.equal(model.precipOverride.severity, 'heavy');
    assert.ok(model.score < 55, `heavy rain scored ${model.score}`);
    assert.match(model.copy.headline, /rain/i);
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, i) => saved[i] === undefined ? delete process.env[key] : process.env[key] = saved[i]);
  }
});
