const USGS='https://api.waterdata.usgs.gov/ogcapi/v0/collections/continuous/items';
const NOAA='https://api.water.noaa.gov/nwps/v1/gauges/bltn7/stageflow/observed';
const numeric=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
export function parseUSGS(d){
 const series=(code,unit)=>(d.features||[]).map(f=>f.properties)
  .filter(p=>p?.monitoring_location_id==='USGS-03451000' && p.parameter_code===code &&
    p.unit_of_measure===unit && numeric(p.value) && Number(p.value)!==-999999)
  .map(p=>({t:Date.parse(p.time),v:Number(p.value)}))
  .filter(p=>Number.isFinite(p.t)).sort((a,b)=>a.t-b.t);
 const stage=series('00065','ft'),flow=series('00060','ft^3/s');
 if(!stage.length||!flow.length)throw Error('Incomplete USGS observations');
 return {stage,flow,source:'USGS',fallback:false};
}
export function parseNOAA(d){
 if(d.primaryName!=='Stage'||d.primaryUnits!=='ft'||d.secondaryName!=='Flow'||!['kcfs','cfs'].includes(d.secondaryUnits))throw Error('Unsupported observation units');
 const points=(d.data||[]).filter(p=>Number.isFinite(Date.parse(p.validTime))).sort((a,b)=>Date.parse(a.validTime)-Date.parse(b.validTime));
 const stage=points.filter(p=>numeric(p.primary)).map(p=>({t:Date.parse(p.validTime),v:Number(p.primary)}));
 const flow=points.filter(p=>numeric(p.secondary)&&Number(p.secondary)>=0).map(p=>({t:Date.parse(p.validTime),v:Number(p.secondary)*(d.secondaryUnits==='kcfs'?1000:1)}));
 if(!stage.length||!flow.length)throw Error('Incomplete NOAA observations');return {stage,flow,source:'NOAA/NWS observed',fallback:true};
}
export async function fetchRiver({fetchImpl=fetch,now=Date.now()}={}){
 const start=now-48*3600000;
 const url=USGS+'?monitoring_location_id=USGS-03451000&parameter_code=00065,00060&datetime='+
   new Date(start).toISOString()+'/..&limit=1000&f=json';
 async function request(endpoint,parse,timeout){
  const r=await fetchImpl(endpoint,{signal:AbortSignal.timeout(timeout),headers:{'User-Agent':'828WeatherDirect (https://avlweather.com)'}});
  if(!r.ok)throw Error('River source unavailable');
  const data=parse(await r.json());
  for(const key of ['stage','flow']){
   const t=data[key].at(-1).t;
   if(t>now+60000||now-t>86400000)throw Error('River source out of date');
   data[key]=data[key].filter(p=>p.t>=start);
  }
  return data;
 }
 try{return await request(url,parseUSGS,3000);}
 catch(primary){
  try{return await request(NOAA,parseNOAA,6000);}
  catch(backup){throw new AggregateError([primary,backup],'Both river observation sources unavailable');}
 }
}
