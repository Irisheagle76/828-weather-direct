import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardModel,alertTiming,alertWindowLabel} from '../public/js/biltmore/dashboard-model.js';
const now=Date.parse('2026-11-19T20:00:00Z'),iso=t=>new Date(t).toISOString();
const data=()=>({river:{stage:[{t:now-3600000,v:2},{t:now,v:2.1}],flow:[{t:now,v:40}]},noaa:{fetchedAt:iso(now),categories:{action:9,minor:10}},primary:{observation:{observedAt:iso(now),lightningStrikes1h:0,lightningStrikeLastAt:now-86400000,lightningStrikeDistanceMi:4}},rainfall:{stationId:'237451',observedAt:iso(now),rainRateInHr:0},alerts:{fetchedAt:iso(now),items:[]},forecast:{issuedTime:iso(now),points:[{t:now+3600000,v:3},{t:now+7200000,v:4}]}});
test('missing readings are unavailable, never zero or an all-clear',()=>{const m=dashboardModel({},now);assert.equal(m.rate,null);assert.equal(m.alertState,'unavailable');assert.equal(m.riverState,'unavailable');assert.equal(m.peak,null);});
test('measured rain zero is valid; demo, wrong station and stale rates are rejected',()=>{assert.equal(dashboardModel(data(),now).rate,0);for(const patch of [{demo:true},{stationId:'127602'},{observedAt:iso(now-16*60000)},{unavailable:true},{rainRateInHr:-1}]){const d=data();Object.assign(d.rainfall,patch);assert.equal(dashboardModel(d,now).rate,null);}});
test('river change and future crest are distinct; stale thresholds cannot trigger attention',()=>{const d=data(),m=dashboardModel(d,now);assert.ok(Math.abs(m.delta.value-.1)<1e-9);assert.equal(m.peak,4);assert.equal(m.peakAt,now+7200000);d.river.stage.at(-1).v=11;assert.equal(dashboardModel(d,now).riverAttention,true);d.noaa.stale=true;assert.equal(dashboardModel(d,now).riverAttention,false);d.forecast.issuedTime=iso(now-25*3600000);assert.equal(dashboardModel(d,now).peak,null);});
test('old lightning distance is historical, not a recent threat',()=>{const d=data();assert.equal(dashboardModel(d,now).recentStrike,false);assert.equal(dashboardModel(d,now).lightningAttention,false);d.primary.observation.lightningStrikeLastAt=now-60000;assert.equal(dashboardModel(d,now).recentStrike,true);d.primary.stale=true;assert.equal(dashboardModel(d,now).lightningAttention,false);});
test('expired warnings and unavailable alert feeds do not appear active',()=>{const d=data();d.alerts.items=[{event:'Flood Warning',expires:iso(now-1)},{event:'Flood Watch',expires:iso(now+3600000)}];assert.equal(dashboardModel(d,now).alerts.length,1);d.alerts.stale=true;assert.equal(dashboardModel(d,now).alerts.length,0);assert.equal(dashboardModel(d,now).alertState,'stale');});

test('river level and flow age warning begins only after 24 hours',()=>{
 for(const age of [3600000,2*3600000,86400000,86400001]){
  const d=data();d.river.stage=[{t:now-age,v:2}];d.river.flow=[{t:now-age,v:40}];
  const m=dashboardModel(d,now),expected=age>86400000?'stale':'current';
  assert.equal(m.riverState,expected);assert.equal(m.flowState,expected);
 }
 const d=data();d.river.unavailable=true;assert.equal(dashboardModel(d,now).riverState,'unavailable');
});
import {assess} from '../public/js/biltmore/dashboard-model.js';
test('summary separates missing data, river thresholds and official warnings',()=>{
 const d=data();d.forecast.units='ft';d.river.stage[0].v=2.1;
 const read=()=>assess(dashboardModel(d,now),now);
 assert.equal(read().tone,'normal');
 d.forecast.points[0].v=11;assert.equal(read().tone,'watch');
 d.alerts.items=[{event:'Flash Flood Warning',expires:iso(now+60000)}];assert.equal(read().tone,'danger');
 d.alerts.items=[];d.forecast.points[0].v=3;d.river.stage.forEach(p=>p.t-=10800000);
 assert.equal(read().tone,'limited');
 assert.equal(assess(dashboardModel({},now),now).tone,'limited');
});

// Dec. 22, 2026: issued watch starts after the current message expires.
test('future watch shows event onset/end, never message expiration as event end',()=>{
 const before=Date.parse('2026-12-22T18:15:00Z'),onset='2026-12-23T06:00:00Z',ends='2026-12-24T18:00:00Z';
 const alert={event:'Flood Watch',sent:'2026-12-22T16:17:00Z',effective:'2026-12-22T16:17:00Z',onset,ends,expires:'2026-12-23T01:30:00Z'};
 const d={alerts:{fetchedAt:iso(before),items:[alert]}};
 const m=dashboardModel(d,before);
 assert.equal(m.alerts.length,1);assert.equal(alertTiming(alert,before),'upcoming');
 assert.match(assess(m,before).title,/issued — starts later/);
 assert.equal(assess(m,before).tone,'watch');
 assert.equal(alertWindowLabel(alert,t=>t,before),'Starts '+onset+' · Until '+ends);
 assert.equal(dashboardModel({...d,alerts:{...d.alerts,fetchedAt:alert.expires}},Date.parse(alert.expires)).alerts.length,0);
 const renewed={...alert,expires:'2026-12-24T19:00:00Z'};
 const at=Date.parse(onset);
 const active=dashboardModel({alerts:{fetchedAt:onset,items:[renewed]}},at);
 assert.equal(assess(active,at).title,'Flood Watch in effect.');
 assert.equal(alertWindowLabel(renewed,t=>t,at),'Until '+ends);
 assert.equal(dashboardModel({alerts:{fetchedAt:ends,items:[renewed]}},Date.parse(ends)).alerts.length,0);
 assert.equal(dashboardModel({alerts:{fetchedAt:onset,items:[]}},at).alerts.length,0);
});
test('unknown or open-ended event timing never treats message expiry as event end',()=>{
 const d=data(),a={event:'Flood Watch',effective:iso(now-60000),expires:iso(now+60000)};
 d.alerts.items=[a];let m=dashboardModel(d,now);
 assert.equal(alertTiming(a,now),'unknown');
 assert.equal(assess(m,now).title,'Flood Watch issued — check timing.');
 assert.equal(alertWindowLabel(a,t=>t,now),'Check NWS for start time');
 const open={...a,onset:iso(now-1000)};
 assert.equal(alertTiming(open,now),'active');
 assert.equal(alertWindowLabel(open,t=>t,now),'End time not supplied');
 const malformed={...a,onset:iso(now+1000),ends:iso(now-1)};
 assert.equal(alertTiming(malformed,now),'expired');
});
test('active warning outranks upcoming watches; stale and canceled feeds are not current alerts',()=>{
 const d=data(),watch={event:'Flood Watch',onset:iso(now+3600000),ends:iso(now+7200000),expires:iso(now+60000)},
 warning={event:'Flash Flood Warning',onset:iso(now-1000),ends:iso(now+1000000),expires:iso(now+60000)};
 d.alerts.items=[watch,warning];
 assert.equal(assess(dashboardModel(d,now),now).title,'Flash Flood Warning in effect.');
 d.alerts.stale=true;assert.equal(dashboardModel(d,now).alerts.length,0);
 d.alerts.stale=false;d.alerts.items=[];assert.equal(dashboardModel(d,now).alerts.length,0);
});
