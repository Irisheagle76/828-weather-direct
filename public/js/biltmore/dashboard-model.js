import {change} from './rules.js';
export const finite=Number.isFinite;
export function freshness(source,time,maxAge,now=Date.now()) {
 const t=typeof time==='number'?time:Date.parse(time);
 if(!source||source.unavailable||!finite(t))return 'unavailable';
 return source.stale||now-t>maxAge||t-now>60000?'stale':'current';
}
export function dashboardModel(d={},now=Date.now()) {
 const valid=ps=>(ps||[]).filter(p=>finite(p.t)&&finite(p.v)&&p.t<=now+60000).sort((a,b)=>a.t-b.t);
 const points=valid(d.river?.stage),stage=points.at(-1),flow=valid(d.river?.flow).at(-1),o=d.primary?.observation||{};
 const riverState=freshness(d.river,stage?.t,86400000,now),flowState=freshness(d.river,flow?.t,86400000,now),weatherState=freshness(d.primary,o.observedAt,600000,now);
 const rain=d.rainfall||{},isLocal=rain.stationId==='237451'&&!rain.demo;
 const rainState=isLocal?freshness(rain,rain.observedAt,900000,now):'unavailable';
 const rate=rainState==='current'&&finite(rain.rainRateInHr)&&rain.rainRateInHr>=0?rain.rainRateInHr:null;
 const cats=freshness(d.noaa,d.noaa?.fetchedAt,7200000,now)==='current'?d.noaa.categories:null;
 const delta=riverState==='current'?change(points,1):null,delta3=riverState==='current'?change(points,3):null;
 const forecast=d.forecast||{},forecastState=freshness(forecast,forecast.issuedTime,86400000,now);
 // Future guidance is intentionally not filtered as an observation.
 const fp=(forecast.points||[]).filter(p=>finite(p.t)&&finite(p.v)&&p.t>=now).sort((a,b)=>a.t-b.t);
 const peak=forecastState==='current'&&fp.length?Math.max(...fp.map(p=>p.v)):null;
 const peakAt=finite(peak)?fp.find(p=>p.v===peak).t:null,flat=fp.length>0&&fp.every(p=>p.v===fp[0].v);
 const alertState=freshness(d.alerts,d.alerts?.fetchedAt,900000,now);
 const alerts=alertState==='current'?(d.alerts.items||[]).filter(a=>Date.parse(a.expires)>now):[];
 const strikeTime=o.lightningStrikeLastAt,hasStrike=finite(strikeTime)&&strikeTime>0&&strikeTime<=now+60000;
 const recentStrike=weatherState==='current'&&hasStrike&&now-strikeTime<=1800000;
 return {stage,flow,points,riverState,flowState,o,weatherState,rain,rainState,rate,cats,delta,delta3,forecast,forecastState,peak,peakAt,flat,alertState,alerts,hasStrike,recentStrike,
 riverAttention:riverState==='current'&&finite(cats?.action)&&stage.v>=cats.action,
 lightningAttention:weatherState==='current'&&(recentStrike||(finite(o.lightningStrikes1h)&&o.lightningStrikes1h>0))};
}

export function assess(m,now=Date.now()){
 const recent=m.riverState==='current'&&now-m.stage.t<=2*3600000;
 const level=recent?m.stage.v:null;
 const {action,minor}=m.cats||{};
 const marks=finite(action)&&finite(minor)&&minor>action;
 const peak=m.forecast.units==='ft'?m.peak:null;
 const changeFt=recent?m.delta?.value:null;
 const trend=!finite(changeFt)?'Trend unavailable':changeFt>.02?'Rising':changeFt<-.02?'Falling':'Nearly steady';
 const warning=m.alerts.find(a=>/warning/i.test(a.event));
 const alert=warning||m.alerts[0];
 const flood=recent&&marks&&level>=minor;
 const elevated=recent&&marks&&level>=action;
 const expected=marks&&finite(peak)&&peak>=action;
 const limited=!recent||!marks||!finite(changeFt)||!finite(peak)||m.alertState!=='current'||!finite(m.rate)||m.weatherState!=='current';
 let title='The river is below action stage.',kind='Quiet conditions',tone='normal';
 if(flood){title='The river is at or above flood stage.';kind='Flood stage reached';tone='danger';}
 else if(alert){title=alert.event+' in effect.';kind='Official NWS alert';tone=warning?'danger':'watch';}
 else if(elevated||expected||m.lightningAttention||m.rate>=.3||trend==='Rising'){
  kind='Situation to watch';tone='watch';
  title=elevated?'The river has reached action stage.':expected?'NOAA forecasts a rise to '+(peak>=minor?'flood':'action')+' stage.':m.lightningAttention?'Lightning was detected recently.':m.rate>=.3?'Rain is falling at the village station.':'The river is rising.';
 }else if(limited){kind='Limited information';tone='limited';title='Some readings need an update.';}
 else if(m.rate>0){kind='Rain at the station';title='Rain is falling in Biltmore Village.';}
 else if(trend==='Falling'){kind='River receding';title='The river is falling below action stage.';}
 const river=!recent?'A recent river reading is unavailable.':!marks?'River thresholds are unavailable.':'The gauge is '+Math.abs(level-minor).toFixed(2)+' ft '+(level>=minor?'at or above':'below')+' flood stage.';
 const next=warning||flood?'Follow local emergency instructions and avoid flooded roads.':!finite(peak)?'The river forecast is unavailable.':marks&&peak>=action?'Check the forecast timing below and monitor official warnings.':marks?'NOAA’s river forecast stays below action stage.':'Check NOAA for the latest outlook.';
 return {kind,title,tone,trend:trend+(finite(changeFt)?' · past hour at gauge':''),detail:river+' '+next};
}
