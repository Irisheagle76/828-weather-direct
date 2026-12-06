import test from 'node:test';
import assert from 'node:assert/strict';
import {panelTakeaways} from '../public/js/awpi-takeaways.js';
test('old polar readings cannot produce a current reassuring takeaway',()=>{
 const p={status:'stale',coupling:'No coherent warming-and-weakening signal across these levels'};
 assert.match(panelTakeaways({stratosphere:p}).polar.title,/out of date/);
 p.status='ready';assert.match(panelTakeaways({stratosphere:p}).polar.title,/No clear warming/);
});
test('wind reversal and incomplete comparisons have distinct takeaways',()=>{
 assert.match(panelTakeaways({stratosphere:{status:'ready',reversal:true}}).polar.title,/reversed/);
 assert.match(panelTakeaways({stratosphere:{status:'ready',coupling:'Seven-day comparison unavailable'}}).polar.title,/Not enough/);
});
test('trend headline uses shared-date changes and retains stale warning',()=>{
 const data={trends:[{lagDays:1,delta:{cold:3,storm:-2,snow:0}}]};
 assert.match(panelTakeaways(data).trend.title,/Little change/);
 data.stale=true;assert.match(panelTakeaways(data).trend.title,/fresh update/);
});

test('context qualifiers distinguish neutral, unknown, and disrupted vortex',()=>{
 assert.equal(panelTakeaways({stratosphere:{status:'ready',coupling:'No coherent signal'}}).polar.qualifier.label,'Neutral — no added support');
 assert.equal(panelTakeaways({stratosphere:{status:'stale',coupling:'No coherent signal'}}).polar.qualifier.label,'Unavailable');
 assert.match(panelTakeaways({stratosphere:{status:'ready',reversal:true}}).polar.qualifier.label,/Uncertain/);
});
test('cold context does not cancel opposing signals or classify missing readings',()=>{
 const make=(ao,nao,pna)=>({sources:Object.fromEntries(Object.entries({ao,nao,pna}).map(([k,value])=>[k,{status:'ok',data:{value}}]))});
 for(const [values,label] of [[[0,0,0],'Neutral'],[[-1,-1,1],'Favorable'],[[1,1,-1],'Unfavorable'],[[-1,0,0],'Slightly favorable'],[[1,0,0],'Slightly unfavorable'],[[1,1,1],'Mixed']]) assert.equal(panelTakeaways(make(...values)).circulation.qualifier.label,label);
 assert.equal(panelTakeaways(make(null,0,0)).circulation.qualifier.label,'Unavailable');
});
test('trend qualifiers distinguish direction from absolute favorability',()=>{
 const make=(cold,storm,snow)=>({trends:[{lagDays:1,delta:{cold,storm,snow}}]});
 assert.match(panelTakeaways(make(0,10,0)).trend.qualifier.label,/Mixed/);
 assert.equal(panelTakeaways(make(0,0,5)).trend.qualifier.label,'More favorable than yesterday');
 assert.equal(panelTakeaways(make(-8,0,5)).trend.qualifier.label,'Mixed changes');
 assert.equal(panelTakeaways({...make(0,0,5),stale:true}).trend.qualifier.label,'Unavailable');
});
