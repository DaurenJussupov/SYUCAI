import {basePath} from '../shared/site-routing.js';
import {json,getSetting} from './admin-auth.js';
export const events=new Set(['page_view','calculation','calendar_open','calendar_day','master_search','master_view','contact_open','whatsapp_click','registration','profile_submit','review_submit','promotion_request','engagement','error']);
export const cleanLabel=value=>String(value||'').replace(/[^a-zA-Z0-9 _-]/g,'').slice(0,60);
export function safePath(value){if(typeof value!=='string'||!value.startsWith('/')||/[?#]/.test(value))return null;const path=basePath(value);if(/^\/masters\/[a-f0-9-]{36}$/.test(path))return '/masters/:id';if(/^\/blog\/[a-z0-9-]+$/.test(path))return '/blog/:slug';return ['/','/results','/calendar','/about','/masters','/masters/:id','/account','/cabinet','/blog','/blog/:slug','/privacy','/guide'].includes(path)?path:null}
const visitorUuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export async function collectEvent(r,e,b){
 if(!events.has(b.event)||!safePath(b.path)||!/^[a-f0-9-]{36}$/.test(b.session||'')||b.consent!==true)return json({error:'Некорректное событие'},400);
 const ua=r.headers.get('user-agent')||'';
 const device=/ipad|tablet/i.test(ua)?'tablet':/mobile|iphone|android/i.test(ua)?'mobile':'desktop';
 let referrer='';try{referrer=new URL(b.referrer).hostname.slice(0,253)}catch{}
 const country=/^[A-Z]{2}$/.test(r.cf?.country||'')?r.cf.country:'Unknown';
 const visitor=b.event==='page_view'&&typeof b.visitor==='string'&&visitorUuid.test(b.visitor)?b.visitor:null;
 const event=e.DB.prepare('INSERT INTO analytics_events(id,event,path,session,referrer,source,medium,campaign,device,country,language,master_id,duration,visitor_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),b.event,safePath(b.path),b.session,referrer,cleanLabel(b.source),cleanLabel(b.medium),cleanLabel(b.campaign),device,country,/^[a-zA-Z-]{2,10}$/.test(b.language||'')?b.language:'ru',/^[a-f0-9-]{36}$/.test(b.master_id||'')?b.master_id:null,Math.max(0,Math.min(1800,Number.isInteger(b.duration)?b.duration:0)),visitor);
 if(visitor){await e.DB.batch([e.DB.prepare("INSERT INTO analytics_visitors(visitor_id,first_session) VALUES(?,?) ON CONFLICT(visitor_id) DO UPDATE SET last_seen=CURRENT_TIMESTAMP").bind(visitor,b.session),event])}else await event.run();
 return json({ok:true},202);
}
export async function publicConfig(e){const id=await getSetting(e,'ga_measurement_id')||e.GA_MEASUREMENT_ID||'';return {measurementId:/^G-[A-Z0-9]{4,20}$/.test(id)?id:'',analytics:true}}
export function statisticsWindow(days,now=Date.now()){
 const ms=now instanceof Date?now.getTime():now,offset=5*3600000;
 const midnight=Math.floor((ms+offset)/86400000)*86400000-offset;
 const from=days==='today'?midnight:ms-Number(days)*86400000,until=days==='today'?midnight+86400000:ms+1000;
 const sql=value=>new Date(value).toISOString().slice(0,19).replace('T',' ');
 return {from:sql(from),until:sql(until),timezone:'GMT+5'};
}
export async function statistics(e,days,{now=Date.now()}={}){
 const period=statisticsWindow(days,now),cutoff=period.from,until=period.until;
 const cohortFrom=statisticsWindow(90,now).from,localToday=statisticsWindow('today',now).from;
 const returning="(a.session<>v.first_session OR date(a.created_at,'+5 hours')>date(v.first_seen,'+5 hours'))";
 const statements=[
  e.DB.prepare("SELECT (SELECT COUNT(*) FROM account_registrations) accounts,(SELECT COUNT(*) FROM profiles WHERE status='pending') pending,(SELECT COUNT(*) FROM profiles WHERE status='approved') approved,(SELECT COUNT(*) FROM profiles WHERE status='rejected') rejected,(SELECT COUNT(*) FROM accounts a LEFT JOIN profiles p ON p.id=a.id WHERE p.id IS NULL AND (EXISTS(SELECT 1 FROM profile_drafts WHERE account_id=a.id) OR EXISTS(SELECT 1 FROM files WHERE account_id=a.id))) incomplete,(SELECT COUNT(*) FROM files WHERE kind='photo') photos,(SELECT COUNT(*) FROM files WHERE kind='document') documents,(SELECT COUNT(*) FROM reviews WHERE status='pending' OR evidence_status='unverified') pending_reviews,(SELECT COUNT(*) FROM reviews WHERE status='approved' AND evidence_status='verified') published_reviews"),
  e.DB.prepare('SELECT event,COUNT(*) events,COUNT(DISTINCT session) sessions FROM analytics_events WHERE created_at>=? AND created_at<? GROUP BY event').bind(cutoff,until),
  e.DB.prepare(`SELECT date(a.created_at,'+5 hours') day,SUM(a.event='page_view') views,COUNT(DISTINCT a.session) sessions,SUM(a.event='whatsapp_click') contacts,
   COUNT(DISTINCT CASE WHEN a.event='page_view' THEN v.visitor_id END) unique_visitors,
   COUNT(DISTINCT CASE WHEN a.event='page_view' AND date(v.first_seen,'+5 hours')=date(a.created_at,'+5 hours') THEN v.visitor_id END) new_visitors,
   COUNT(DISTINCT CASE WHEN a.event='page_view' AND ${returning} THEN v.visitor_id END) returning_visitors
   FROM analytics_events a LEFT JOIN analytics_visitors v ON v.visitor_id=a.visitor_id WHERE a.created_at>=? AND a.created_at<? GROUP BY day ORDER BY day`).bind(cutoff,until),
  e.DB.prepare("SELECT path,COUNT(*) views,COUNT(DISTINCT session) sessions FROM analytics_events WHERE event='page_view' AND created_at>=? AND created_at<? GROUP BY path ORDER BY views DESC LIMIT 30").bind(cutoff,until),
  e.DB.prepare("SELECT CASE WHEN source<>'' THEN source WHEN referrer<>'' THEN referrer ELSE 'direct' END source,medium,campaign,COUNT(DISTINCT session) sessions FROM analytics_events WHERE event='page_view' AND created_at>=? AND created_at<? GROUP BY 1,2,3 ORDER BY sessions DESC LIMIT 30").bind(cutoff,until),
  e.DB.prepare("SELECT country,COUNT(DISTINCT session) sessions FROM analytics_events WHERE event='page_view' AND created_at>=? AND created_at<? GROUP BY country ORDER BY sessions DESC LIMIT 30").bind(cutoff,until),
  e.DB.prepare("SELECT device,COUNT(DISTINCT session) sessions FROM analytics_events WHERE event='page_view' AND created_at>=? AND created_at<? GROUP BY device ORDER BY sessions DESC").bind(cutoff,until),
  e.DB.prepare("SELECT language,COUNT(DISTINCT session) sessions FROM analytics_events WHERE event='page_view' AND created_at>=? AND created_at<? GROUP BY language ORDER BY sessions DESC").bind(cutoff,until),
  e.DB.prepare("SELECT p.name,a.master_id,SUM(a.event='master_view') views,SUM(a.event='whatsapp_click') contacts FROM analytics_events a LEFT JOIN profiles p ON p.id=a.master_id WHERE a.master_id IS NOT NULL AND a.created_at>=? AND a.created_at<? GROUP BY a.master_id ORDER BY contacts DESC,views DESC LIMIT 30").bind(cutoff,until),
  e.DB.prepare("SELECT SUM(duration) seconds,COUNT(DISTINCT session) sessions FROM analytics_events WHERE event='engagement' AND created_at>=? AND created_at<?").bind(cutoff,until),
  e.DB.prepare(`SELECT COUNT(DISTINCT v.visitor_id) unique_visitors,COUNT(DISTINCT CASE WHEN v.first_seen>=? AND v.first_seen<? THEN v.visitor_id END) new_visitors,
   COUNT(DISTINCT CASE WHEN ${returning} THEN v.visitor_id END) returning_visitors,COUNT(v.visitor_id) tracked_views
   FROM analytics_events a LEFT JOIN analytics_visitors v ON v.visitor_id=a.visitor_id WHERE a.event='page_view' AND a.created_at>=? AND a.created_at<?`).bind(cutoff,until,cutoff,until),
  e.DB.prepare("SELECT MIN(first_seen) tracking_started FROM analytics_visitors"),
  // Cumulative return in local calendar days 1..N; only fully observed cohorts
  // from the retained 90-day window, independently of the dashboard period.
  ...[7,30].map(n=>e.DB.prepare(`SELECT COUNT(*) eligible,COALESCE(SUM(EXISTS(SELECT 1 FROM analytics_events a WHERE a.visitor_id=v.visitor_id AND a.event='page_view' AND a.created_at>=datetime(date(v.first_seen,'+5 hours'),'-5 hours','+1 day') AND a.created_at<datetime(date(v.first_seen,'+5 hours'),'-5 hours','+${n+1} days'))),0) returned
   FROM analytics_visitors v WHERE v.first_seen>=? AND date(v.first_seen,'+5 hours','+${n} days')<date(?,'+5 hours')`).bind(cohortFrom,localToday))
 ];
 const rows=await e.DB.batch(statements);return {days,period,business:rows[0].results[0],events:rows[1].results,daily:rows[2].results,pages:rows[3].results,sources:rows[4].results,countries:rows[5].results,devices:rows[6].results,languages:rows[7].results,masters:rows[8].results,engagement:rows[9].results[0],visitors:{...rows[10].results[0],...rows[11].results[0]},retention:Object.fromEntries([7,30].map((n,i)=>{const row=rows[12+i].results[0];return [n,{...row,rate:row.eligible?row.returned/row.eligible*100:null}]}))};
}
