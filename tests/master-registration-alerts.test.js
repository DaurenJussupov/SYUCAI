import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import {database} from './helpers/database.js';
import {processMasterAlerts,alertSettings,saveAlertSettings,sendTestAlert} from '../worker/master-registration-alerts.js';
import {createRegistration} from '../worker/accounts.js';
const fixture=()=>({...database(),RESEND_API_KEY:'mock',ADMIN_TOKEN:'test-admin'});
const reg=(e,type,email)=>createRegistration(e,{type,email,password:'hash',salt:'salt',displayName:'First',lastName:'Last',subscribed:0});
const jobs=e=>e.sqlite.prepare('SELECT * FROM master_registration_alerts ORDER BY account_id').all();
test('only new master registrations enqueue once, including reuse of an ordinary user identity',async()=>{
 const e=fixture();try{
 const user=await reg(e,'user','reader@example.test');assert.equal(jobs(e).length,0);
 const master=await reg(e,'master','reader@example.test');assert.equal(user.id,master.id);assert.equal(jobs(e).length,1);
 await assert.rejects(reg(e,'master','reader@example.test'));
 e.sqlite.prepare("UPDATE account_registrations SET display_name='Changed' WHERE account_id=?").run(master.id);
 await reg(e,'master','second@example.test');assert.equal(jobs(e).length,2);
 }finally{e.close()}
});
test('queue sends only to the owner, retries identical payloads, then never resends',async()=>{
 const e=fixture();try{
 await saveAlertSettings(e,'owner@example.test');await reg(e,'master','private@example.test');
 const now=Date.now(),attempts=[];const request=async(_url,o)=>{attempts.push(o);return attempts.length===1?Response.json({}, {status:503}):Response.json({id:'accepted'})};
 assert.equal((await processMasterAlerts(e,{request,now})).sent,0);assert.equal(jobs(e)[0].status,'pending');
 assert.equal((await processMasterAlerts(e,{request,now:now+60000})).sent,0);
 assert.equal((await processMasterAlerts(e,{request,now:now+300000})).sent,1);
 assert.equal(attempts[0].body,attempts[1].body);assert.equal(attempts[0].headers['Idempotency-Key'],attempts[1].headers['Idempotency-Key']);
 const payload=JSON.parse(attempts[0].body);assert.deepEqual(payload.to,['owner@example.test']);assert.match(payload.text,/First Last/);assert.ok(!payload.text.includes('private@example.test'));
 assert.equal(jobs(e)[0].status,'sent');assert.equal(jobs(e)[0].payload,null);assert.ok(jobs(e)[0].provider_id);
 assert.equal((await processMasterAlerts(e,{request,now:now+900000})).sent,0);assert.equal(attempts.length,2);
 }finally{e.close()}
});
test('missing configuration preserves queue, expired uncertainty requires review, test does not create registration',async()=>{
 const e=fixture();try{
 await reg(e,'master','second@example.test');const now=Date.now();let n=0;
 const request=async()=>{n++;return Response.json({}, {status:503})};
 assert.equal((await processMasterAlerts(e,{request,now})).configured,false);assert.equal(n,0);
 await assert.rejects(saveAlertSettings(e,'a@example.test,b@example.test'));
 await saveAlertSettings(e,'owner@example.test');
 await processMasterAlerts(e,{request,now});assert.equal(n,1);
 await processMasterAlerts(e,{request,now:now+24*3600000});assert.equal(n,1);assert.equal(jobs(e)[0].status,'needs_review');
 let testPayload;await sendTestAlert(e,{request:async(_u,o)=>{testPayload=JSON.parse(o.body);return Response.json({id:'test'})}});
 assert.match(testPayload.subject,/проверка/);assert.deepEqual(testPayload.to,['owner@example.test']);assert.equal(jobs(e).length,1);
 assert.equal((await alertSettings(e)).recipient,'owner@example.test');
 }finally{e.close()}
});
test('recipient and test endpoint are admin only, CSRF protected',async()=>{
 const e=fixture();try{
 const url='https://syucai.test/api/admin/master-alerts';
 assert.equal((await worker.fetch(new Request(url),e)).status,401);
 assert.equal((await worker.fetch(new Request(url,{method:'PUT',headers:{Origin:'https://evil.test',Authorization:'Bearer test-admin'},body:JSON.stringify({recipient:'owner@example.test'})}),e)).status,403);
 const r=await worker.fetch(new Request(url,{method:'PUT',headers:{Origin:'https://syucai.test',Authorization:'Bearer test-admin'},body:JSON.stringify({recipient:'owner@example.test'})}),e);
 assert.equal(r.status,200);assert.equal((await alertSettings(e)).recipient,'owner@example.test');
 }finally{e.close()}
});
