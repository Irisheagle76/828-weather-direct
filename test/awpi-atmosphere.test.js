import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePolar,parseAtmosphericMonth,nasaRequest,assessStratosphere,assessEnso,collectAtmosphere} from '../lib/awpi/atmosphere.js';
import {getAssessment,present} from '../lib/awpi/service.js';
import {startAssessmentRefresh} from '../public/js/awpi-refresh.js';
const now=new Date('2026-12-06T13:00:00Z');
const header='MERRA2 MERRA2 MERRA2 MERRA2 MERRA2 MERRA2\nT T T U U U\n60_90 N 60_90 N 60_90 N 60 N 60 N 60 N\n100 hPa 50 hPa 10 hPa 100 hPa 50 hPa 10 hPa\nDate (K) (K) (K) (m/s) (m/s) (m/s)\n----------\n';
const polar=()=>parsePolar(header+'2026-11-28 210 210 210 12 20 35\n2026-12-05 214 215 225 8 15 -2\n2026-12-06 220 220 240 -10 -10 -10',now);
test('NASA parser verifies columns and excludes uncompleted UTC days',()=>{
 const data=polar();assert.equal(data.u10,-2);assert.equal(data.t100,214);assert.equal(data.recent.length,2);
 assert.throws(()=>parsePolar((header+'2026-12-05 214 215 225 8 15 -2').replace('10 hPa','30 hPa'),now),/metadata|units|levels/);
 assert.throws(()=>parsePolar(header+'2026-12-05 999 215 225 8 15 -2',now),/No valid/);
});
test('NASA request stays bounded and works across the year boundary',()=>{
 const params=new URLSearchParams(nasaRequest(new Date('2027-01-02T00:00:00Z')));
 assert.equal(params.get('range_endyr'),'2027');assert.equal(params.get('range_begyr'),'2026');
 assert.equal(params.get('range_endday'),'01');assert.equal(params.get('range_endmon'),'01');assert.equal(params.get('p100'),'on');assert.equal(params.get('south'),null);
});
test('monthly sentinels and unfinished months are not observations',()=>{
 const soi=parseAtmosphericMonth('2026 0 0 0 0 0 0 0 0 0 -2 -3 999.9','eqsoi',now);
 assert.equal(soi.period,'2026-11');assert.equal(soi.value,-3);
 const olr=parseAtmosphericMonth('YR MON CPOLR\n2026 11 -44.64\n2026 12 -99.99','olr',now);
 assert.equal(olr.period,'2026-11');
 assert.throws(()=>parseAtmosphericMonth('2026 12 0','olr',now),/No valid/);
});
test('vertical response needs measured changes at both lower levels',()=>{
 const data=polar();
 const result=assessStratosphere({polar:{status:'ok',data}});
 assert.equal(result.reversal,true);assert.match(result.coupling,/reaches 100/);
 data.recent[1].t100=210;
 assert.match(assessStratosphere({polar:{status:'ok',data}}).coupling,/not established/);
 assert.equal(assessStratosphere({polar:{status:'stale',data}}).reversal,null);
});
test('summer reversal is not called a winter event and missing week is explicit',()=>{
 const data=polar();data.recent=[{...data.recent[1],date:'2026-07-01'}];
 const r=assessStratosphere({polar:{status:'ok',data}});
 assert.equal(r.reversal,null);assert.match(r.coupling,/unavailable/);
});
function enso() {
 const p='2026-11',date='2026-11-30';
 return {nino34:{status:'ok',data:{period:p,date,value:2}},
  eqsoi:{status:'ok',data:{date,recent:[{period:p,date,value:-2}]}},
  olr:{status:'ok',data:{date,recent:[{period:p,date,value:-20}]}},
  pna:{status:'ok',data:{recent:Array.from({length:7},(_,i)=>({date:'2026-11-'+(24+i),value:1}))}}};
}
test('ENSO alignment requires matching months and fresh pressure and convection',()=>{
 const s=enso();assert.equal(assessEnso(s).aligned,true);assert.equal(assessEnso(s).pnaMean7d,1);
 s.olr.data.recent[0].period='2026-10';assert.equal(assessEnso(s).status,'unavailable');
 s.olr.status='stale';assert.equal(assessEnso(s).status,'stale');
});
test('opposing convection yields mixed expression, not ocean-only alignment',()=>{
 const s=enso();s.olr.data.recent[0].value=20;assert.equal(assessEnso(s).aligned,false);
 assert.match(assessEnso(s).headline,/Mixed/);
});
test('source outage retains real dated observations and marks them stale',async()=>{
 const data=polar();const result=await collectAtmosphere({now,cached:{polar:{status:'ok',retrievedAt:'2026-11-01T00:00:00Z',data}},fetcher:async()=>{throw new Error('offline');}});
 assert.equal(result.polar.status,'stale');assert.equal(result.polar.retrievedAt,'2026-11-01T00:00:00Z');
 assert.equal(result.polar.data.date,'2026-12-05');assert.equal(result.eqsoi.status,'unavailable');
});
test('cached sources are aged on presentation, not only on successful downloads',()=>{
 const s=enso();const r=present({generatedAt:now.toISOString(),days:[{date:'2026-12-06'}],sources:{polar:{status:'ok',data:{...polar(),date:'2026-11-01'}}}},now);
 assert.equal(r.sources.polar.status,'stale');assert.equal(r.stratosphere.status,'stale');
});
test('failed refresh state survives subsequent requests without hammering feeds',async()=>{
 const cached={generatedAt:'2026-12-06T09:00:00Z',days:[{date:'2026-12-06'}],status:'ready'};
 const state={attemptedAt:'2026-12-06T12:59:00Z',error:'offline'};
 const r=await getAssessment({now,store:{get:async key=>key==='latest'?cached:state},fetcher:async()=>assert.fail('backoff')});
 assert.equal(r.refreshError,'offline');assert.equal(r.generatedAt,cached.generatedAt);
});
test('browser keeps polling pending updates, then returns to five-minute checks',async()=>{
 const tasks=new Map();let id=0,calls=0,seen=[];
 const client=startAssessmentRefresh({fetcher:async()=>({json:async()=>({status:'ready',refreshing:++calls<3})}),
  onData:d=>seen.push(d),onError:assert.fail,visibility:null,schedule:(fn,ms)=>{tasks.set(++id,{fn,ms});return id;},cancel:key=>tasks.delete(key)});
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 await tick();assert.equal([...tasks.values()][0].ms,20000);
 await [...tasks.values()][0].fn();assert.equal(calls,2);assert.equal([...tasks.values()][0].ms,20000);
 await [...tasks.values()][0].fn();assert.equal(calls,3);assert.equal([...tasks.values()][0].ms,300000);
 client.stop();assert.equal(tasks.size,0);
});
