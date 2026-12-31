import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database} from './helpers/database.js';
import {createRegistration} from '../worker/accounts.js';
import {hash} from '../worker/admin-auth.js';
import worker from '../worker/index.js';
import {applicationList,moderateApplication} from '../worker/applications.js';

const create=(e,email,type='master')=>createRegistration(e,{email,password:'hash',salt:'salt',type,displayName:'Test',lastName:'Master',subscribed:0});
const grants=e=>e.sqlite.prepare('SELECT * FROM master_lifetime_grants ORDER BY position').all();
const list=(e,admin=true)=>applicationList(e,new URL('https://syucai.test/?type=master&section=all'),{admin});
test('first 100 distinct master accounts have durable numbered grants, users never consume slots',async()=>{
 const e=database();try{
  await create(e,'student@example.test','user');assert.equal(grants(e).length,0);
  const first=await create(e,'FIRST@example.test');await create(e,'first@example.test','user');assert.equal(grants(e).length,1);
  e.sqlite.prepare("UPDATE account_registrations SET deleted_at=CURRENT_TIMESTAMP WHERE account_id=? AND registration_type='master'").run(first.id);
  const returning=await create(e,'first@example.test');assert.notEqual(returning.id,first.id);assert.equal(grants(e).length,1);
  for(let i=2;i<=101;i++)await create(e,'master'+i+'@example.test');
  assert.equal(grants(e).length,100);assert.equal(grants(e).at(-1).position,100);
  const admin=await list(e);assert.deepEqual(admin.lifetimePlacement,{awarded:100,limit:100});
  const one=await applicationList(e,new URL('https://syucai.test/?type=master&section=all&q=first@example.test'));assert.equal(one.applications[0].lifetime_placement,1);
  const last=await applicationList(e,new URL('https://syucai.test/?type=master&section=all&q=master101@example.test'));assert.equal(last.applications[0].lifetime_placement,null);
  assert.equal((await list(e,false)).lifetimePlacement,undefined);
 }finally{e.close()}
});
test('migration backfills original registration chronology, including deleted master entitlements',async()=>{
 const e=database();try{
  e.sqlite.exec('DROP TRIGGER master_lifetime_insert; DROP TRIGGER master_lifetime_email; DROP TRIGGER master_lifetime_excluded; DROP TABLE master_lifetime_exclusions; DROP TABLE master_lifetime_grants;');
  const a=await create(e,'a@example.test'),b=await create(e,'b@example.test'),c=await create(e,'c@example.test','user');
  e.sqlite.prepare("UPDATE account_registrations SET created_at='2026-11-12 00:00:00' WHERE account_id=?").run(a.id);
  e.sqlite.prepare("UPDATE account_registrations SET created_at='2026-11-10 00:00:00',deleted_at='2026-11-20 00:00:00' WHERE account_id=?").run(b.id);
  e.sqlite.prepare("UPDATE account_registrations SET created_at='2026-11-01 00:00:00' WHERE account_id=?").run(c.id);
  e.sqlite.exec(readFileSync('migrations/0022_master_lifetime_placement.sql','utf8'));e.sqlite.exec(readFileSync('migrations/0023_master_lifetime_exclusions.sql','utf8'));
  assert.deepEqual(grants(e).map(g=>g.account_id),[b.id,a.id]);
 }finally{e.close()}
});
test('publication still requires an actual submitted profile and owned photo, but not diploma',async()=>{
 const e=database();try{const account=await create(e,'profile@example.test'),id=account.id;
  await assert.rejects(moderateApplication(e,{id,action:'approve'}),/ещё не отправил/);
  e.sqlite.prepare("INSERT INTO profiles(id,name,city_id,country,lat,lon,bio,credentials,phone,status) VALUES(?,'Test Master','almaty','KZ',43,76,'Bio','Qualification','77001234567','pending')").run(id);
  await assert.rejects(moderateApplication(e,{id,action:'approve'}),/фотографию/);
  e.sqlite.prepare("INSERT INTO files VALUES('photo',?,'photo','private-key','image/png','photo.png')").run(id);
  e.sqlite.prepare("UPDATE profiles SET photo='photo' WHERE id=?").run(id);
  await moderateApplication(e,{id,action:'approve'});assert.equal(e.sqlite.prepare('SELECT status FROM profiles').get().status,'approved');
  await moderateApplication(e,{id,action:'archive'});await moderateApplication(e,{id,action:'restore'});assert.equal(e.sqlite.prepare('SELECT status FROM profiles').get().status,'approved');
  assert.equal(e.sqlite.prepare("SELECT COUNT(*) n FROM files WHERE kind='document'").get().n,0);
 }finally{e.close()}
});
test('real master profile API: email and photo are required, not diploma; listing goes live only after moderation',async()=>{
 const db=database(),objects=new Map(),e={...db,ADMIN_TOKEN:'local-only-key',ASSETS:{fetch:async()=>new Response('asset')},FILES:{put:async(k,v)=>objects.set(k,new Uint8Array(v)),get:async k=>objects.has(k)?{body:objects.get(k)}:null,delete:async k=>objects.delete(k)}};
 const origin='https://syucai.test',token='b'.repeat(64),cookie='session_master='+token;
 const req=(path,method='GET',data,admin=false)=>worker.fetch(new Request(origin+'/api'+path,{method,headers:{Origin:origin,...(admin?{Authorization:'Bearer local-only-key'}:{Cookie:cookie}),...(data instanceof FormData?{}:{'Content-Type':'application/json'})},...(data!==undefined?{body:data instanceof FormData?data:JSON.stringify(data)}:{})}),e);
 try{
  const user=await create(e,'api@example.test');
  db.sqlite.prepare("INSERT INTO scoped_sessions(token,account_id,registration_type,expires) VALUES(?,?,'master',?)").run(await hash(token),user.id,Date.now()+600000);
  const me=await(await req('/me')).json();assert.equal(me.lifetimePlacement,1);
  const data={name:'Test Master',country_code:'KZ',city_name:'Алматы',phone:'77001234567',credentials:'Professional experience',bio:'A sufficiently detailed synthetic description for end-to-end API verification without disclosing real users.'};
  assert.equal((await req('/profile','PUT',data)).status,403);
  db.sqlite.prepare("UPDATE account_registrations SET email_verified_at=CURRENT_TIMESTAMP WHERE account_id=? AND registration_type='master'").run(user.id);
  assert.equal((await req('/profile','PUT',data)).status,400);
  const form=new FormData();form.set('kind','photo');form.set('file',new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=','base64')],'photo.png',{type:'image/png'}));
  assert.equal((await req('/files','POST',form)).status,201);
  const submitted=await req('/profile','PUT',data);assert.equal(submitted.status,200);assert.equal((await submitted.json()).status,'pending');
  assert.equal((await(await req('/masters?country_code=KZ')).json()).masters.length,0);
  assert.equal((await req('/admin/moderate','POST',{id:user.id,status:'approved'},true)).status,200);
  const visible=(await(await req('/masters?country_code=KZ')).json()).masters;assert.equal(visible.length,1);assert.equal(visible[0].id,user.id);assert.equal(visible[0].lifetimePlacement,undefined);
  assert.equal(db.sqlite.prepare("SELECT COUNT(*) n FROM files WHERE kind='document'").get().n,0);
 }finally{db.close()}
});
test('all 33 foreign-language catalogs contain the new placement messages and no obsolete price notice',()=>{
 const messages=JSON.parse(readFileSync('src/i18n/source.json','utf8')).strings;
 const keys=messages.filter(s=>/В настоящее время размещение профиля|первых 100 зарегистрированных|Пожизненное бесплатное|Загрузите фотографию профиля/.test(s));
 assert.equal(keys.length,5);
 for(const locale of ['en','de','fr','ko','zh-CN','es','pt','pl','cs','hy','ka','az','tr','kk','ky','tg','tk','ja','sk','mn','ro-MD','be','sv','nl','tt','ar','hi','it','uk','fa','uz','hu','el']){
  const catalog={translations:JSON.parse(readFileSync('translations/placement-overrides.json','utf8'))[locale]};
  for(const key of keys){assert.ok(catalog.translations[key],locale+': '+key);assert.notEqual(catalog.translations[key],key);}
  assert.ok(!Object.keys(catalog.translations).some(s=>/Стандартные условия: первые 3 месяца|Стоимость и условия размещения доступны в кабинете мастера после регистрации/.test(s)));
 }
});

test('administrator excludes only explicitly confirmed retired service registration; real grants and accounts remain, freed slot can be used',async()=>{
 const e=database();try{
  const a=await create(e,'real1@example.test'),t=await create(e,'test@example.test'),d=await create(e,'owner@example.test'),b=await create(e,'real2@example.test'),c=await create(e,'real3@example.test');
  const retire=id=>e.sqlite.prepare("UPDATE account_registrations SET deleted_at=CURRENT_TIMESTAMP WHERE account_id=? AND registration_type='master'").run(id);
  retire(t.id);retire(d.id);
  const req=async(data,authorized=true)=>worker.fetch(new Request('https://syucai.test/api/admin/lifetime-placement/exclude',{method:'POST',headers:{Origin:'https://syucai.test','Content-Type':'application/json',...(authorized?{Authorization:'Bearer local-only-key'}:{})},body:JSON.stringify(data)}),{...e,ADMIN_TOKEN:'local-only-key'});
  const first=await list(e);assert.equal(first.lifetimePlacement.retired.length,2);assert.equal((await list(e,false)).lifetimePlacement,undefined);
  assert.equal((await req({accountId:t.id,position:2,confirmed:true},false)).status,401);
  assert.equal((await req({accountId:t.id,position:2,confirmed:false})).status,400);
  assert.equal((await req({accountId:b.id,position:4,confirmed:true})).status,409);
  assert.equal((await req({accountId:t.id,position:3,confirmed:true})).status,409);
  assert.equal((await req({accountId:t.id,position:2,confirmed:true})).status,200);
  assert.equal((await req({accountId:d.id,position:3,confirmed:true})).status,200);
  assert.deepEqual(grants(e).map(g=>g.account_id),[a.id,b.id,c.id]);
  assert.equal(e.sqlite.prepare('SELECT COUNT(*) n FROM accounts').get().n,5);
  assert.equal(e.sqlite.prepare('SELECT COUNT(*) n FROM master_lifetime_exclusions').get().n,2);
  assert.equal((await req({accountId:t.id,position:2,confirmed:true})).status,409);
  await create(e,'test@example.test');assert.equal(grants(e).length,3);
  const next=await create(e,'real4@example.test');assert.equal(grants(e).find(g=>g.account_id===next.id).position,2);
  assert.equal(grants(e).find(g=>g.account_id===c.id).position,5);
 }finally{e.close()}
});
test('when all 100 slots were occupied, a freed test slot goes to the earliest unawarded registration',async()=>{
 const e=database();try{
  const first=await create(e,'retired@example.test');
  for(let i=2;i<=100;i++)await create(e,'real'+i+'@example.test');
  const wait=await create(e,'wait101@example.test');await create(e,'wait102@example.test');
  e.sqlite.prepare("UPDATE account_registrations SET created_at='2026-11-10 00:00:00' WHERE account_id=? AND registration_type='master'").run(wait.id);
  e.sqlite.prepare("UPDATE account_registrations SET deleted_at=CURRENT_TIMESTAMP WHERE account_id=? AND registration_type='master'").run(first.id);
  const result=await worker.fetch(new Request('https://syucai.test/api/admin/lifetime-placement/exclude',{method:'POST',headers:{Origin:'https://syucai.test','Content-Type':'application/json',Authorization:'Bearer local-only-key'},body:JSON.stringify({accountId:first.id,position:1,confirmed:true})}),{...e,ADMIN_TOKEN:'local-only-key'});
  assert.equal(result.status,200);assert.equal(grants(e).length,100);assert.equal(grants(e).find(x=>x.position===1).account_id,wait.id);
 }finally{e.close()}
});
