import {renderMasterDashboard} from './master-dashboard.js';
import {renderMasterSupport} from './support.js';
import {basePath,localePath,publicRoute,splitLocale} from '../shared/site-routing.js';
import {guideMarkup} from '../shared/seo-content.js';
import {updateSeo} from './seo.js';
import {masterNewsletterForm,mountMasterNewsletter} from './profile-identity.js';
import {renderPasswordRecovery} from './password-recovery.js';
import {renderPrivacy} from './privacy.js';
import {renderMemberAccount,mountReviewComposer} from './member-account.js';
import {renderBlog,renderModerator} from './blog.js';
import {locationFields,mountLocation,readLocation,locationPayload,locationLabel,refreshLocations} from './locations.js';
import {mountEmailStatus,renderEmailVerification} from './email-verification.js';
import {passwordControl,mountPasswordControls} from './password-controls.js';
import {membershipNotice,mountPromotionPanel} from './account-benefits.js';
import {renderAbout} from './about.js';
import {renderAdmin} from './admin.js';
import {initializeAnalytics,analyticsPage,track} from './analytics.js';
import {renderCalendar, leaveCalendar} from './calendar.js';
import {mountLanguagePicker, initializeTranslations, translateDocument, translateText, translateGeneratedValue, currentLanguage,setLanguage} from './i18n/runtime.js';
import '@fontsource-variable/manrope';
import './style.css';
import {calculateBirth,calculateName,parseBirthDate,latinInputPattern} from './calculations.js';
const app=document.querySelector('#app');
let started=false;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let leaveAccount=()=>{};
let values={date:'',name:''},selectedCity=sessionStorage.getItem('city')||'',me=null,routeId=0;
let selectedLocation;try{selectedLocation=JSON.parse(sessionStorage.getItem('syucai.location')||'null')||{city_id:selectedCity}}catch{selectedLocation={city_id:selectedCity}}
function rememberLocation(location){selectedLocation=locationPayload(location);selectedCity=location.id;sessionStorage.setItem('city',location.id);sessionStorage.setItem('syucai.location',JSON.stringify(selectedLocation))}
const arrowSvg='<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg>';
const sunSvg='<svg class="sun-icon" viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M20 2v36M2 20h36M7 7l26 26M7 33 33 7"/></svg>';
const calendarSvg='<svg class="inline-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 11h18"/></svg>';
async function api(path,options={}){const accountType=/^\/(profile|files|promotions|support)(\/|$)/.test(path)||location.pathname==='/account'?'master':'user';let r;try{r=await fetch('/api'+path,{...options,headers:{...(options.body instanceof FormData?{}:{'Content-Type':'application/json'}),'X-Account-Type':accountType,...options.headers},body:options.body instanceof FormData?options.body:options.body?JSON.stringify(options.body):undefined})}catch{throw Error('Не удалось подключиться. Проверьте соединение и попробуйте ещё раз.')}let data;try{data=await r.json()}catch{throw Error('Сервис недоступен. Попробуйте позже.')}if(!r.ok)throw Error(data.error||'Не удалось выполнить запрос');return data}
function calendarBirthIsValid(){
 const field=document.querySelector('#birth')||document.querySelector('#calendar-birth');
 const value=String(field?field.value:values.date||'').trim();values.date=value;
 let message;
 if(!value)message='введите дату рождения';
 else{try{parseBirthDate(value)}catch(err){message=err.message}}
 if(!message)return true;
 if(!field)go('/');
 const input=document.querySelector('#birth')||document.querySelector('#calendar-birth');
 const box=document.querySelector('#birth-error')||document.querySelector('#calendar-error');
 if(input)input.setAttribute('aria-invalid','true');
 if(box)error(box,message);
 input?.focus();
 return false;
}
function go(path,{allowBlankCalendar=false}={}){
 if(basePath(new URL(path,location.href).pathname)==='/calendar'){if(!allowBlankCalendar&&!calendarBirthIsValid())return;track('calendar_open')}
 path=localePath(path,currentLanguage());history.pushState({},'',path);render();window.scrollTo({top:0,behavior:'instant'});
}
document.addEventListener('click',e=>{const a=e.target.closest('a[data-link]');if(a&&started&&!e.metaKey&&!e.ctrlKey){e.preventDefault();go(a.getAttribute('href'),{allowBlankCalendar:a.hasAttribute('data-calendar-entry')})}});
window.addEventListener('popstate',async()=>{if(publicRoute(location.pathname)){const desired=splitLocale(location.pathname).locale||'ru';if(desired!==currentLanguage())await setLanguage(desired)}render()});
const link=(path,text,cls='')=>`<a data-link href="${localePath(path,currentLanguage())}" class="${cls}">${text}</a>`;
function setMenu(open, restoreFocus = false) {
 const button = document.querySelector('.menu-button');
 const nav = document.querySelector('#site-menu');
 if (!button || !nav) return;
 if (open) { const panel=document.querySelector('#language-panel');if(panel)panel.hidden=true;document.querySelector('#language-button')?.setAttribute('aria-expanded','false'); }
 button.setAttribute('aria-expanded', String(open));
 button.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
 nav.hidden = !open;
 if (restoreFocus) button.focus();
}
document.addEventListener('keydown', e => {
 if (e.key === 'Escape' && document.querySelector('.menu-button')?.getAttribute('aria-expanded') === 'true') setMenu(false, true);
});
document.addEventListener('click', e => {
 if (!e.target.closest('.header') && document.querySelector('.menu-button')?.getAttribute('aria-expanded') === 'true') setMenu(false);
});
function masterDiscovery(){
 return `<div class="master-discovery">${link('/masters','<span class="master-cta-label">Мастер SYUCAI в Вашем городе<small>Рейтинг и отзывы</small></span><span aria-hidden="true">↗</span>','button master-cta')}</div>`;
}
function shell(content, cls = '') {
 content = (content+masterDiscovery()).replaceAll('↗', arrowSvg).replaceAll('✳', sunSvg).replaceAll('⌑', calendarSvg);
 app.innerHTML = `<header class="header"><a href="/" data-link class="brand" aria-label="SYUCAI — главная"><img src="/logo.PNG" alt="SYUCAI" width="64" height="64"></a><div class="header-actions"><div id="language-control"></div><button class="menu-button" aria-label="Открыть меню" aria-expanded="false" aria-controls="site-menu"><span></span><span></span></button></div><nav id="site-menu" aria-label="Главная навигация" hidden>${link('/', 'Главная')}${link('/calendar', 'МОЙ КАЛЕНДАРЬ')}${link('/about', 'О SYUCAI')}${link('/masters', 'Найти мастера')}${link('/cabinet','Личный кабинет')}${link('/account', 'Кабинет мастера', 'nav-account')}${link('/blog','Блог SYUCAI')}${link('/guide','О расчётах')}${link('/privacy','Политика конфиденциальности')}</nav></header><main class="${cls}" id="main">${content}</main><footer class="site-footer"><button class="text-button" type="button" data-analytics-settings>Настройки cookies</button></footer><div class="toast" role="status" hidden></div>`;
 document.querySelector('.menu-button').onclick = () => setMenu(document.querySelector('.menu-button').getAttribute('aria-expanded') !== 'true');
 mountLanguagePicker();translateDocument();
}

function error(box,message){box.textContent=message;box.hidden=false;translateDocument()}
function statusText(s){return {draft:'Черновик',pending:'На проверке',approved:'Опубликовано',rejected:'Нужны уточнения',archived:'Анкета в архиве',deleted:'Анкета удалена из рабочих списков'}[s]||'Новая анкета'}
function home() {
 shell(`<h1 class="sr-only">SYUCAI — расчёт по дате рождения и имени</h1><div class="home-form"><form id="calculator" novalidate><div class="entry"><label for="birth">Введите дату рождения</label><div class="input-line"><input id="birth" name="birth" inputmode="numeric" autocomplete="bday" placeholder="ДД.ММ.ГГГГ" maxlength="10" value="${esc(values.date)}" aria-describedby="birth-error"><span class="field-symbol" aria-hidden="true">⌑</span></div><p class="error" id="birth-error" aria-live="polite"></p></div><div class="entry"><label for="name">Введите название / имя</label><div class="input-line"><input id="name" name="name" autocomplete="given-name" placeholder="Имя латиницей" maxlength="80" spellcheck="false" value="${esc(values.name)}" aria-describedby="name-error"></div><p class="error" id="name-error" aria-live="polite"></p></div><div class="home-actions">${link('/calendar','МОЙ КАЛЕНДАРЬ','button secondary calendar-entry-button')}<button type="submit" class="button calculate-button">Рассчитать <span aria-hidden="true">↗</span></button></div><p class="input-hint">Можно заполнить одно или оба поля.</p></form></div>`, 'home');
 const date = document.querySelector('#birth'), name = document.querySelector('#name');
 date.addEventListener('input', () => {
  const s = date.value.replace(/\D/g, '').slice(0, 8);
  date.value = s.slice(0, 2) + (s.length > 2 ? '.' + s.slice(2, 4) : '') + (s.length > 4 ? '.' + s.slice(4) : '');
  values.date = date.value;
  date.setAttribute('aria-invalid', 'false');
  document.querySelector('#birth-error').textContent = '';
 });
 name.addEventListener('input', () => {
  values.name = name.value;
  const invalid = name.value && !latinInputPattern.test(name.value);
  document.querySelector('#name-error').textContent = invalid ? 'Use Latin letters · Используйте латинский алфавит' : '';
  name.setAttribute('aria-invalid', String(!!invalid));
 });
 document.querySelector('#calculator').onsubmit = e => {
  e.preventDefault();
  values = {date:date.value.trim(), name:name.value.trim()};
  document.querySelectorAll('.error').forEach(el => el.textContent = '');
  [date, name].forEach(el => el.setAttribute('aria-invalid', 'false'));
  let firstInvalid;
  if (!values.date && !values.name) {
   error(document.querySelector('#birth-error'), 'Введите дату рождения или имя');
   date.focus();
   return;
  }
  for (const [value, calculate, input, errorId] of [[values.date, calculateBirth, date, '#birth-error'], [values.name, calculateName, name, '#name-error']]) {
   if (!value) continue;
   try { calculate(value); } catch (err) {
    error(document.querySelector(errorId), err.message);
    input.setAttribute('aria-invalid', 'true');
    firstInvalid ||= input;
   }
  }
  if (firstInvalid) firstInvalid.focus();
  else{track('calculation');go('/results')};
 };
}

function sections(data){return (data||[]).map(([title,text],i)=>`<details ${i===0?'open':''}><summary>${esc(title)}<span>+</span></summary><p>${esc(text)}</p></details>`).join('')}
function resultCard(n, label, title, body, kind) {
 return `<article class="result-card" data-result="${kind}"><div class="result-top"><span class="eyebrow">${label}</span><span class="result-orbit">✳</span></div><div class="number">${n}</div><h3>${esc(title)}</h3>${body}</article>`;
}

function results() {
 let birth, name;
 try {
  if (values.date) birth = calculateBirth(values.date);
  if (values.name) name = calculateName(values.name);
 } catch { return home(); }
 if (!birth && !name) return home();
 const daySummary = birth ? `<section class="day-summary" aria-label="Мой календарь"><dl class="day-summary-values">${[['personal','Личный день',birth.personalDay.value],['general','Общий день',birth.generalDay.value],['year','Личный год',birth.personalYear],['month','Личный месяц',birth.personalMonth]].map(([kind,label,value])=>`<div><dt>${label}</dt><dd data-day-value="${kind}">${value}</dd></div>`).join('')}</dl><div class="day-summary-details"><p>Подробнее в Моём календаре</p>${link('/calendar','МОЙ КАЛЕНДАРЬ','button secondary')}</div></section>` : '';
 const consciousness = birth ? resultCard(birth.consciousness.value, 'Число сознания', birth.consciousness.data.name, `<p class="calc">${esc(birth.consciousness.calc)}</p><p class="intro">Рождённые ${esc(birth.consciousness.data.days)} числа</p><div class="qualities"><p><b>В плюсе</b>${esc(birth.consciousness.data.plus)}</p><p><b>В минусе</b>${esc(birth.consciousness.data.minus)}</p></div>${sections(birth.consciousness.data.sections)}`, 'consciousness') : '';
 const mission = birth ? resultCard(birth.mission.value, 'Число миссии', birth.mission.data.name, `<p class="calc">${esc(birth.mission.calc)}</p><p class="intro">${esc(birth.mission.data.text)}</p>${sections(birth.mission.data.sections)}`, 'mission') : '';
 const nameCard = name ? resultCard(name.value, 'Число имени', name.data.title, `<p class="calc">${esc(name.calc)}</p><div class="letter-row" dir="ltr" data-i18n-skip>${name.characters.map(([c,n]) => n===null?`<span class="letter-separator${c===' '?' letter-space':''}">${esc(c)}</span>`:`<span>${esc(c)}<small>${n}</small></span>`).join('')}</div><p class="intro">${esc(name.data.summary)}</p><div class="tags">${name.data.keys.map(k => `<span>${esc(k)}</span>`).join('')}</div>${sections(name.data.sections)}<details><summary>Классическая трактовка <span>+</span></summary><p>Планета: ${esc(name.data.classic.planet)}. Дни: ${esc(name.data.classic.days)}.</p><p>В плюсе: ${esc(name.data.classic.plus)}</p><p>В минусе: ${esc(name.data.classic.minus)}</p><p>${esc(name.data.classic.mission)}</p></details>`, 'name') : '';
 shell(`<div class="page-head"><button class="text-button" id="edit">← Изменить данные</button><h1>Результаты расчёта</h1><p>${esc([values.name,values.date].filter(Boolean).join(' · '))}</p></div><section class="energy-results" aria-label="${birth ? 'Ваши энергии' : 'Число имени'}">${birth ? '<div class="section-heading"><h2>Ваши энергии</h2></div>' : ''}<div class="result-grid energy-grid ${birth && name ? 'three' : ''}">${consciousness}${mission}${nameCard}</div></section>${daySummary}`, 'page results');
 document.querySelector('#edit').onclick = () => go('/');
}

function about(){renderAbout({shell,link})}
function rating(m){return Number(m.review_count)?`<span class="star">★</span> ${Number(m.rating).toFixed(1)} <span class="muted">· ${m.review_count} отзыв.</span>`:'Пока нет отзывов'}
async function masters(){
 shell(`<div class="page-head"><h1>Найти мастера</h1></div><form class="search-form master-search-form">${locationFields('search-city',selectedLocation,{cityRequired:false})}<button class="button" type="submit">Найти мастера <span>↗</span></button><p class="error" id="search-error" role="alert"></p></form><div id="master-list" aria-live="polite"><div class="empty-state"><span class="empty-icon">⌖</span><h2>Выберите страну</h2><p>Укажите город, чтобы сначала увидеть местных мастеров, или найдите специалистов по всей стране.</p></div></div>`,'page masters');
 mountLocation('search-city');const current=routeId;let requestId=0;
 async function search(){
  const err=document.querySelector('#search-error');err.textContent='';let city;
  try{city=readLocation('search-city',{requireCity:false})}catch(e){return error(err,e.message)}
  rememberLocation(city);const requested=++requestId,box=document.querySelector('#master-list');box.innerHTML='<p class="loading">Ищем мастеров…</p>';
  try{
   const query=new URLSearchParams({country_code:city.country_code,city_name:city.name}),data=await api('/masters?'+query);
   if(routeId!==current||requested!==requestId)return;track('master_search');
   box.innerHTML=data.masters.length?`<div class="list-heading"><span>${locationLabel(locationPayload(city))}</span><span>${data.masters.length} мастер(ов)</span></div><div class="master-grid">${data.masters.map(m=>`<a class="master-card" href="/masters/${m.id}" data-link><div class="portrait"><img src="/api/files/${m.photo}" alt="${esc(m.name)}" loading="lazy"><span class="distance">${m.same_city?'В вашем городе':m.distance!==null?m.distance+' км':'В выбранной стране'}</span></div><div class="master-info"><span class="eyebrow">${locationLabel(m)}</span><h2 data-i18n-skip>${esc(m.name)} <span>↗</span></h2><p data-i18n-skip>${esc(m.credentials)}</p><div class="rating">${rating(m)}</div>${m.promoted?'<span class="promotion-badge">Продвигаемая карточка</span>':''}${m.review_preview?`<blockquote class="review-preview" data-i18n-skip>${esc(m.review_preview)}</blockquote>`:''}</div></a>`).join('')}</div>`:`<div class="empty-state"><span class="empty-icon">⌖</span><h2>Мастера не найдены</h2><p>В выбранной стране пока нет опубликованных анкет.</p>${link('/account','Вы мастер? Создайте профиль ↗','text-link')}</div>`;
   translateDocument();
  }catch(e){if(routeId===current&&requested===requestId){box.innerHTML='';error(err,e.message)}}
 }
 document.querySelector('.search-form').onsubmit=e=>{e.preventDefault();search()};if(document.querySelector('#search-country').value)search();
}
async function master(id){shell('<p class="loading">Загружаем профиль…</p>','page');const current=routeId;try{const m=await api('/masters/'+id);if(routeId!==current)return;track('master_view',{master_id:id});updateSeo({title:m.name+' — '+translateText('Мастер SYUCAI'),description:[m.name,m.city_name,m.country].filter(Boolean).join(' · '),image:location.origin+'/api/files/'+m.photo,schema:{'@type':'Person',name:m.name,image:location.origin+'/api/files/'+m.photo}});shell(`<a href="/masters" data-link class="text-link">← К поиску мастера</a><div class="profile-grid"><div><img class="profile-photo" src="/api/files/${m.photo}" alt="${esc(m.name)}"><button class="button full" id="contact">Связаться с мастером <span>↗</span></button><div id="contact-box" hidden><form id="contact-form">${locationFields('contact-city',selectedLocation)}<label class="form-label" for="message">Ваше сообщение</label><textarea id="message" class="control" rows="6" maxlength="2000" required></textarea><p class="fineprint">Откроется WhatsApp. Сообщение отправите вы.</p><p class="error" id="contact-error" role="alert"></p><button class="button full">Перейти в WhatsApp ↗</button></form></div></div><div class="profile-copy"><span class="eyebrow">${locationLabel(m)}</span><h1 data-i18n-skip>${esc(m.name)}</h1><div class="rating">${rating(m)}</div><h3>Квалификация</h3><p class="preline" data-i18n-skip>${esc(m.credentials)}</p><h3>О мастере</h3><p class="preline" data-i18n-skip>${esc(m.bio)}</p><section class="reviews"><h2>Отзывы <span class="muted">/ ${m.review_count}</span></h2>${m.reviews.length?m.reviews.map(r=>`<article class="review"><div><b data-i18n-skip>${esc(r.author)}</b><span class="star">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</span></div><p data-i18n-skip>${esc(r.text)}</p><small>${esc(r.created_at.slice(0,10))}</small></article>`).join(''):'<p class="muted">Отзывов пока нет.</p>'}<div id="review-composer"><p class="loading">Проверяем возможность оставить отзыв…</p></div></section></div></div>`,'page master-profile');
 mountLocation('contact-city');const contact=document.querySelector('#contact-box');document.querySelector('#contact').onclick=()=>{track('contact_open',{master_id:id});contact.hidden=!contact.hidden;if(!contact.hidden)document.querySelector('#contact-city').focus()};
 let edited=false;const message=document.querySelector('#message');message.addEventListener('input',()=>edited=true);function template(){let c;try{c=readLocation('contact-city')}catch{}if(!edited)translateGeneratedValue(message,`Добрый день, беспокою Вас с сайта syucai.me, я из г. ${c?.name||'[укажите город]'} хочу пройти консультацию по SYUCAI`)};template();document.querySelector('#contact-city').addEventListener('input',template);document.querySelector('#contact-country').addEventListener('change',template);
 document.querySelector('#contact-form').onsubmit=e=>{e.preventDefault();let c;try{c=readLocation('contact-city')}catch(err){return error(document.querySelector('#contact-error'),err.message)}if(!edited)template();rememberLocation(c);track('whatsapp_click',{master_id:id});window.location.assign(`https://wa.me/${m.phone}?text=${encodeURIComponent(message.value)}`)};
 mountReviewComposer({masterId:id,api,esc,link});
 }catch(e){if(routeId===current)shell(`<div class="empty-state"><h1>Не удалось открыть профиль</h1><p>${esc(e.message)}</p>${link('/masters','Вернуться к поиску','button')}</div>`,'page')}}
function auth(mode='register'){leaveAccount();shell(`<div class="auth-layout"><div class="auth-intro"><h1>Кабинет мастера</h1><p>Регистрация мастера проходит отдельно от регистрации пользователя.</p><p>1. Данные аккаунта. 2. Код из письма. 3. Анкета: WhatsApp, страна и город, фото и дипломы.</p>${mode==='register'?'<p class="registration-pricing-notice">Стоимость и условия размещения доступны в кабинете мастера после регистрации.</p>':''}</div><div class="auth-card"><div class="tabs"><button id="register-tab" class="${mode==='register'?'active':''}">Регистрация</button><button id="login-tab" class="${mode==='login'?'active':''}">Вход</button></div><h2>${mode==='register'?'Создать аккаунт':'Вход'}</h2><form id="auth-form">${mode==='register'?'<label class="form-label" for="master-first-name">Имя</label><input class="control" id="master-first-name" name="name" required minlength="1" maxlength="100" autocomplete="given-name"><label class="form-label" for="master-last-name">Фамилия</label><input class="control" id="master-last-name" name="lastName" required minlength="1" maxlength="100" autocomplete="family-name">':''}<label class="form-label" for="email">Email</label><input class="control" id="email" name="email" type="email" autocomplete="email" maxlength="254" required>${passwordControl('password','Пароль',mode==='register'?'new-password':'current-password',mode==='register'?10:1)}${mode==='register'?passwordControl('password-confirm','Повторите пароль','new-password',10):''}<p class="fineprint">${mode==='register'?'Не менее 10 символов. Используйте уникальный пароль.':'Введите email и пароль своего профиля мастера.'}</p>${mode==='register'?'<label class="consent"><input type="checkbox" name="newsletter"><span>Хочу получать новости SYUCAI по email. От подписки можно отказаться в личном кабинете.</span></label><label class="consent"><input type="checkbox" required><span>Мне исполнилось 18 лет. Принимаю Политику конфиденциальности и Условия использования и согласен на обработку данных для создания аккаунта и публикации профиля.</span></label><p class="fineprint"><a href="/privacy" target="_blank" rel="noopener noreferrer">Прочитать Политику конфиденциальности и Условия использования</a></p>':''}${mode==='login'?'<button type="button" class="text-button text-link forgot-password" id="forgot-password">Забыли пароль?</button>':''}<p id="auth-error" class="error" role="alert"></p><button class="button full">${mode==='register'?'Создать аккаунт':'Войти'} <span>↗</span></button></form><p class="fineprint">Для регистрации мастера отдельный аккаунт пользователя не требуется.</p></div></div>`,'page account');mountPasswordControls();for(const input of document.querySelectorAll('#password,#password-confirm'))input.addEventListener('input',()=>{document.querySelector('#auth-error').textContent='';document.querySelector('#password-confirm')?.setAttribute('aria-invalid','false')});document.querySelector('#register-tab').onclick=()=>auth('register');document.querySelector('#login-tab').onclick=()=>auth('login');document.querySelector('#forgot-password')?.addEventListener('click',()=>{const email=document.querySelector('#email').value;leaveAccount=renderPasswordRecovery({shell,api,esc,type:'master',email,onCancel:()=>auth('login'),onSuccess:account})});document.querySelector('#auth-form').onsubmit=async e=>{e.preventDefault();if(mode==='register'&&e.target.elements.password.value!==e.target.elements.passwordConfirm.value){const confirmation=document.querySelector('#password-confirm');confirmation.setAttribute('aria-invalid','true');error(document.querySelector('#auth-error'),'Пароли не совпадают');confirmation.focus();return}const button=e.submitter;button.disabled=true;try{const result=await api('/auth/'+mode,{method:'POST',body:{...Object.fromEntries(new FormData(e.target)),registrationType:'master',...(mode==='register'?{newsletter:e.target.elements.newsletter.checked}:{})}});if(mode==='register')track('registration');if(location.pathname==='/account')await account({openEmailCode:mode==='register',verification:result.verification})}catch(err){error(document.querySelector('#auth-error'),err.message)}finally{button.disabled=false}}}
async function account(options={}){leaveAccount();leaveAccount=()=>{};shell('<p class="loading">Открываем кабинет…</p>','page');const current=routeId;try{me=await api('/me');if(routeId!==current)return;if(!me.user)return auth(new URLSearchParams(location.search).get('mode')==='login'?'login':'register');let draft={};try{draft=JSON.parse(me.draft?.data||'{}')}catch{}const p={...me.profile,...draft};if(me.user.deleted_at)p.status='deleted';else if(me.user.archived_at)p.status='archived';else if(!me.profile&&me.user.application_status==='rejected'){p.status='rejected';p.moderation_note=me.user.application_note}const editing=new URLSearchParams(location.search).get('edit')==='1'&&['approved','rejected'].includes(p.status);if(me.profile&&!editing){leaveAccount=renderMasterDashboard({shell,api,esc,link,me,onSaved:account,onLogout:async()=>{await api('/auth/logout',{method:'POST'});auth('login')}});return}shell(`<div class="account-head"><div><span class="eyebrow">ЛИЧНЫЙ КАБИНЕТ</span><h1>Профиль мастера<span class="accent">.</span></h1><p class="muted">${esc(me.user.email)}</p></div><button class="text-button" id="logout">Выйти ↗</button></div>${link('/account/support','Поддержка','text-link')}${me.profile?link('/account','← Кабинет мастера','text-link'):''}${!me.profile?'<section class="master-onboarding"><h2>Завершите регистрацию мастера</h2><p>Укажите WhatsApp, страну и город, добавьте фотографию профиля и хотя бы один диплом. После заполнения отправьте анкету на проверку.</p><p>Регистрация пользователя для этого не требуется.</p></section>':''}<section id="email-verification"></section><div class="status-banner"><span class="status-dot ${p.status==='approved'?'green':''}"></span><div><b>${statusText(p.status)}</b><p>${p.status==='archived'?'Анкета скрыта администратором. Восстановление доступно в разделе «Архив».':p.status==='deleted'?'Профиль удалён. Можно зарегистрироваться заново в разделе мастеров с тем же email.':p.status==='approved'?'Ваша анкета доступна посетителям. Изменения отправят её на повторную проверку.':p.status==='pending'?'Анкета сохранена. Она появится в каталоге после проверки документов администратором или модератором.':p.status==='rejected'?'Уточните описание и документы, затем отправьте анкету ещё раз.':'Заполните анкету, добавьте фото и диплом. Публикация — после проверки.'}</p>${p.moderation_note?`<p class="preline" data-i18n-skip>${esc(p.moderation_note)}</p>`:''}</div></div><div class="dashboard-grid"><section class="upload-panel"><h2>01 / Фото профиля и дипломы</h2><p class="fineprint">Для карточки загрузите свою фотографию. Дипломы и сертификаты прикрепите отдельно ниже.</p><div id="uploaded-photo">${me.files?.find(f=>f.kind==='photo')?`<img class="upload-preview" src="/api/files/${me.files.find(f=>f.kind==='photo').id}" alt="Ваше фото">`:'<div class="photo-placeholder">＋</div>'}</div><label class="upload-button">Загрузить фото<input type="file" id="photo-file" accept="image/jpeg,image/png,image/webp"></label><p class="fineprint">JPG, PNG или WebP · до 5 МБ</p><h3>Дипломы и сертификаты</h3><p class="fineprint">Документы доступны Вам, администратору и модераторам для проверки. Посетители их не видят.</p><ul id="file-list">${(me.files||[]).filter(f=>f.kind==='document').map(f=>`<li data-i18n-skip><a href="/api/files/${f.id}" target="_blank" rel="noopener">${esc(f.name)} ↗</a></li>`).join('')}</ul><label class="upload-button">Добавить документ<input type="file" id="document-file" accept="application/pdf,image/jpeg,image/png"></label><p class="fineprint">PDF, JPG или PNG · до 5 МБ · до 5 документов</p><p class="error" id="upload-error" role="alert"></p><p id="upload-status" role="status"></p></section><section><h2>02 / Ваша анкета</h2><form id="profile-form"><p id="draft-status" class="fineprint" role="status"></p><label class="form-label">Имя и фамилия<input class="control" name="name" readonly required minlength="3" maxlength="201" value="${esc(me.user.display_name&&me.user.last_name?me.user.display_name+' '+me.user.last_name:p.name)}" placeholder="Анара Каирбекова / Anara Kairbekova"></label>${locationFields('profile-city',p)}<label class="form-label">WhatsApp<input class="control" name="phone" type="tel" required pattern="[+]?[0-9]{10,15}" value="${esc(p.phone)}" placeholder="+77000000000"></label><p class="fineprint">Введите номер без пробелов с кодом страны. Контакт будет публичным.</p><label class="form-label">Квалификация и регалии<textarea class="control" name="credentials" required minlength="5" maxlength="1000" rows="3" placeholder="Обучение, специализация, опыт">${esc(p.credentials)}</textarea></label><label class="form-label">О себе<textarea class="control" name="bio" required minlength="80" maxlength="4000" rows="7" placeholder="Расскажите о своём подходе и формате консультации (от 80 символов)">${esc(p.bio)}</textarea></label><label class="consent"><input type="checkbox" required><span>Подтверждаю достоверность сведений и согласен на публикацию фото, описания, города и контакта.</span></label><p class="error" id="profile-error" role="alert"></p><p id="profile-status" role="status"></p><button class="button full">Сохранить и отправить на проверку <span aria-hidden="true">↗</span></button></form></section></div>${masterNewsletterForm(me.user)}${membershipNotice(me.trial)}<section id="promotion-management" class="promotion-management"></section>`,'page dashboard');
 const stopEmailStatus=mountEmailStatus({api,user:me.user,esc,state:{...me.verification,...options.verification},autoOpen:!!options.openEmailCode});
 const stopNewsletter=mountMasterNewsletter({api});
 const renderPromotions=()=>mountPromotionPanel({api,profile:p,promotions:me.promotions||[],esc});renderPromotions();
 mountLocation('profile-city');const profileForm=document.querySelector('#profile-form');if(me.user.archived_at||me.user.deleted_at){for(const input of profileForm.querySelectorAll('input,textarea,select,button'))input.disabled=true;document.querySelector('#photo-file').disabled=true;document.querySelector('#document-file').disabled=true}
 let timer,dirty=false,finished=false,pending=Promise.resolve();
 function flushDraft(){clearTimeout(timer);if(!dirty||finished)return pending;dirty=false;const data={...Object.fromEntries(new FormData(profileForm)),city_text:document.querySelector('#profile-city').value};pending=pending.catch(()=>{}).then(()=>api('/profile/draft',{method:'PUT',body:data})).then(()=>{if(profileForm.isConnected){document.querySelector('#draft-status').textContent='Черновик сохранён';translateDocument()}}).catch(err=>{dirty=true;if(profileForm.isConnected)document.querySelector('#draft-status').textContent='Не удалось сохранить черновик. '+err.message;throw err});return pending}
 profileForm.addEventListener('input',()=>{finished=false;dirty=true;clearTimeout(timer);timer=setTimeout(()=>flushDraft().catch(()=>{}),600)});
 leaveAccount=()=>{stopEmailStatus();stopNewsletter();clearTimeout(timer);if(dirty&&!finished)flushDraft().catch(()=>{});leaveAccount=()=>{}};
 document.querySelector('#logout').onclick=async()=>{try{await api('/auth/logout',{method:'POST'});auth('login')}catch(e){error(document.querySelector('#profile-error'),e.message)}};
 for(const kind of ['photo','document'])document.querySelector('#'+kind+'-file').onchange=async e=>{const file=e.target.files[0];if(!file)return;const err=document.querySelector('#upload-error'),status=document.querySelector('#upload-status');err.textContent='';if(file.size>5*1024*1024)return error(err,'Максимальный размер файла — 5 МБ');const form=new FormData();form.append('file',file);form.append('kind',kind);e.target.disabled=true;status.textContent='Загружаем…';try{const f=await api('/files',{method:'POST',body:form});if(kind==='photo')document.querySelector('#uploaded-photo').innerHTML=`<img class="upload-preview" src="/api/files/${f.id}" alt="Ваше фото">`;else{const li=document.createElement('li');li.dataset.i18nSkip='';li.textContent=f.name;document.querySelector('#file-list').append(li)}status.textContent='Файл загружен. Отправьте заполненную анкету на проверку.'}catch(ex){error(err,ex.message);status.textContent=''}finally{e.target.disabled=false;e.target.value=''}};
 document.querySelector('#profile-form').onsubmit=async e=>{e.preventDefault();if(!me.user.email_verified_at){stopEmailStatus.open();return}const err=document.querySelector('#profile-error');err.textContent='';let city;try{city=readLocation('profile-city')}catch(ex){return error(err,ex.message)}const button=e.submitter;button.disabled=true;try{await flushDraft();await api('/profile',{method:'PUT',body:{...Object.fromEntries(new FormData(e.target)),...locationPayload(city)}});finished=true;dirty=false;track('profile_submit');if(routeId!==current)return;history.replaceState({},'','/account');await account();window.scrollTo({top:0,behavior:'instant'});document.querySelector('#master-application-state h2')?.focus({preventScroll:true})}catch(ex){error(err,ex.message)}finally{button.disabled=false}};
 }catch(e){if(routeId===current)shell(`<div class="empty-state"><h1>Кабинет временно недоступен</h1><p>${esc(e.message)}</p><button class="button" id="retry">Попробовать ещё раз</button></div>`,'page');document.querySelector('#retry')?.addEventListener('click',account)}}
function privacy(){renderPrivacy({shell,link})}

function render(){routeId++;leaveAccount();leaveCalendar();const path=basePath(location.pathname);document.title=({'/':'SYUCAI — расчёт по имени и дате рождения','/calendar':'Мой календарь — SYUCAI','/results':'Ваш расчёт — SYUCAI','/about':'О SYUCAI','/masters':'Найти мастера — SYUCAI','/account':'Кабинет мастера — SYUCAI','/account/support':'Поддержка — SYUCAI','/cabinet':'Личный кабинет — SYUCAI','/moderator':'Панель модератора — SYUCAI','/blog':'Блог SYUCAI','/verify-email':'Подтверждение email — SYUCAI','/privacy':'Политика конфиденциальности — SYUCAI'})[path]||'Мастер — SYUCAI';if(path==='/')home();else if(path==='/calendar')renderCalendar({shell,birthValue:values.date,onBirthChange:date=>values.date=date});else if(path==='/results')results();else if(path==='/about')about();else if(path==='/guide')shell(guideMarkup({t:translateText,link,esc}),'page');else if(path==='/masters')masters();else if(path==='/account')account();else if(path==='/account/support')renderMasterSupport({shell,api,esc,link,setCleanup:cleanup=>{leaveAccount();leaveAccount=cleanup}});else if(path==='/cabinet')renderMemberAccount({shell,api,esc,link,setCleanup:cleanup=>{leaveAccount();leaveAccount=cleanup}});else if(path==='/moderator')renderModerator({shell,api,esc,link});else if(path==='/blog'||path.startsWith('/blog/'))renderBlog({shell,api,esc,link,slug:path.split('/')[2]});else if(path==='/privacy')privacy();else if(path==='/verify-email')renderEmailVerification({shell,api,link});else if(path==='/admin')renderAdmin({shell,api,esc});else if(/^\/masters\/[a-f0-9-]+$/.test(path))master(path.split('/')[2]);else shell(`<div class="empty-state"><h1>Этой страницы пока нет</h1>${link('/','На главную','button')}</div>`,'page');if(!path.startsWith('/blog/'))updateSeo();analyticsPage()}
// Keep the server-rendered language and canonical until its catalog is loaded.
async function start(){
 await initializeTranslations();
 const path=basePath(location.pathname);
 if(publicRoute(path))history.replaceState({},'',localePath(path,currentLanguage())+location.search);
 if(path==='/'){
  values.date=(document.querySelector('#birth')?.value||'').replace(/^(\d{2})(\d{2})(\d{4})$/,'$1.$2.$3');
  values.name=document.querySelector('#name')?.value||'';
 }
 started=true;render();initializeAnalytics();
}
document.addEventListener('syucai:languagechange',()=>{if(!started)return;const path=basePath(location.pathname);if(publicRoute(path))history.replaceState({},'',localePath(path,currentLanguage())+location.search);for(const a of document.querySelectorAll('a[data-link]')){const href=a.getAttribute('href');if(href?.startsWith('/'))a.href=localePath(href,currentLanguage())}if(!path.startsWith('/blog/'))updateSeo();refreshLocations()});
start();
