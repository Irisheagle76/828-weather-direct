import test from "node:test";
import assert from "node:assert/strict";
import { checkPipelineHealth } from "../lib/pipeline-health/service.js";
import { createHandler } from "../lib/api-routes/admin/pipeline-health.js";
const now = Date.parse("2026-12-21T17:00:00Z");
const min = 60_000;
const at = (minutes = 0) => new Date(now - minutes * min).toISOString();
const current = (minutes = 1) => ({ timestamp:now-minutes*min, air_temperature:6 });
const region = { forecastDate:"2026-12-21", generatedAt:at(60), points:Array.from({length:1000},()=>({})), spacingDegrees:.25, analysis:{ missingPointCount:0,landPointCount:1000 } };
function fixtures() {
  return {
    "tempest/device": { station_observation:current(),downtown_station:current(),current_conditions:current() },
    "weather": { hourly:Array.from({length:26},(_,i)=>({ timestamp:now+i*60*min,temperatureF:40 })) },
    "biltmore/current": {
      primary:{observation:{observedAt:at(2),temperatureF:45},fetchedAt:at(1)},
      rainfall:{observedAt:at(2),fetchedAt:at(1),demo:false,rainRateInHr:0,rolling:{1:{inches:0,coverage:1},3:{inches:0,coverage:1},6:{inches:0,coverage:1}}},
      river:{stage:[{t:now-15*min,v:2}],flow:[{t:now-20*min,v:60}],fetchedAt:at(1),fallback:false},
      forecast:{points:[{t:now+60*min,v:2}],issuedTime:at(120),fetchedAt:at(1)},
      alerts:{items:[],fetchedAt:at(1)},radar:{validTime:at(5),fetchedAt:at(1)} },
    "hiking/current":{generatedAt:at(2),quality:{requestedStations:1,status:"fresh",fallbackStations:0},stations:[{name:"Mount Mitchell",observedAt:at(3),temperatureF:35,retrievalMode:"live",health:{usable:true,status:"healthy",maxAgeMinutes:90}}]},
    "se-feelscore": structuredClone(region),
    "sky/current": {cameraRegistry:[{id:"a",name:"Downtown",enabled:true}],observations:[{source:"a",timestamp:at(2),quality:"good",available:true,timestampBasis:"manifest"}]},
    artifact: structuredClone(region)
  };
}
async function run(data = fixtures(), failures = {}) {
  const urls = [];
  const snapshot = await checkPipelineHealth({ clock:()=>now,fetcher:async (url,opts)=>{
    urls.push(url);assert.equal(opts.redirect,"error");assert.equal(opts.cache,"no-store");assert.equal(opts.headers.Cookie,undefined);
    const parsed=new URL(url),id=parsed.hostname==="raw.githubusercontent.com"?"artifact":parsed.searchParams.get("route");
    if(failures[id]==="throw")throw new Error("sensitive_token=secret");
    const status=failures[id]||200;
    return {ok:status>=200&&status<300,status,json:async()=>data[id]};
  } });
  assert.equal(urls.length,7);
  assert.equal(snapshot.rows.length,12);
  return Object.fromEntries(snapshot.rows.map(r=>[r.id,r]));
}
test("fresh real payloads; hourly remains unverified without generation time",async()=>{
  const rows=await run();
  assert.equal(rows.weather.status,"unknown");
  for(const r of Object.values(rows).filter(r=>r.id!=="weather"))assert.equal(r.status,"healthy",r.id);
  assert.equal(rows.river.sourceAt,at(20));assert.equal(rows.alerts.fetchedAt,at(1));assert.equal(rows.alerts.sourceAt,null);
  assert.match(rows.feelscore.detail,/matches/);assert.equal(rows.feelscore.sourceAt,at(60));
});
test("fresh HTTP response cannot hide stale source, demo rainfall, partial coverage or old issue time",async()=>{
  const f=fixtures();f["tempest/device"].station_observation=current(45);
  f["tempest/device"].downtown_station=null;
  f["biltmore/current"].rainfall.demo=true;
  f["biltmore/current"].river.fallback=true;
  f["biltmore/current"].forecast.issuedTime=at(1500);
  f["biltmore/current"].alerts.stale=true;
  const r=await run(f);
  assert.equal(r["tempest-home"].status,"stale");assert.equal(r["tempest-downtown"].status,"failed");
  assert.equal(r.rain.status,"failed");assert.equal(r.river.status,"degraded");
  assert.equal(r["river-forecast"].status,"stale");assert.equal(r.alerts.status,"stale");
});
test("zero rain is valid while missing accumulation window is degraded",async()=>{
  const f=fixtures();f["biltmore/current"].rainfall.rolling[3]={inches:null,coverage:.5};
  const r=await run(f); assert.equal(r.rain.status,"degraded");assert.match(r.rain.detail,/incomplete/);
});
test("hiking rechecks actual observation age and reports partial HTTP 206",async()=>{
  const f=fixtures();f["hiking/current"].stations[0].observedAt=at(95);
  const r=await run(f,{"hiking/current":206});assert.equal(r.hiking.status,"failed");
  assert.equal(r.hiking.httpStatus,206);assert.equal(r.hiking.children[0].status,"stale");
});
test("night is expected only when frame not stale; received time is not capture verification",async()=>{
  const f=fixtures();const o=f["sky/current"].observations[0];o.quality="night";
  assert.equal((await run(f)).sky.status,"expected");
  o.timestamp=at(25);assert.equal((await run(f)).sky.status,"failed");
  o.timestamp=at(1);o.quality="good";o.timestampBasis="received";
  assert.equal((await run(f)).sky.status,"degraded");
});
test("FEELSCORE generation mismatch and unverifiable source are distinct",async()=>{
  const f=fixtures();f.artifact.generatedAt=at(10);
  assert.equal((await run(f)).feelscore.status,"degraded");
  assert.equal((await run(f,{artifact:503})).feelscore.status,"unknown");
  f["se-feelscore"].forecastDate="2026-12-20";
  assert.equal((await run(f)).feelscore.status,"failed");
});
test("one failed endpoint does not suppress others or expose raw errors",async()=>{
  const r=await run(fixtures(),{"biltmore/current":"throw","tempest/device":503});
  assert.equal(r.rain.status,"failed");assert.equal(r["tempest-home"].httpStatus,503);
  assert.equal(r.feelscore.status,"healthy");assert.ok(!JSON.stringify(r).includes("sensitive_token"));
});
test("missing times and future observations are not healthy",async()=>{
  const f=fixtures();delete f["tempest/device"].station_observation.timestamp;
  f["tempest/device"].downtown_station=current(-10);
  const r=await run(f);assert.equal(r["tempest-home"].status,"unknown");assert.equal(r["tempest-downtown"].status,"failed");
});
function response(){return {headers:{},code:null,value:null,setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(v){this.value=v;return this}};}
test("API denies unauthenticated and malformed cookies, rejects writes, checks only after valid login",async()=>{
  const prior=process.env.ADMIN_SESSION_SECRET;process.env.ADMIN_SESSION_SECRET="test-private-secret";
  let called=0;const handler=createHandler({check:async()=>{called++;return {rows:[]}}});
  try{
    for(const cookie of ["","828_admin_session=%E0%A4%A","828_admin_session=wrong"]){const res=response();await handler({method:"GET",headers:{cookie}},res);assert.equal(res.code,401);assert.equal(res.headers["Cache-Control"],"private, no-store");}
    const write=response();await handler({method:"POST",headers:{cookie:"828_admin_session=test-private-secret"}},write);assert.equal(write.code,405);assert.equal(called,0);
    const res=response();await handler({method:"GET",headers:{cookie:"828_admin_session=test-private-secret"}},res);assert.equal(res.code,200);assert.equal(called,1);assert.equal(res.headers.Vary,"Cookie");
  }finally{if(prior===undefined)delete process.env.ADMIN_SESSION_SECRET;else process.env.ADMIN_SESSION_SECRET=prior;}
});
