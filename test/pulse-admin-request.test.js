import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('admin editor includes checkbox choice in the actual publish request', async () => {
  const html=await readFile(new URL('../public/admin/tidbits/index.html',import.meta.url),'utf8');
  const start=html.indexOf('publishBtn.addEventListener("click", async () => {');
  const end=html.indexOf('// Init',start);
  const source=html.slice(start,end);
  for(const checked of [true,false]){
    let click, sent;
    const checkbox={checked};
    const context={
      endEventBtn:{}, endResult:{},
      publishBtn:{addEventListener(_name,fn){click=fn;},disabled:false},
      editor:{innerHTML:'<p>Clouds moving in.</p>'},
      publicationType:{value:'pulse'},eventTitle:{value:''},
      editingTimestamp:null,currentFile:null,currentMediaUrl:'',currentMediaType:null,
      hqImages:{files:[]},hqEnabled:{checked:false},headquartersGallery:[],
      mediaInput:{value:''},mediaFilename:{textContent:''},
      document:{getElementById(id){assert.equal(id,'notify-pulse');return checkbox;}},
      fetch:async(_url,options)=>{sent=JSON.parse(options.body);return {ok:true,json:async()=>({pushResult:{sent:2,failed:0,skipped:false}})};},
      setStatus(){},clearEditingPulse(){},renderMediaLibrary(){},updatePreview(){},clearDraft(){},
      loadPublishedPulses:async()=>{},setTimeout(){},console
    };
    vm.runInNewContext(source,context);
    await click();
    assert.ok(sent,'Editor must submit a request');
    assert.equal(sent.sendPush,checked);
    assert.equal(sent.timestamp,null);
    assert.equal(checkbox.checked,false);
  }
});

test('End Event confirms, preserves regular drafts and clears the ended event editor', async () => {
  const html = await readFile(new URL('../public/admin/tidbits/index.html', import.meta.url), 'utf8');
  const start = html.indexOf("endEventBtn.addEventListener('click'");
  const source = html.slice(start, html.indexOf('\n  });', start) + 6);
  for (const mode of ['pulse', 'event']) {
    let click, sent, cleared = false, confirmed = false;
    const context = {
      endEventBtn: { addEventListener(_, fn) { click = fn; } },
      publishBtn: {}, endResult: {}, publicationType: { value: mode },
      currentEvent: { title: 'Flood Watch', timestamp: 123, editedAt: 456 },
      editingTimestamp: mode === 'event' ? 123 : null,
      confirm: () => confirmed,
      fetch: async (_, options) => {
        sent = JSON.parse(options.body);
        return { ok: true, json: async () => ({ success: true }) };
      },
      clearEditingPulse() { context.publicationType.value = 'pulse'; },
      clearDraft() { cleared = true; },
      document: { getElementById() { return {}; } },
      loadPublishedPulses: async () => {}
    };
    vm.runInNewContext(source, context);
    await click();
    assert.equal(sent, undefined);
    confirmed = true;
    await click();
    assert.deepEqual(sent, { action: 'endEvent', timestamp: 123, editedAt: 456 });
    assert.equal(cleared, mode === 'event');
    assert.equal(context.publicationType.value, 'pulse');
    assert.equal(context.endEventBtn.hidden, true);
    assert.equal(context.publishBtn.disabled, false);
  }
});
