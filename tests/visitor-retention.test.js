import {test} from 'node:test';
import assert from 'node:assert/strict';
import {database} from './helpers/database.js';
import {collectEvent,statistics} from '../worker/analytics.js';
import {readFileSync} from 'node:fs';
const uuid=()=>crypto.randomUUID();
const event=(e,visitor,session=uuid(),overrides={})=>collectEvent(new Request('https://syucai.me/api/events'),e,{event:'page_view',path:'/',session,visitor,consent:true,...overrides});
test('additive visitor migration preserves legacy events without inventing identifiers',()=>{
 const e=database({migrate:false});try{
  e.sqlite.exec(readFileSync('migrations/0002_admin_integrations.sql','utf8'));
  e.sqlite.prepare("INSERT INTO analytics_events(id,event,path,session,referrer,source,medium,campaign,device,country,language) VALUES('legacy','page_view','/','session','','','','','desktop','KZ','ru')").run();
  e.sqlite.exec(readFileSync('migrations/0021_analytics_visitors.sql','utf8'));
  assert.deepEqual({...e.sqlite.prepare("SELECT id,visitor_id FROM analytics_events").get()},{id:'legacy',visitor_id:null});
  assert.equal(e.sqlite.prepare('SELECT COUNT(*) n FROM analytics_visitors').get().n,0);
 }finally{e.close()}
});
test('one consented browser across tabs, no ID for unconsented, legacy, invalid or non-view events',async()=>{
 const e=database();try{
  const id=uuid(),s1=uuid(),s2=uuid();
  assert.equal((await event(e,id,s1,{consent:false})).status,400);
  assert.equal((await event(e,id,s1)).status,202);
  assert.equal((await event(e,id,s1)).status,202);
  assert.equal((await event(e,id,s2)).status,202);
  assert.equal((await event(e,'invalid')).status,202);
  assert.equal((await event(e,[id])).status,202);
  assert.equal((await event(e,undefined)).status,202);
  assert.equal((await event(e,id,s2,{event:'calculation'})).status,202);
  assert.equal(e.sqlite.prepare('SELECT COUNT(*) n FROM analytics_visitors').get().n,1);
  assert.equal(e.sqlite.prepare('SELECT first_session FROM analytics_visitors').get().first_session,s1);
  assert.equal(e.sqlite.prepare('SELECT COUNT(*) n FROM analytics_events WHERE visitor_id IS NOT NULL').get().n,3);
  const data=await statistics(e,30);
  assert.equal(data.events.find(x=>x.event==='page_view').events,6);
  assert.equal(data.visitors.unique_visitors,1);
  assert.equal(data.visitors.new_visitors,1);
  assert.equal(data.visitors.returning_visitors,1);
  assert.equal(data.visitors.tracked_views,3);
  assert.equal(data.retention[7].rate,null);
 }finally{e.close()}
});
test('retention uses mature local-day cohorts and distinct browser IDs, selected period applies to counts not retention',async()=>{
 const e=database();
 try{
  const now=Date.parse('2026-12-28T06:00:00Z');
  const add=(first,visits=[])=>{
    const id=uuid(),session=uuid();
    const insert=e.sqlite.prepare("INSERT INTO analytics_events(id,event,path,session,referrer,source,medium,campaign,device,country,language,created_at,visitor_id) VALUES(?,'page_view','/',?,'','','','','desktop','KZ','ru',?,?)");
    e.sqlite.prepare('INSERT INTO analytics_visitors(visitor_id,first_seen,first_session,last_seen) VALUES(?,?,?,?)').run(id,first,session,visits.at(-1)||first);
    insert.run(uuid(),session,first,id);
    for(const visit of visits)insert.run(uuid(),uuid(),visit,id);
    return id;
  };
  // Nov 22 local day, returned exactly day 7 (Nov 29) and at current date; D7+D30 yes.
  add('2026-11-21 19:00:00',['2026-11-28 19:00:00','2026-12-28 02:00:00']);
  // Nov 24 local day, returned day 30. D7 no, D30 yes.
  add('2026-11-23 19:00:00',['2026-12-23 19:00:00']);
  // Same-day return only: returning but neither retention metric.
  add('2026-11-23 20:00:00',['2026-11-24 02:00:00']);
  // D7 eligible, returns day 8: not retained D7, D30 not yet mature.
  add('2026-12-15 02:00:00',['2026-12-23 02:00:00']);
  // D7 eligible and returns day 1, both in current period.
  add('2026-12-19 01:00:00',['2026-12-20 01:00:00','2026-12-28 02:00:00']);
  // D7 last day is today: not mature even with early return.
  add('2026-12-21 01:00:00',['2026-12-22 01:00:00']);
  // Today's new browser, no history.
  add('2026-12-28 03:00:00');
  const all=await statistics(e,90,{now});
  assert.equal(all.visitors.unique_visitors,7);
  assert.equal(all.visitors.new_visitors,7);
  assert.equal(all.visitors.returning_visitors,6);
  assert.deepEqual({...all.retention[7],rate:all.retention[7].rate.toFixed(1)},{eligible:5,returned:2,rate:'40.0'});
  assert.deepEqual({...all.retention[30],rate:all.retention[30].rate.toFixed(1)},{eligible:3,returned:2,rate:'66.7'});
  const today=await statistics(e,'today',{now});
  assert.equal(today.visitors.unique_visitors,3);
  assert.equal(today.visitors.new_visitors,1);
  assert.equal(today.visitors.returning_visitors,2);
  assert.equal(today.daily[0].unique_visitors,3);
  assert.equal(today.daily[0].new_visitors,1);
  assert.equal(today.daily[0].returning_visitors,2);
  assert.deepEqual(today.retention,all.retention);
 }finally{e.close()}
});

test('scheduled cleanup removes expired pseudonymous visitor records without removing active visitors',async()=>{
 const e=database();try{
  const expired=uuid(),active=uuid(),sessions=[uuid(),uuid()];
  e.sqlite.prepare("INSERT INTO analytics_visitors(visitor_id,first_session,first_seen,last_seen) VALUES(?,?,datetime('now','-100 days'),datetime('now','-91 days'))").run(expired,sessions[0]);
  e.sqlite.prepare("INSERT INTO analytics_visitors(visitor_id,first_session,first_seen,last_seen) VALUES(?,?,datetime('now','-100 days'),datetime('now','-1 day'))").run(active,sessions[1]);
  const {default:worker}=await import('../worker/index.js');
  let work;await worker.scheduled({},e,{waitUntil(p){work=p}});await work;
  assert.deepEqual(e.sqlite.prepare('SELECT visitor_id FROM analytics_visitors').all().map(r=>r.visitor_id),[active]);
 }finally{e.close()}
});
