/**
 * Read-only staging smoke check. Usage:
 * node tools/check-balanced-network.mjs https://your-preview-host
 * Run against a local or authorized preview endpoint, not as a new polling loop.
 */
import { pathToFileURL } from 'node:url';
const expected = [
  ['FW2588', 'candler-cwop', 2218],
  ['GW7083', 'fairview-cwop', 2591],

  ['GW6926', 'clyde-north-cwop', 2866],
  ['EW0871', 'fletcher-south-cwop', 2201],
  ['MITC', 'mount-mitchell', 6215]
];
const monitor = ['leicester-cwop', 'fletcher-cwop', 'crooked-creek-cwop'];

export function validateBalancedNetwork(payload) {
  const errors = [];
  const stations = Array.isArray(payload?.stations) ? payload.stations : [];
  const rows = [];
  const ids = stations.map(s=>s.id);
  if (new Set(ids).size !== ids.length) errors.push('Duplicate station IDs');
  if (payload?.network?.stationCount !== stations.length) errors.push('Network count does not match returned registry');
  if (stations.length !== 26) errors.push('Expected 26 configured stations');
  if (payload?.network?.monitorStationCount !== 3) errors.push('Expected three monitor-only locations');
  if (payload?.network?.analysisStationCount !== 23 || payload.network.analysisStationCount !== stations.filter(s=>s.enabled && s.analysisRole !== 'monitor').length) errors.push('Analysis-eligible count mismatch');
  for (const [code, id, elevation] of expected) {
    const s = stations.find(item=>item.id===id);
    if (!s) { errors.push(`Missing candidate ${id}`); continue; }
    if (s.providerStationId !== code || s.elevationFt !== elevation || s.scope !== 'corridor') errors.push(`Candidate metadata mismatch: ${id}`);
    if (!s.enabled || s.analysisRole === 'monitor' || s.quality?.freshness !== 'fresh' || !s.quality?.usable || !Number.isFinite(s.observation?.temperatureF) || !Number.isFinite(Date.parse(s.observation?.observedAt))) errors.push(`Candidate not supplying a fresh usable temperature: ${id}`);
    rows.push({ station: s.name, code, elevation, status: s.quality?.freshness || 'missing', temperature: s.observation?.temperatureF ?? 'missing',
      dewPoint: s.observation?.dewPointF ?? 'missing', wind: s.observation?.windMph ?? 'missing',
      pressure: s.observation?.seaLevelPressureMb ?? s.observation?.normalizedPressureMb ?? 'missing',
      observedAt: s.observation?.observedAt || 'missing' });
  }
  for (const id of monitor) {
    const s = stations.find(item=>item.id===id);
    if (id === 'crooked-creek-cwop' && (s?.providerStationId !== 'FW8293' || s.elevationFt !== null || s.scope !== 'corridor' || !s.analysisNote?.includes('Elevation disputed'))) errors.push(`Disputed site metadata mismatch: ${id}`);
    if (!s?.enabled || s.analysisRole !== 'monitor' || s.quality?.usable !== false) errors.push(`Monitor not excluded: ${id}`);
    for (const extreme of [payload?.summary?.coolest, payload?.summary?.warmest, payload?.summary?.regionalCoolest, payload?.summary?.regionalWarmest, ...Object.values(payload?.summary?.corridors || {}).flatMap(c=>[c.coolest,c.warmest])]) {
      if (extreme?.stationId === id) errors.push(`Monitor is an analyzed extreme: ${id}`);
    }
  }
  return { errors, rows };
}

async function main() {
  if (!process.argv[2]) throw new Error('Provide the authorized local or staging preview base URL.');
  const url = new URL('/api/router?route=asheville-spread', process.argv[2]);
  if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Expected an HTTP(S) preview URL.');
  const response = await fetch(url, { signal:AbortSignal.timeout(20000), cache:'no-store', redirect:'error' });
  if (!response.ok) throw new Error(`Normalized endpoint returned HTTP ${response.status}; confirm preview access.`);
  const payload = await response.json();
  const {errors, rows} = validateBalancedNetwork(payload);
  console.table(rows);
  console.log('Network:', payload.network);
  if (errors.length) {
    console.error(errors.map(e=>'FAIL: '+e).join('\n'));
    process.exitCode=1;
  } else console.log('PASS: candidate metadata and fresh temperature, monitor exclusions. Check optional fields and visual/siting history separately.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error=>{ console.error(error.message); process.exitCode=1; });
