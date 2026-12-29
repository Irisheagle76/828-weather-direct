import test from 'node:test';
import assert from 'node:assert/strict';
import { ASHEVILLE_STATIONS, ARCHIVED_WU_STATIONS, publicStationMetadata } from '../lib/asheville-spread/stations.js';
import { assessObservation } from '../lib/asheville-spread/quality.js';
import { isNeighborhoodStation, publicSummary } from '../public/js/asheville-microscope-public-insights.js';

const candidates = [
  ['FW2588', 'candler-cwop', 'west', 2218, true],
  ['GW7083', 'fairview-cwop', 'east', 2591, true],
  ['FW8293', 'crooked-creek-cwop', 'east', null, false],
  ['GW6926', 'clyde-north-cwop', 'west', 2866, false]
];

test('audited CWOP additions preserve station uniqueness, regional scope and public coordinate precision', () => {
  const cwop = ASHEVILLE_STATIONS.filter(s => s.source.provider === 'cwop' && s.enabled !== false);
  assert.equal(cwop.length, 14);
  assert.ok(cwop.length <= 20, 'respect the FindU station limit');
  assert.equal(ASHEVILLE_STATIONS.length, 26);
  assert.equal(new Set(ASHEVILLE_STATIONS.map(s => s.id)).size, ASHEVILLE_STATIONS.length);
  assert.equal(new Set(cwop.map(s => s.source.stationId)).size, cwop.length);
  const aliases = ASHEVILLE_STATIONS.flatMap(s => s.aliases);
  assert.equal(new Set(aliases).size, aliases.length);
  for (const [call, id, corridor, elevation, neighborhood] of candidates) {
    const station = cwop.find(s => s.source.stationId === call);
    assert.ok(station, call);
    assert.equal(station.id, id);
    assert.equal(station.scope, 'corridor');
    assert.equal(station.corridor, corridor);
    assert.equal(station.elevationFt, elevation);
    assert.deepEqual(station.freshness, { freshMinutes:45, staleMinutes:75 });
    assert.ok(station.aliases.includes('cwop:' + call));
    assert.equal(isNeighborhoodStation(station), neighborhood);
    const meta = publicStationMetadata(station);
    assert.equal(meta.location.precision, 'neighborhood');
    assert.equal(meta.location.latitude, Number(station.latitude.toFixed(3)));
    assert.equal(meta.location.longitude, Number(station.longitude.toFixed(3)));
  }
  assert.ok(!cwop.some(s => s.source.stationId === 'CW9566'));
  assert.ok(ASHEVILLE_STATIONS.find(s => s.id === 'grove-arcade').aliases.includes('cwop:CW9566'));
  assert.ok(ARCHIVED_WU_STATIONS.some(s => s.source.stationId === 'KNCCANDL27'));
  assert.ok(!ASHEVILLE_STATIONS.some(s => s.source.stationId === 'KNCCANDL27'));
});

test('among the first four candidates, only Candler and Fairview join the neighborhood sample, and stale observations are excluded', () => {
  const now = Date.parse('2026-12-29T13:00:00Z');
  const records = candidates.map(([call, , , , neighborhood], index) => {
    const station = ASHEVILLE_STATIONS.find(s => s.source.stationId === call);
    const observation = { observedAt: new Date(now - (index === 1 ? 90 : 10) * 60_000).toISOString(), temperatureF: 45 - index * 5 };
    const quality = assessObservation(observation, now, {...station.freshness, monitorOnly: station.analysisRole === 'monitor'});
    return { ...publicStationMetadata(station), observation, quality, neighborhood };
  });
  assert.equal(records[1].quality.usable, false);
  assert.equal(records[2].quality.usable, false);
  assert.equal(records[3].quality.usable, true);
  assert.deepEqual(publicSummary({ stations: records }).core.map(s => s.id), ['candler-cwop']);
  records[1].observation.observedAt = new Date(now - 10 * 60_000).toISOString();
  records[1].quality = assessObservation(records[1].observation, now, ASHEVILLE_STATIONS.find(s => s.id === records[1].id).freshness);
  assert.deepEqual(publicSummary({ stations: records }).core.map(s => s.id), ['candler-cwop', 'fairview-cwop']);
});
