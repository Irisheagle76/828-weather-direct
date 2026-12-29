import test from 'node:test';
import assert from 'node:assert/strict';
import { ASHEVILLE_STATIONS, publicStationMetadata } from '../lib/asheville-spread/stations.js';
import { assessObservation } from '../lib/asheville-spread/quality.js';
import { harmonizePressureObservations } from '../lib/asheville-spread/pressure.js';
import { isNeighborhoodStation, publicSummary, regionalComparisonStations, regionalElevationProfile } from '../public/js/asheville-microscope-public-insights.js';

const now = Date.parse('2026-12-29T13:00:00Z');
function fixture(id, temperatureF, ageMinutes = 5) {
  const definition = ASHEVILLE_STATIONS.find(s => s.id === id);
  assert.ok(definition, id);
  const observation = { observedAt: new Date(now - ageMinutes * 60_000).toISOString(), temperatureF };
  const quality = assessObservation(observation, now, { ...definition.freshness, monitorOnly: definition.analysisRole === 'monitor' });
  return { ...publicStationMetadata(definition), observation, quality };
}

test('balanced candidate adds a northern high peak and a reliable Fletcher alternative without inflating the analysis sample', () => {
  const monitor = ASHEVILLE_STATIONS.filter(s => s.analysisRole === 'monitor');
  assert.deepEqual(monitor.map(s => s.source.stationId).sort(), ['EW2279', 'FW8293', 'FW8612']);
  assert.equal(ASHEVILLE_STATIONS.length, 26);
  assert.equal(ASHEVILLE_STATIONS.filter(s => s.analysisRole !== 'monitor').length, 23);
  const mitchell = ASHEVILLE_STATIONS.find(s => s.id === 'mount-mitchell');
  assert.deepEqual(mitchell.source, {provider:'econet', stationId:'MITC'});
  assert.equal(mitchell.elevationFt, 6215);
  assert.equal(mitchell.corridor, 'north');
  assert.equal(isNeighborhoodStation(mitchell), false);
  const fletcher = ASHEVILLE_STATIONS.find(s => s.id === 'fletcher-south-cwop');
  assert.equal(fletcher.source.stationId, 'EW0871');
  assert.equal(fletcher.elevationFt, 2201);
  assert.equal(isNeighborhoodStation(fletcher), true);
});

test('monitor-only stations preserve true observation timestamps and are excluded even if fresh', () => {
  const leicester = fixture('leicester-cwop', 10);
  const fletcher = fixture('fletcher-cwop', 90);
  assert.ok(leicester.observation);
  assert.equal(leicester.quality.freshness, 'fresh');
  assert.equal(leicester.quality.usable, false);
  assert.ok(leicester.quality.flags.includes('monitor_only'));
  assert.equal(isNeighborhoodStation(leicester), false);
  assert.equal(isNeighborhoodStation(fletcher), false);
  const stations = [leicester, fletcher, fixture('fletcher-south-cwop', 45), fixture('mount-mitchell', 22), fixture('crooked-creek-cwop', 31), fixture('clyde-north-cwop', 25, 120)];
  assert.deepEqual(regionalComparisonStations({stations}).map(s=>s.id), ['fletcher-south-cwop','mount-mitchell']);
  assert.deepEqual(publicSummary({stations}).core.map(s=>s.id), ['fletcher-south-cwop']);
});

test('regional elevation medians are descriptive, include high peaks, and never fabricate a station for an empty band', () => {
  const stations = [
    fixture('biltmore-village', 40), fixture('mills-river', 44), fixture('fletcher-south-cwop', 43),
    fixture('mount-mitchell', 19), fixture('frying-pan', 27), fixture('bearwallow', 30),
    fixture('leicester-cwop', 100), fixture('crooked-creek-cwop', -10), fixture('clyde-north-cwop', 15, 120)
  ];
  const profile = regionalElevationProfile({stations});
  assert.deepEqual(profile.map(b=>b.count), [2,1,0,1,2]);
  assert.deepEqual(profile.map(b=>b.median), [42,43,null,30,23]);
});

test('monitor pressure does not contribute to the reference for normalization', () => {
  const station = { id:'source', elevationFt:2000, observation:{pressureDatum:'ambiguous',reportedPressureMb:950} };
  const monitor = { id:'monitor', analysisRole:'monitor', elevationFt:2000, observation:{pressureDatum:'sea_level',seaLevelPressureMb:950} };
  const reference = { id:'reference', elevationFt:2000, observation:{pressureDatum:'sea_level',seaLevelPressureMb:1014} };
  assert.deepEqual(harmonizePressureObservations([station,reference,monitor])[0], harmonizePressureObservations([station,reference])[0]);
});

test('release smoke validator rejects missing/stale candidates and accepted monitors', async () => {
  const { validateBalancedNetwork } = await import('../tools/check-balanced-network.mjs');
  const stations = ASHEVILLE_STATIONS.map(s => fixture(s.id,45));
  const payload = {network:{stationCount:stations.length,analysisStationCount:23,monitorStationCount:3},stations};
  assert.equal(validateBalancedNetwork(payload).errors.length,0);
  const creek = stations.find(s => s.id === 'crooked-creek-cwop');
  assert.equal(creek.elevationFt, null);
  assert.equal(creek.quality.freshness, 'fresh');
  assert.equal(creek.quality.usable, false);
  assert.match(creek.analysisNote, /Elevation disputed/);
  creek.elevationFt = 5456;
  assert.ok(validateBalancedNetwork(payload).errors.some(e => e.includes(creek.id)));
  creek.elevationFt = null;
  const changed = stations.find(s=>s.id==='mount-mitchell');
  changed.quality.freshness='stale';changed.quality.usable=false;
  const leicester = stations.find(s=>s.id==='leicester-cwop'); leicester.quality.usable=true;
  const errors=validateBalancedNetwork(payload).errors;
  assert.ok(errors.some(e=>e.includes('mount-mitchell')));
  assert.ok(errors.some(e=>e.includes('leicester-cwop')));
});
