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
