import {getSetting,setSetting,audit} from './admin-auth.js';
import {emailConfigured,emailSender,emailSite} from './email-verification.js';
const setting='master_registration_alert_recipient';
const subject='SYUCAI — новый мастер зарегистрировался';
const validAddress=value=>typeof value==='string'&&value.length<=254&&/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
export async function alertSettings(e){
 const recipient=await getSetting(e,setting);
 const queue=(await e.DB.prepare('SELECT status,COUNT(*) count FROM master_registration_alerts GROUP BY status').all()).results;
 return {recipient,configured:emailConfigured(e),queue};
}
export async function saveAlertSettings(e,value){
 const recipient=typeof value==='string'?value.trim():null;
 if(recipient===null||(recipient&&!validAddress(recipient)))throw Object.assign(Error('Введите корректный email для уведомлений'),{status:400});
 await setSetting(e,setting,recipient);
 await audit(e,'master_registration_alert_settings');
 return {ok:true};
}
async function deliver(e,payload,key,request){
 const response=await request('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${e.RESEND_API_KEY}`,'Content-Type':'application/json','Idempotency-Key':key},body:payload,signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Provider did not acknowledge');
 const id=(await response.json()).id;
 if(typeof id!=='string'||!id)throw Error('Provider did not acknowledge');
 return id;
}
export async function sendTestAlert(e,{request=fetch}={}){
 const recipient=await getSetting(e,setting);
 if(!emailConfigured(e)||!validAddress(recipient))throw Object.assign(Error('Сначала сохраните адрес уведомлений и настройте сервис писем'),{status:400});
 try{await deliver(e,JSON.stringify({from:emailSender(e),to:[recipient],subject:'SYUCAI — проверка уведомлений о мастерах',text:`Тестовое уведомление. Это не регистрация мастера. Новые регистрации будут поступать на этот адрес.\n\nАдмин-панель: ${emailSite(e)}/admin`}),'master-alert-test-'+crypto.randomUUID(),request)}
 catch{throw Object.assign(Error('Почтовый сервис не подтвердил отправку тестового письма'),{status:503})}
 await audit(e,'master_registration_alert_test');return {ok:true};
}
export async function processMasterAlerts(e,{request=fetch,now=Date.now(),max=5}={}){
 const recipient=await getSetting(e,setting);
 if(!emailConfigured(e)||!validAddress(recipient))return {configured:false,sent:0};
 // The provider remembers an idempotency key for 24 hours. Never retry an
 // uncertain delivery outside that window; keep it visible for manual review.
 await e.DB.prepare("UPDATE master_registration_alerts SET status='needs_review' WHERE status IN ('pending','running') AND first_attempt IS NOT NULL AND first_attempt<=?").bind(now-23*3600000).run();
 const rows=(await e.DB.prepare("SELECT a.*,g.display_name,g.last_name FROM master_registration_alerts a LEFT JOIN account_registrations g ON g.account_id=a.account_id AND g.registration_type='master' WHERE (a.status='pending' AND a.next_attempt<=?) OR (a.status='running' AND a.claimed_at<=?) ORDER BY a.registered_at,a.account_id LIMIT ?").bind(now,now-120000,Math.min(5,max)).all()).results;
 let sent=0;
 for(const row of rows){
  // Freeze payload before the first network request, so retries are identical.
  const name=[row.display_name,row.last_name].filter(Boolean).join(' ').replace(/[\r\n]/g,' ').trim();
  const payload=row.payload||JSON.stringify({from:emailSender(e),to:[recipient],subject,text:`На syucai.me создан новый аккаунт мастера.\nИмя: ${name||'Не указано'}\nДата регистрации (UTC): ${row.registered_at}\nЭто регистрация, не подтверждение публикации анкеты.\n\nАдмин-панель: ${emailSite(e)}/admin\nID: ${row.account_id}`});
  // If the owner changed the address after an uncertain attempt, don't
  // redirect the frozen email or reuse its idempotency key for another payload.
  if(JSON.parse(payload).to[0]!==recipient){await e.DB.prepare("UPDATE master_registration_alerts SET status='needs_review' WHERE account_id=? AND status<>'sent'").bind(row.account_id).run();continue}
  const claimed=await e.DB.prepare("UPDATE master_registration_alerts SET status='running',claimed_at=?,first_attempt=COALESCE(first_attempt,?),attempts=attempts+1,payload=? WHERE account_id=? AND ((status='pending' AND next_attempt<=?) OR (status='running' AND claimed_at<=?)) RETURNING account_id").bind(now,now,payload,row.account_id,now,now-120000).first();
  if(!claimed)continue;
  try{
   const id=await deliver(e,payload,'master-registration-'+row.account_id,request);
   await e.DB.prepare("UPDATE master_registration_alerts SET status='sent',sent_at=CURRENT_TIMESTAMP,provider_id=?,payload=NULL WHERE account_id=?").bind(id,row.account_id).run();sent++;
  }catch{
   const delay=Math.min(60,5*2**Math.min(row.attempts,4))*60000;
   await e.DB.prepare("UPDATE master_registration_alerts SET status='pending',next_attempt=? WHERE account_id=? AND status='running' AND claimed_at=?").bind(now+delay,row.account_id,now).run();
  }
 }
 return {configured:true,sent};
}
