import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNOAA,parseUSGS,fetchRiver} from '../lib/biltmore/river.js';
const now=Date.now();
const noaa={primaryName:'Stage',primaryUnits:'ft',secondaryName:'Flow',secondaryUnits:'kcfs',data:[{validTime:new Date(now).toISOString(),primary:1.56,secondary:.0855}]};
test('NOAA backup converts flow units and rejects missing values and wrong units',()=>{assert.equal(parseNOAA(noaa).flow[0].v,85.5);assert.throws(()=>parseNOAA({...noaa,primaryUnits:'m'}));assert.throws(()=>parseNOAA({...noaa,data:[{...noaa.data[0],primary:null}]}));assert.equal(parseNOAA({...noaa,data:[{...noaa.data[0],primary:0,secondary:0}]}).flow[0].v,0);});
test('USGS empty result cannot masquerade as available',()=>assert.throws(()=>parseUSGS({})));
test('river uses observed NOAA backup when USGS fails and rejects old backup',async()=>{const fetchImpl=async url=>{if(url.includes('usgs.gov'))throw Error('timeout');return {ok:true,json:async()=>noaa};};assert.equal((await fetchRiver({fetchImpl,now})).fallback,true);await assert.rejects(fetchRiver({fetchImpl,now:now+86400001}));});
test('continuous readings use Biltmore only and avoid a redundant NOAA request',async()=>{
 const point=(parameter_code,unit_of_measure,value,time=now)=>({properties:{
  monitoring_location_id:'USGS-03451000',parameter_code,unit_of_measure,value,time:new Date(time).toISOString()
 }});
 const features=[point('00065','ft','2.02'),point('00060','ft^3/s','191'),point('00065','ft','2.03',now-900000)];
 const other=point('00065','ft','10');
 other.properties.monitoring_location_id='USGS-OTHER';
 features.push(other);
 const calls=[];
 const result=await fetchRiver({now,fetchImpl:async url=>{
  calls.push(url);
  return {ok:true,json:async()=>({features})};
 }});
 assert.equal(calls.length,1);
 assert.equal(new URL(calls[0]).hostname,'api.waterdata.usgs.gov');
 assert.deepEqual(result.stage.map(p=>p.v),[2.03,2.02]);
 assert.equal(result.flow[0].v,191);
 assert.equal(result.fallback,false);
 features[1].properties.unit_of_measure='kcfs';
 assert.throws(()=>parseUSGS({features}));
});
