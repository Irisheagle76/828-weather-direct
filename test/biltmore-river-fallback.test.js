import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNOAA,parseUSGS,fetchRiver} from '../lib/biltmore/river.js';
const now=Date.now();
const noaa={primaryName:'Stage',primaryUnits:'ft',secondaryName:'Flow',secondaryUnits:'kcfs',data:[{validTime:new Date(now).toISOString(),primary:1.56,secondary:.0855}]};
test('NOAA backup converts flow units and rejects missing values and wrong units',()=>{assert.equal(parseNOAA(noaa).flow[0].v,85.5);assert.throws(()=>parseNOAA({...noaa,primaryUnits:'m'}));assert.throws(()=>parseNOAA({...noaa,data:[{...noaa.data[0],primary:null}]}));assert.equal(parseNOAA({...noaa,data:[{...noaa.data[0],primary:0,secondary:0}]}).flow[0].v,0);});
test('USGS empty result cannot masquerade as available',()=>assert.throws(()=>parseUSGS({})));
test('river uses observed NOAA backup when USGS fails and rejects old backup',async()=>{const fetchImpl=async url=>{if(url.includes('usgs.gov'))throw Error('timeout');return {ok:true,json:async()=>noaa};};assert.equal((await fetchRiver({fetchImpl,now})).fallback,true);await assert.rejects(fetchRiver({fetchImpl,now:now+86400001}));});
