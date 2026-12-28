import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
// Run the actual browser module in isolated tab contexts; only DOM and network
// dependencies are mocked. The Playwright test exercises the real page separately.
const source=readFileSync('src/analytics.js','utf8').replace(/^import .*;$/gm,'').replace(/export (async function|function)/g,'$1');
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}};
function tab(localStorage,now=Date.now(),path='/'){
 const sessionStorage=storage(),sent=[],listeners={};let time=now;
 const context=vm.createContext({localStorage,sessionStorage,crypto,Date:class extends Date{static now(){return time}},location:{pathname:path,search:'',origin:'https://syucai.me'},URL,URLSearchParams,basePath:p=>p.replace(/^\/en\//,'/'),currentLanguage:()=> 'ru',translateDocument:()=>{},performance:{now:()=>100},window:{addEventListener:()=>{}},document:{addEventListener:(k,fn)=>listeners[k]=fn,querySelector:()=>null,cookie:'',visibilityState:'visible',referrer:''},fetch:async(path,opts)=>{if(path==='/api/events')sent.push(JSON.parse(opts.body));return {ok:true,json:async()=>({})}}});
 vm.runInContext(source+'\nglobalThis.api={track,initializeAnalytics,revoke};',context);
 return {sent,api:context.api,sessionStorage,setTime:t=>{time=t}};
}
test('persistent browser identifier is consented, stable across fresh tabs, expires and clears on revoke',async()=>{
 const local=storage(),now=Date.now();
 // Disable prompt DOM creation for this unit test by giving an explicit refusal.
 local.setItem('syucai-analytics-consent','no');
 let one=tab(local,now);await one.api.initializeAnalytics();one.api.track('page_view');
 assert.equal(one.sent.length,0);assert.equal(local.getItem('syucai-analytics-visitor'),null);
 local.setItem('syucai-analytics-consent','yes');
 one=tab(local,now);await one.api.initializeAnalytics();const first=one.sent[0];assert.ok(first.visitor);
 one.api.track('calculation');assert.equal(one.sent.at(-1).visitor,undefined);
 const two=tab(local,now+60000);await two.api.initializeAnalytics();const repeat=two.sent[0];
 assert.equal(repeat.visitor,first.visitor);assert.notEqual(repeat.session,first.session);
 two.api.track('page_view');assert.equal(two.sent.at(-1).session,repeat.session);
 two.setTime(now+91*86400000);two.api.track('page_view');assert.notEqual(two.sent.at(-1).visitor,first.visitor);
 two.api.revoke();assert.equal(local.getItem('syucai-analytics-visitor'),null);
 local.setItem('syucai-analytics-consent','no');two.api.track('page_view');
 assert.equal(two.sent.filter(x=>x.event==='page_view').length,3);
 local.setItem('syucai-analytics-consent','yes');const admin=tab(local,now,'/admin');await admin.api.initializeAnalytics();assert.equal(admin.sent.length,0);assert.equal(local.getItem('syucai-analytics-visitor'),null);
});
