import { finite, mean } from './engine.js';
const DAY = 86400000;
export const ATMOSPHERE_SOURCES = {
  eqsoi: { url: 'https://www.cpc.ncep.noaa.gov/data/indices/reqsoi.for', name: 'NOAA CPC Equatorial SOI', ttl: 24 * 3600000 },
  olr: { url: 'https://www.cpc.ncep.noaa.gov/data/indices/cpolr.mth.91-20.ascii', name: 'NOAA CPC Central Pacific OLR', ttl: 24 * 3600000 },
  polar: { url: 'https://acd-ext.gsfc.nasa.gov/cgi-bin/datareq.pl', name: 'NASA polar wind and temperature analyses', ttl: 6 * 3600000 },
};
const iso = d => d.toISOString().slice(0, 10);
function monthRecord(year, month, value, now) {
  if (!Number.isInteger(year) || year < 1950 || !Number.isInteger(month) || month < 1 || month > 12 || !finite(value) || Math.abs(value) >= 99) return null;
  const end = new Date(Date.UTC(year, month, 0));
  if (Date.UTC(year, month, 1) > now.getTime()) return null;
  return { date: iso(end), period: iso(end).slice(0,7), value };
}
export function parseAtmosphericMonth(raw, key, now = new Date()) {
  const records = [];
  for (const line of raw.trim().split(/\r?\n/)) {
    const parts = line.trim().split(/\s+/).map(Number);
    if (key === 'eqsoi' && parts.length === 13) {
      for (let m=1;m<=12;m++) { const row = monthRecord(parts[0],m,parts[m],now); if (row) records.push(row); }
    } else if (key === 'olr' && parts.length === 3) {
      const row = monthRecord(parts[0],parts[1],parts[2],now); if (row) records.push(row);
    }
  }
  records.sort((a,b)=>a.date.localeCompare(b.date));
  const latest = records.at(-1);
  if (!latest) throw new Error('No valid completed monthly atmospheric observations');
  return { ...latest, recent: records.slice(-6), stale: now - new Date(latest.date+'T23:59:59Z') > 65*DAY };
}
export function nasaRequest(now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate())-DAY);
  const start = new Date(end-DAY*44);
  const body = new URLSearchParams({source:'merra2',when:'range',v04:'on',v14:'on',north:'on',p10:'on',p50:'on',p100:'on'});
  for (const [key,d] of [['beg',start],['end',end]]) {
    body.set('range_'+key+'day',String(d.getUTCDate()).padStart(2,'0'));
    body.set('range_'+key+'mon',String(d.getUTCMonth()+1).padStart(2,'0'));
    body.set('range_'+key+'yr',String(d.getUTCFullYear()));
  }
  return body.toString();
}
export function parsePolar(raw, now = new Date()) {
  const lines = raw.trim().split(/\r?\n/);
  const first = lines.findIndex(l=>/^\d{4}-\d{2}-\d{2}\s/.test(l));
  if (first < 5) throw new Error('Missing NASA column metadata');
  const headers=lines.slice(0,first).map(l=>l.trim().replace(/\s+/g,' '));
  if (!headers.includes('T T T U U U') ||
      !headers.includes('60_90 N 60_90 N 60_90 N 60 N 60 N 60 N') ||
      !headers.includes('100 hPa 50 hPa 10 hPa 100 hPa 50 hPa 10 hPa') ||
      !headers.includes('Date (K) (K) (K) (m/s) (m/s) (m/s)')) throw new Error('Unexpected NASA units, levels or hemisphere');
  const rows=[];
  for (const line of lines.slice(first)) {
    const [date,...values]=line.trim().split(/\s+/);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !values.length) continue;
    const stamp=Date.parse(date+'T00:00:00Z');
    if (!finite(stamp) || iso(new Date(stamp))!==date || date>=iso(now)) continue;
    const v=values.map(Number);
    if (v.length!==6 || v.some(n=>!finite(n)) || v.slice(0,3).some(n=>n<150||n>330) || v.slice(3).some(n=>n < -150||n>150)) continue;
    if (rows.some(r=>r.date===date)) throw new Error('Duplicate NASA analysis dates');
    rows.push({date,t100:v[0],t50:v[1],t10:v[2],u100:v[3],u50:v[4],u10:v[5]});
  }
  rows.sort((a,b)=>a.date.localeCompare(b.date));
  const latest=rows.at(-1);
  if (!latest) throw new Error('No valid NASA daily analyses');
  return {...latest,recent:rows.slice(-45),stale:now-new Date(latest.date+'T23:59:59Z')>3*DAY,
    dataset:'NASA MERRA-2 / near-real-time GEOS supplement', units:{temperature:'K',wind:'m/s'}};
}
export async function collectAtmosphere({now=new Date(),fetcher=fetch,cached={}}={}) {
  return Object.fromEntries(await Promise.all(Object.entries(ATMOSPHERE_SOURCES).map(async ([key,source])=>{
    const old=cached[key];
    if(old?.status==='ok' && now-new Date(old.retrievedAt)<source.ttl) return [key,old];
    try {
      let response;
      // Retry NASA transport failures once; do not retry malformed data.
      for (let attempt=0;attempt<(key==='polar'?2:1);attempt++) {
        try {
          response=await fetcher(source.url,{signal:AbortSignal.timeout(12000),
            ...(key==='polar'?{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:nasaRequest(now)}:{})});
          break;
        } catch (error) { if(key!=='polar'||attempt===1) throw error; }
      }
      if(!response.ok) throw new Error('Source returned HTTP '+response.status);
      const raw=await response.text();
      const data=key==='polar'?parsePolar(raw,now):parseAtmosphericMonth(raw,key,now);
      return [key,{name:source.name,url:source.url,infoUrl:key==='polar'?'https://acd-ext.gsfc.nasa.gov/Data_services/met/ann_data.html':source.url,
        status:data.stale?'stale':'ok',retrievedAt:now.toISOString(),data}];
    } catch(error) {
      return [key,{...(old||{}),name:source.name,url:source.url,infoUrl:key==='polar'?'https://acd-ext.gsfc.nasa.gov/Data_services/met/ann_data.html':source.url,
        status:old?.data?'stale':'unavailable',refreshAttemptAt:now.toISOString(),error:error.message}];
    }
  })));
}
const usable = s => s?.status==='ok' && s.data && !s.data.stale;
const rounded = n => finite(n)?Math.round(n*10)/10:null;
export function assessStratosphere(sources) {
  const source=sources.polar, data=source?.data;
  if(!data) return {status:'unavailable',headline:'Polar measurements unavailable',reason:'NASA analyses could not be retrieved. No disruption or coupling conclusion is made.'};
  const latest=data.recent?.at(-1)||data;
  const before=data.recent?.find(d=>Date.parse(latest.date)-Date.parse(d.date)===7*DAY);
  const levels=[10,50,100].map(level=>({level,wind:latest['u'+level],temperatureC:rounded(latest['t'+level]-273.15),
    windChange7d:before?rounded(latest['u'+level]-before['u'+level]):null,
    temperatureChange7d:before?rounded(latest['t'+level]-before['t'+level]):null}));
  const fresh=usable(source), winter=[11,12,1,2,3].includes(Number(latest.date.slice(5,7)));
  let headline=latest.u10<0?'Easterly winds at 10 hPa':'Westerly winds at 10 hPa';
  if(!winter) headline+=' · outside the winter assessment season';
  const upper=levels[0], lower=levels.slice(1);
  // This tests co-occurring changes, not causation or a formal SSW diagnosis.
  const changing=before && upper.windChange7d<=-5 && upper.temperatureChange7d>=5;
  const extending=changing && lower.every(l=>l.windChange7d<=-2 && l.temperatureChange7d>=2);
  const coupling=!before?'Seven-day comparison unavailable':extending?'Concurrent response reaches 100 hPa':changing?'Upper-stratosphere change; lower response not established':'No coherent warming-and-weakening signal across these levels';
  const ao=usable(sources.ao)?sources.ao.data:null;
  return {status:fresh?'ready':'stale',date:latest.date,headline:fresh?headline:'Older polar analysis — current state uncertain',levels,
    reversal:fresh&&winter?latest.u10<0:null,coupling:fresh?coupling:'Current vertical response unavailable',
    reason:'Daily analyzed winds at 60°N and polar-cap temperatures (60–90°N). '+(before?'Changes compare the same measurements seven days apart.':'A complete seven-day pair is required for changes.'),
    interpretation:fresh&&winter&&latest.u10<0?'The wind-reversal ingredient is present. This alone does not establish a major sudden stratospheric warming or a cold outbreak.':'Wind direction and recent changes describe the vortex; they do not establish a major warming event.',
    surfaceContext:ao?'Surface AO '+rounded(ao.value)+' on '+ao.date+' provides separate lower-atmosphere context.':'Surface AO context is unavailable.',
    caveat:'Concurrent changes are an experimental vertical-response check, not proof of downward propagation. No Asheville cold or snow probability is inferred.',
    thresholds:'Seven-day check: 10-hPa wind falls ≥5 m/s and temperature rises ≥5°C; both 50 and 100 hPa must weaken ≥2 m/s and warm ≥2°C for a lower-level response. These are unvalidated display thresholds.'};
}
export function assessEnso(sources) {
  const s=sources.eqsoi,o=sources.olr,n=sources.nino34;
  const current=[s,o,n].every(usable);
  const period=n?.data?.period;
  const soi=s?.data?.recent?.find(r=>r.period===period);
  const olr=o?.data?.recent?.find(r=>r.period===period);
  const phase=finite(n?.data?.value)?(n.data.value>=.5?1:n.data.value<=-.5?-1:0):null;
  const pressure=soi?(soi.value<=-.5?1:soi.value>=.5?-1:0):null;
  const convection=olr?(olr.value<=-5?1:olr.value>=5?-1:0):null;
  const available=current && soi && olr;
  const aligned=available && phase!==0 && pressure===phase && convection===phase;
  const headline=!available?'Matched atmospheric observations unavailable':phase===0?'Ocean anomaly is near neutral':aligned?'Ocean and tropical atmosphere are aligned':'Mixed tropical atmospheric expression';
  const pna=sources.pna;
  const recent=pna?.data?.recent||[];
  const tail=recent.slice(-7);
  const continuous=tail.length===7 && Date.parse(tail.at(-1).date)-Date.parse(tail[0].date)===6*DAY;
  const pnaMean=usable(pna)&&continuous?mean(tail.map(r=>r.value)):null;
  const regional=finite(pnaMean)&&phase!==null&&phase!==0&&available?
    (pnaMean*phase>=.5?'The seven-day PNA sign is broadly consistent with this ENSO phase.':pnaMean*phase<=-.5?'The seven-day PNA sign opposes the usual association with this ENSO phase.':'The seven-day PNA signal is weak or mixed.'):'A current seven-day PNA comparison is unavailable.';
  return {status:available?'ready':([s,o,n].some(x=>x?.status==='stale')?'stale':'unavailable'),headline,period,
    pressure:soi?{value:soi.value,date:soi.date}:null,convection:olr?{value:olr.value,date:olr.date}:null,
    oceanValue:n?.data?.value??null,aligned:Boolean(aligned),pnaMean7d:rounded(pnaMean),pnaStart:continuous?tail[0].date:null,pnaEnd:continuous?tail.at(-1).date:null,regional,
    explanation:'Equatorial SOI measures the Pacific pressure contrast; negative central-Pacific OLR anomalies indicate enhanced convection. Only matching completed months are compared.',
    caveat:'PNA is a broad North American circulation indicator, not a jet-stream map or proof that ENSO caused the pattern. These diagnostics do not change the local ensemble scores.',
    thresholds:'Display thresholds: Niño 3.4 ±0.5°C, equatorial SOI ±0.5 standardized units, OLR ±5 W/m², and seven-day PNA ±0.5. Atmospheric alignment thresholds are experimental, not an official ENSO declaration.'};
}
