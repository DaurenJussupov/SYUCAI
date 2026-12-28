import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {database} from './helpers/database.js';
import {collectEvent,statistics} from '../worker/analytics.js';

const code=readFileSync('src/admin.js','utf8').replace(/^import .*;$/gm,'').replace(/export async function/,'async function');
const esc=s=>String(s??'').replace(/[<>"&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;','&':'&amp;'}[c]));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('admin analytics entry point renders aggregate and daily user metrics; historical views are not unique visitors',async()=>{
 const e=database();try{
  const buttons=[{dataset:{tab:'analytics'}}],box={innerHTML:''},period={},logout={},err={};
  let loaded;
  const context=vm.createContext({URLSearchParams,location:{pathname:'/admin',search:''},document:{querySelector:key=>({'#admin-content':box,'#stats-period':period,'#admin-logout':logout,'#admin-error':err}[key]),querySelectorAll:()=>buttons},translateDocument:()=>{},renderApplicationQueue:async()=>{}});
  vm.runInContext(code+'\nglobalThis.run=renderAdmin;',context);
  const api=async path=>{if(path==='/admin/session')return {authenticated:true};if(path.startsWith('/admin/stats')){loaded=path;return statistics(e,path.endsWith('today')?'today':30)}throw Error('Unexpected API '+path)};
  await context.run({shell:()=>{},api,esc});
  buttons[0].onclick();await flush();
  assert.equal(loaded,'/admin/stats?days=30');
  assert.match(box.innerHTML,/<span>Уникальные пользователи<\/span><strong>—<\/strong>/);
  const id=crypto.randomUUID();
  for(const s of [crypto.randomUUID(),crypto.randomUUID()])await collectEvent(new Request('https://syucai.me/api/events'),e,{event:'page_view',path:'/',session:s,visitor:id,consent:true});
  await period.onchange({target:{value:'today'}});
  assert.match(box.innerHTML,/<span>Уникальные пользователи<\/span><strong>1<\/strong>/);
  assert.match(box.innerHTML,/<span>Новые посетители<\/span><strong>1<\/strong>/);
  assert.match(box.innerHTML,/<span>Вернувшиеся посетители<\/span><strong>1<\/strong>/);
  assert.match(box.innerHTML,/<span>Retention 7 дней<\/span><strong>—<\/strong>/);
  assert.match(box.innerHTML,/<span>Retention 30 дней<\/span><strong>—<\/strong>/);
  assert.match(box.innerHTML,/<th>Уникальные пользователи<\/th>/);
  assert.match(box.innerHTML,/<th>Вернувшиеся посетители<\/th>/);
 }finally{e.close()}
});
