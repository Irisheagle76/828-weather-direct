import test from 'node:test';
import assert from 'node:assert/strict';
import { pairDifferences, publicSummary, summaryMeters } from '../public/js/asheville-microscope-public-insights.js';

const station = (id, temperatureF, scope = 'core', precipitationRateInHr = 0) => ({id, name:id, scope, elevationFt:2100 + Number(id.replace(/\D/g,'')) * 50, quality:{usable:true}, observation:{temperatureF, precipitationRateInHr}});

test('public neighborhood summary excludes regional extremes and unusable observations', () => {
  const stations = Array.from({length:8}, (_, index) => station(`core${index}`, 70 + index / 2));
  stations.push(station('regional1', 95, 'corridor'), {...station('bad1', 100), quality:{usable:false}});
  const result = publicSummary({stations});
  assert.equal(result.core.length, 8);
  assert.equal(result.stats.max, 73.5);
  assert.equal(result.index, 0);
});

test('active rain observations remain in temperature summary but not the elevation fit', () => {
  const stations = Array.from({length:8}, (_, index) => station(`core${index}`, 70 + index / 2));
  stations[0].observation.precipitationRateInHr = 0.1;
  const result = publicSummary({stations});
  assert.equal(result.core.length, 8);
  assert.equal(result.dry.length, 7);
  assert.equal(result.trend.sampleCount, 7);
});

test('summary meters use observed ranges and a labeled gap scale', () => {
  const [middle, full, gap] = summaryMeters({ min: 70, q1: 72, q3: 76, max: 80, spread: 10 });
  assert.match(middle, /--meter-start:20\.0%;--meter-width:40\.0%/);
  assert.match(full, /Coolest to warmest reading/);
  assert.match(gap, /--meter-fill:100\.0%/);
  assert.match(gap, /10° scale/);
});

test('summary meters show a single point when all stations agree exactly', () => {
  const [middle, full, gap] = summaryMeters({ min: 75, q1: 75, q3: 75, max: 75, spread: 0 });
  assert.match(middle, /--meter-start:49\.0%;--meter-width:2\.0%/);
  assert.match(full, /avl-flat-meter/);
  assert.match(full, /Same reading at every station/);
  assert.match(gap, /--meter-fill:0\.0%/);
});

 test('six-station summary includes hourly KAVL and survives one missing report', () => {
 const stations=Array.from({length:5},(_,i)=>station('core'+i,65+i));
 stations.push({...station('asheville-airport',72,'metro'),quality:{usable:true,freshness:'delayed',ageMinutes:85}});
 const full=publicSummary({stations});assert.equal(full.core.length,6);assert.equal(full.stats.max,72);assert.equal(full.canSummarize,true);
 stations[0].quality.usable=false;assert.equal(publicSummary({stations}).canSummarize,true);
 stations[5].quality.usable=false;assert.equal(publicSummary({stations}).stats.max,69);
 assert.equal(publicSummary({stations:stations.slice(1,2)}).canSummarize,false);
 });

test('the 12 neighborhood stations exclude monitors and other regional extremes', () => {
  const core = ['biltmore-village', 'north-downtown', 'north-haw-creek', 'grove-arcade', 'unc-asheville'];
  const nearby = [
    ['biltmore-lake-cwop', 71], ['montreat-cwop', 60], ['enka-cwop', 73],
    ['fletcher-south-cwop', 72], ['candler-cwop', 74], ['fairview-cwop', 75]
  ];
  const stations = [
    ...core.map((id, i) => station(id, 65 + i)),
    station('asheville-airport', 70, 'metro'),
    ...nearby.map(([id, temp]) => station(id, temp, 'corridor')),
    station('flat-rock-cwop', 90, 'corridor'), station('alexander-cwop', 40, 'corridor'),
    {...station('leicester-cwop', 95, 'corridor'), analysisRole:'monitor'},
    {...station('fletcher-cwop', 35, 'corridor'), analysisRole:'monitor'}
  ];
  const result = publicSummary({stations});
  const ids = result.core.map(s => s.id);
  assert.equal(ids.length, 12);
  assert.deepEqual(ids.sort(), [...core, 'asheville-airport', ...nearby.map(([id]) => id)].sort());
  assert.ok(!ids.includes('leicester-cwop') && !ids.includes('fletcher-cwop'));
  assert.deepEqual([result.stats.min, result.stats.max, result.stats.spread], [60, 75, 15]);

  stations.find(s => s.id === 'montreat-cwop').quality.usable = false;
  const reduced = publicSummary({stations});
  assert.equal(reduced.core.length, 11);
  assert.deepEqual([reduced.stats.min, reduced.stats.max, reduced.stats.spread], [65, 75, 10]);

  stations.find(s => s.id === 'fairview-cwop').analysisRole = 'monitor';
  const monitored = publicSummary({stations});
  assert.equal(monitored.core.length, 10);
  assert.equal(monitored.stats.max, 74);
});

test('regional comparisons distinguish calm from missing or flagged Enka readings', () => {
  const enka = station('enka-cwop', 35, 'corridor');
  const other = station('mills-river', 37, 'corridor');
  Object.assign(other.observation, {windMph: 5, dewPointF: 31});
  const reading = label => pairDifferences(enka, other).find(metric => metric.label === label).value;
  Object.assign(enka.observation, {windMph: null, dewPointF: null});
  assert.equal(reading('Sustained wind'), 'Unavailable');
  assert.equal(reading('Dew point'), 'Unavailable');
  Object.assign(enka.observation, {windMph: 0, dewPointF: 30});
  assert.equal(reading('Sustained wind'), '5.0 mph');
  assert.equal(reading('Dew point'), '1.0 °F');
  Object.assign(enka.observation, {windMph: 180, dewPointF: 50});
  enka.quality.flags = ['wind_out_of_range', 'dew_point_above_temperature'];
  assert.equal(reading('Sustained wind'), 'Unavailable');
  assert.equal(reading('Dew point'), 'Unavailable');
  assert.equal(reading('Temperature'), '2.0 °F');
});
