const USGS='https://waterservices.usgs.gov/nwis/iv/?format=json&sites=03451000&parameterCd=00065,00060&period=P2D&siteStatus=all';
const NOAA='https://api.water.noaa.gov/nwps/v1/gauges/bltn7/stageflow/observed';
const numeric=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v));
export function parseUSGS(d){
 const series=code=>{const s=d.value?.timeSeries?.find(s=>s.variable?.variableCode?.some(c=>c.value===code));return (s?.values?.[0]?.value||[]).filter(p=>numeric(p.value)&&Number(p.value)!==Number(s.variable.noDataValue)).map(p=>({t:Date.parse(p.dateTime),v:Number(p.value)})).filter(p=>Number.isFinite(p.t)).sort((a,b)=>a.t-b.t);};
 const stage=series('00065'),flow=series('00060');if(!stage.length||!flow.length)throw Error('Incomplete USGS observations');return {stage,flow,source:'USGS',fallback:false};
}
export function parseNOAA(d){
 if(d.primaryName!=='Stage'||d.primaryUnits!=='ft'||d.secondaryName!=='Flow'||!['kcfs','cfs'].includes(d.secondaryUnits))throw Error('Unsupported observation units');
 const points=(d.data||[]).filter(p=>Number.isFinite(Date.parse(p.validTime))).sort((a,b)=>Date.parse(a.validTime)-Date.parse(b.validTime));
 const stage=points.filter(p=>numeric(p.primary)).map(p=>({t:Date.parse(p.validTime),v:Number(p.primary)}));
 const flow=points.filter(p=>numeric(p.secondary)&&Number(p.secondary)>=0).map(p=>({t:Date.parse(p.validTime),v:Number(p.secondary)*(d.secondaryUnits==='kcfs'?1000:1)}));
 if(!stage.length||!flow.length)throw Error('Incomplete NOAA observations');return {stage,flow,source:'NOAA/NWS observed',fallback:true};
}
export async function fetchRiver({fetchImpl=fetch,now=Date.now()}={}){
 async function request(url,parse){const r=await fetchImpl(url,{signal:AbortSignal.timeout(12000),headers:{'User-Agent':'828WeatherDirect (https://avlweather.com)'}});if(!r.ok)throw Error('River source unavailable');const data=parse(await r.json());for(const points of [data.stage,data.flow]){const t=points.at(-1).t;if(t>now+60000||now-t>86400000)throw Error('River source out of date');}return data;}
 const [usgs,noaa]=await Promise.allSettled([request(USGS,parseUSGS),request(NOAA,parseNOAA)]);
 if(usgs.status==='fulfilled')return usgs.value;
 if(noaa.status==='fulfilled')return noaa.value;
 throw Error('Both river observation sources unavailable');
}
