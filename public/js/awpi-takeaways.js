const finite = n => typeof n === 'number' && Number.isFinite(n);
export function panelTakeaways(data) {
 const p=data.stratosphere,e=data.ensoExpression,s=data.sources||{};
 let polar={title:'Checking the polar vortex',body:'We’re checking the latest measurements high above the Arctic.'};
 if(p?.status==='stale') polar={title:'The polar-vortex update is out of date',body:'Older measurements cannot tell us what the vortex is doing now.'};
 else if(p?.status==='unavailable') polar={title:'Polar-vortex data is unavailable',body:'We can’t assess this signal until fresh measurements return.'};
 else if(p?.status==='ready') {
  if(p.reversal===true) polar={title:'Winds have reversed high above the Arctic',body:'This is a notable change, but it does not guarantee cold or snow in Asheville.'};
  else if(p.coupling?.startsWith('Concurrent')) polar={title:'Warming and weakening extend lower in the atmosphere',body:'Changes are appearing at several heights. That still does not establish an Asheville cold or snow threat.'};
  else if(p.coupling?.startsWith('Upper')) polar={title:'The upper vortex is warming and weakening',body:'A matching change lower down has not been established. Local impacts remain uncertain.'};
  else if(p.coupling?.startsWith('No coherent')) polar={title:'No clear warming or weakening signal',body:'The measurements do not show a coordinated change across atmospheric levels. This does not rule out cold or snow from other weather patterns.'};
  else polar={title:'Not enough data to judge the recent change',body:'Current measurements are available, but the seven-day comparison is incomplete.'};
 }
 let enso={title:'Checking the Pacific pattern',body:'We’re comparing ocean temperatures with how the atmosphere is responding.'};
 if(e?.status==='stale'||e?.status==='unavailable') enso={title:'The Pacific picture is incomplete',body:'Fresh, matching observations are needed before we can describe the atmosphere’s response.'};
 else if(e?.status==='ready') enso=e.aligned?
  {title:e.oceanValue>0?'The atmosphere is responding to El Niño':'The atmosphere is responding to La Niña',body:'Ocean temperatures, pressure, and tropical clouds tell a consistent story. This is background context—not a snow forecast for Asheville.'}:
  {title:'The Pacific signals are mixed',body:'The ocean and atmosphere are not showing a clear, consistent ENSO pattern. Local weather still depends on the timing of cold air and moisture.'};
 const usable=['ao','nao','pna'].every(k=>s[k]?.status==='ok' && finite(s[k]?.data?.value));
 const v=usable?['ao','nao','pna'].map(k=>s[k].data.value):[];
 let circulation={title:'The broader pattern is still uncertain',body:'These large-scale measurements are unavailable or out of date. Check the local forecast above.'};
 if(usable) circulation={title:v.every(n=>n>=.5)?'The large-scale signals point in different directions':v[0]<=-.5&&v[1]<=-.5&&v[2]>=.5?'Some large-scale ingredients favor a colder pattern':'No clear agreement in the large-scale pattern',
 body:'These three indicators describe different parts of the atmosphere. They are background clues, not a forecast of snow or cold in Asheville.'};
 const t=data.trends?.find(t=>t.lagDays===1);
 let trend={title:'Not enough history to compare yet',body:'A comparison will appear when enough matching forecast dates have been saved.'};
 if(t && ['cold','storm','snow'].every(k=>finite(t.delta?.[k]))) {
  const values=['cold','storm','snow'].map(k=>t.delta[k]);
  trend={title:values.every(v=>Math.abs(v)<5)?'Little change since yesterday':'The outlook has shifted since yesterday',
    body:values.every(v=>Math.abs(v)<5)?'Average cold, moisture, and snow support changed by fewer than 5 points across the same forecast dates. Individual days can still change.':
    ['cold','storm','snow'].map((k,i)=>['Cold','Moisture','Snow'][i]+' support '+(Math.abs(t.delta[k])<5?'changed little':t.delta[k]>0?'increased':'decreased')).join('; ')+'. This compares averages across shared forecast dates, not peak scores.'};
 }
 if(data.stale||data.status==='stale'||data.refreshError) trend={title:'The latest trend needs a fresh update',body:'The saved comparison is shown below. Don’t treat it as a newly calculated change.'};
 // Qualitative context labels; they do not change AWPI scores or imply probabilities.
 const badge=(panel,label,tone,note)=>Object.assign(panel,{qualifier:{label,tone,note}});
 badge(polar,'Unavailable','unknown','Fresh measurements and a complete comparison are needed.');
 if(p?.status==='ready') {
  if(p.reversal || p.coupling?.startsWith('Concurrent') || p.coupling?.startsWith('Upper'))
   badge(polar,'Uncertain — watch for changes','mixed','A disruption is evident, but added support for Asheville winter weather is not established.');
  else if(p.coupling?.startsWith('No coherent'))
   badge(polar,'Neutral — no added support','neutral','No added support from a warming or weakening vortex is evident. Other patterns can still bring winter weather.');
 }
 badge(enso,'Unavailable','unknown','Fresh, matching Pacific observations are needed.');
 if(e?.status==='ready') badge(enso,e.aligned?'Uncertain — background influence':'Mixed','mixed',e.aligned?
  'An established ENSO pattern alone does not establish favorable or unfavorable local snow conditions.':
  'The ocean and atmosphere are not giving a consistent signal.');
 badge(circulation,'Unavailable','unknown','All three indicators must have current usable readings.');
 if(usable) {
  const directions=[-v[0],-v[1],v[2]];
  const favorable=directions.filter(n=>n>=.5).length, unfavorable=directions.filter(n=>n<=-.5).length;
  const label=favorable&&unfavorable?'Mixed':favorable===3?'Favorable':unfavorable===3?'Unfavorable':favorable?'Slightly favorable':unfavorable?'Slightly unfavorable':'Neutral';
  const tone=favorable&&unfavorable?'mixed':favorable?'favorable':unfavorable?'unfavorable':'neutral';
  badge(circulation,label,tone,'For broad cold-pattern support: negative AO/NAO and positive PNA lean favorable; opposite signs lean unfavorable. This does not assess local moisture or snow.');
  circulation.title=label==='Mixed'?'The large-scale signals point in different directions':favorable?'Some large-scale ingredients favor a colder pattern':unfavorable?'The large-scale ingredients lean away from a colder pattern':'The large-scale signals are near neutral';
 }
 badge(trend,'Unavailable','unknown','A fresh comparison with yesterday is needed.');
 if(t && ['cold','storm','snow'].every(k=>finite(t.delta?.[k])) && !(data.stale||data.status==='stale'||data.refreshError)) {
  const values=['cold','storm','snow'].map(k=>t.delta[k]);
  const up=values.some(n=>n>=5),down=values.some(n=>n<=-5);
  // Moisture alone cannot establish a more or less favorable snow setup.
  const label=up&&down?'Mixed changes':t.delta.snow>=5?'More favorable than yesterday':t.delta.snow<=-5?'Less favorable than yesterday':up||down?'Mixed — snow support little changed':'Neutral — little change';
  badge(trend,label,up&&down?'mixed':t.delta.snow>=5?'favorable':t.delta.snow<=-5?'unfavorable':up||down?'mixed':'neutral','Direction of change across shared forecast dates, not the current level of support or a snow probability.');
 }
 return {polar,enso,circulation,trend};
}
