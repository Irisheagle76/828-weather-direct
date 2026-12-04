import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCurrentComfort, comfortScore100 } from '../public/js/intel/current-comfort.js';
import { comfortExplanation } from '../public/js/intel/feelscore-insight.js';
import { buildSkyConditionRead } from '../public/js/intel/sky-read.js';

const now = Date.parse('2026-12-04T18:51:00Z');
const current = { timestamp: now, temperatureF: 59, dewpointF: 58,
  relativeHumidity: 94, windSpeed: 3, cloudCover: 1, solarRadiation: 0, rainRate: 0 };

test('native station precision and diffuse radiation cannot restore Pleasant in saturated cool air', () => {
  const station = { timestamp: now, air_temperature: 15.3, dew_point: 14.8,
    relative_humidity: 97, wind_avg: 1.3, solar_radiation: 100, precipRate: 0 };
  const model = buildCurrentComfort({ current: station }, { now });
  assert.ok(model.score < 70);
  assert.equal(model.label, 'Noticeable');
  assert.doesNotMatch(comfortExplanation(model).text, /keeping it comfortable/);
});

test('59F saturated overcast is below Pleasant, and recently wet is worse', () => {
  const hourly = Array.from({ length: 6 }, (_, i) => ({ ...current, timestamp: now + i * 3600000 }));
  const damp = buildCurrentComfort({ current, hourly }, { now, precipOverride: { mode: 'expired' } });
  const wet = buildCurrentComfort({ current, hourly }, { now,
    precipOverride: { mode: 'expired', lastRainDetectedAt: now - 25 * 60000 } });
  assert.ok(damp.score < 70);
  assert.ok(wet.score < damp.score);
  assert.equal(wet.currentHour.recentWetness, true);
  assert.equal(wet.curve.points.find(p => p.isCurrent).score, wet.score);
  assert.doesNotMatch(comfortExplanation(damp).text, /keeping it comfortable/);
  assert.match(comfortExplanation(wet).text, /wet surfaces/);
  assert.equal(wet.currentHour.activePrecipitation, undefined);
  assert.ok(comfortScore100({ ...current, dewpointF: 40, relativeHumidity: 50 }) > damp.score);
});

test('observed moderate rain is remembered after the active-rain narrative expires', () => {
  const state = new Map();
  const storage = { getItem: key => state.get(key), setItem: (key, value) => state.set(key, value) };
  const active = buildCurrentComfort({ current: { ...current, rainRate: 3 } }, { now, storage });
  const later = now + 25 * 60000;
  const wet = buildCurrentComfort({ current: { ...current, timestamp: later } }, { now: later, storage });
  assert.equal(active.precipOverride.mode, 'active');
  assert.equal(wet.precipOverride.mode, 'expired');
  assert.equal(wet.currentHour.recentWetness, true);
  assert.ok(active.score < wet.score);
  assert.ok(wet.score < 70);
});

test('wet memory expires, rejects future rain, and ignores daily totals and rain chance', () => {
  for (const age of [91, -1]) {
    const model = buildCurrentComfort({ current }, { now,
      precipOverride: { mode: 'expired', lastRainDetectedAt: now - age * 60000 } });
    assert.equal(model.currentHour.recentWetness, undefined);
  }
  const model = buildCurrentComfort({ current: { ...current, rainToday: 1, precipProbability: 80 } },
    { now, precipOverride: { mode: 'expired' } });
  assert.equal(model.currentHour.recentWetness, undefined);
  const dry = { ...current, temperatureF: 70, dewpointF: 45, relativeHumidity: 40, solarRadiation: 600 };
  assert.equal(buildCurrentComfort({ current: dry }, { now,
    precipOverride: { mode: 'expired', lastRainDetectedAt: now - 31 * 60000 } }).currentHour.recentWetness, undefined);
});

test('gray opaque overcast rejects a contradictory strong sunlight observation', () => {
  const observation = { source: 'courthouse', available: true, timestamp: new Date(now).toISOString(),
    quality: 'good', qualityScore: 0.9, confidence: 0.9, coverageFraction: 1,
    skyColor: 'gray', cloudTypes: [{ type: 'stratus', confidence: 0.9 }], texture: ['flat'],
    sunVisibility: 'mostly_unobstructed', ridgeVisibility: 'moderate', valleyVisibility: 'good',
    directional: { west: { coverageFraction: 1 } } };
  const read = buildSkyConditionRead({ camera: { observations: [observation] }, now,
    weatherContext: { cloudCover: 1, temperatureF: 59, dewpointF: 58, relativeHumidity: 94 } });
  assert.equal(read.skyState.sunVisibility, 'mostly_hidden');
  assert.equal(read.skyState.lightQuality, 'muted');
  assert.equal(read.sunlightMetric, 'Low');
  assert.equal(read.skyState.sunsetStructure.lightCanReachHorizon, false);
});
