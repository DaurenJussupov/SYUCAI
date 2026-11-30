import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {database} from './helpers/database.js';
import {robotsAllows} from './helpers/robots.js';
import {handleSeo} from '../worker/seo.js';
import worker from '../worker/index.js';
import {localePath,splitLocale} from '../shared/site-routing.js';
import {seoPages,guideQuestions} from '../shared/seo-content.js';
const root='https://syucai.me',id='00000000-0000-4000-8000-000000000001';
function fixture(){const e={...database()},dictionary=Object.fromEntries(Object.values(seoPages).flatMap(p=>[[p.title,'English '+p.heading],[p.heading,'English heading'],[p.description,'English description']]));e.ASSETS={fetch:async r=>{const path=new URL(r.url).pathname;if(path==='/index.html')return new Response(readFileSync('index.html','utf8'));if(path==='/i18n/manifest.json')return Response.json({languages:{ru:{status:'ready'},en:{status:'ready'},tg:{status:'unavailable'},tt:{status:'partial'}}});if(path==='/i18n/en.json')return Response.json({translations:dictionary});if(path==='/assets/app.js')return new Response('/* real asset */',{headers:{'Content-Type':'text/javascript'}});if(path==='/logo.PNG')return new Response('image',{headers:{'Content-Type':'image/png'}});return new Response(readFileSync('index.html','utf8'),{headers:{'Content-Type':'text/html; charset=utf-8'}})}};return e}
const request=(e,path,headers={})=>handleSeo(new Request(root+path,{headers}),e);
test('language routes contain indexable HTML, canonical metadata, real FAQ and only ready language alternates without JavaScript',async()=>{const e=fixture();try{const response=await request(e,'/en/guide'),html=await response.text();assert.equal(response.status,200);assert.match(html,/<html lang="en"/);assert.match(html,/<h1>English heading<\/h1>/);assert.match(html,/<link rel="canonical" href="https:\/\/syucai.me\/en\/guide">/);assert.match(html,/hreflang="en"/);assert.doesNotMatch(html,/hreflang="(?:tt|tg)"/);assert.match(html,/FAQPage/);assert.match(html,/24.09.1987/);assert.equal(html,(await(await request(e,'/en/guide',{'User-Agent':'Googlebot'})).text()));const schema=JSON.parse(html.match(/<script id="seo-structured-data" type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);assert.equal(schema['@graph'].find(x=>x['@type']==='FAQPage').mainEntity.length,guideQuestions.length);const partial=await request(e,'/tt/guide');assert.match(partial.headers.get('x-robots-tag'),/noindex/);assert.equal((await request(e,'/ru/about')).status,308);assert.equal(localePath('/en/account','en'),'/account');assert.equal(splitLocale('/zh-CN/about').locale,'zh-CN')}finally{e.close()}});
test('sitemap publishes only public approved profiles and published articles; raw article language has one canonical URL',async()=>{const e=fixture();try{e.sqlite.prepare("INSERT INTO accounts(id,email,password,salt) VALUES(?,'x@example.test','hash','salt')").run(id);e.sqlite.prepare("INSERT INTO profiles(id,name,city_id,country,lat,lon,bio,credentials,phone,status) VALUES(?,'Master','almaty','KZ',43,76,'Bio','Diploma','7777','approved')").run(id);e.sqlite.prepare("INSERT INTO blog_posts(id,slug,title,excerpt,content,status,published_at,author_id) VALUES('post','public-news','Article <unsafe>','Summary','Body','published',CURRENT_TIMESTAMP,'admin')").run();e.sqlite.prepare("INSERT INTO blog_posts(id,slug,title,content,status,author_id) VALUES('draft','private-news','Private title','Private text','draft','admin')").run();const map=await(await request(e,'/sitemap.xml')).text();assert.match(map,new RegExp('/masters/'+id));assert.match(map,/public-news/);assert.doesNotMatch(map,/private-news|\/account|\/cabinet|\/admin|\/results|\/tt\//);const post=await(await request(e,'/en/blog/public-news')).text();assert.match(post,/rel="canonical" href="https:\/\/syucai.me\/blog\/public-news"/);assert.match(post,/lang="ru" data-i18n-skip/);assert.match(post,/Article &lt;unsafe&gt;/);assert.doesNotMatch(post,/hreflang="en"/);assert.match(post,/noindex,follow/);assert.match(post,/BlogPosting/);assert.equal((await request(e,'/blog/private-news')).status,404);e.sqlite.prepare("UPDATE profiles SET status='draft'").run();assert.equal((await request(e,'/masters/'+id)).status,404);const updated=await(await request(e,'/sitemap.xml')).text();assert.doesNotMatch(updated,new RegExp('/masters/'+id))}finally{e.close()}});
test('crawler resources expose public references, private pages are noindex, calculator inputs never submit personal data via GET',async()=>{const e=fixture();try{assert.match(await(await request(e,'/robots.txt')).text(),/Sitemap: https:\/\/syucai.me\/sitemap.xml/);assert.match(await(await request(e,'/llms.txt')).text(),/Calculation guide/);const home=await(await request(e,'/')).text();assert.match(home,/<input[^>]+id="birth"/);assert.doesNotMatch(home,/<form/);for(const path of ['/account','/cabinet','/admin','/results']){const r=await worker.fetch(new Request(root+path),e);assert.match(r.headers.get('X-Robots-Tag'),/noindex/)}const alias=await handleSeo(new Request('https://syucai.workers.dev/en/guide'),e);assert.match(alias.headers.get('X-Robots-Tag'),/noindex/)}finally{e.close()}});
test('per-page coverage preserves translated routes and excludes only incomplete public pages from sitemap and robots',async()=>{const e=fixture(),assets=e.ASSETS.fetch;e.ASSETS.fetch=async r=>new URL(r.url).pathname==='/i18n/manifest.json'?Response.json({languages:{ru:{status:'ready'},en:{status:'partial',seoReady:{'/':true,'/guide':true,'/privacy':false}}}}):assets(r);try{assert.match((await request(e,'/en/guide')).headers.get('x-robots-tag'),/^index,/);assert.match((await request(e,'/en/privacy')).headers.get('x-robots-tag'),/^noindex,/);const sitemap=await(await request(e,'/sitemap.xml')).text();assert.ok(sitemap.includes('<loc>https://syucai.me/en/guide</loc>'));assert.ok(!sitemap.includes('<loc>https://syucai.me/en/privacy</loc>'))}finally{e.close()}});

test('unknown application URLs return a real 404 instead of the SPA fallback, while assets and private routes remain available',async()=>{
 const e=fixture();try{
  for(const path of ['/not-a-real-page','/en/not-a-real-page','/en/sitemap.xml','/en/llms.txt','/missing.js','/account/not-a-real-page']){
   for(const method of ['GET','HEAD']){
    const response=await worker.fetch(new Request(root+path,{method}),e);
    assert.equal(response.status,404,path);assert.match(response.headers.get('X-Robots-Tag'),/noindex/);
    const body=await response.text();if(method==='HEAD')assert.equal(body,'');else{assert.match(body,/Этой страницы пока нет/);assert.doesNotMatch(body,/rel="alternate"/)}
   }
  }
  for(const path of ['/account','/account/support','/cabinet','/admin','/moderator','/verify-email','/results']){
   const response=await worker.fetch(new Request(root+path),e);assert.equal(response.status,200,path);assert.match(response.headers.get('X-Robots-Tag'),/noindex/);
  }
  for(const path of ['/assets/app.js','/logo.PNG']){const response=await worker.fetch(new Request(root+path),e);assert.equal(response.status,200,path);assert.doesNotMatch(response.headers.get('Content-Type'),/text\/html/)}
 }finally{e.close()}
});
test('duplicate entry URLs redirect to canonical routes and preserve verification query parameters',async()=>{
 const e=fixture();try{
  for(const [path,target] of [['/en/account?edit=1','/account?edit=1'],['/ru/cabinet/','/cabinet'],['/en/verify-email?token=test-token','/verify-email?token=test-token'],['/index.html?utm_source=test','/?utm_source=test'],['/index','/']]){
   const response=await worker.fetch(new Request(root+path),e);assert.equal(response.status,308,path);assert.equal(response.headers.get('Location'),root+target);
  }
  const api=await worker.fetch(new Request(root+'/api/blog'),e);assert.equal(api.status,200);assert.match(api.headers.get('Content-Type'),/application\/json/);assert.match(api.headers.get('X-Robots-Tag'),/noindex/);
 }finally{e.close()}
});

test('robots permits public rendering data while excluding account and moderation endpoints',async()=>{
 const e=fixture();try{
  const robots=await(await request(e,'/robots.txt')).text();
  for(const path of ['/','/en/guide','/calendar','/api/blog','/api/blog?offset=20','/api/blog/public-news','/api/blog/public-news/comments?offset=0','/api/masters?country_code=KZ&city_name=','/api/masters/'+id,'/api/files/public-photo','/api/blog-images/public-image','/i18n/en.json','/assets/app.js'])assert.equal(robotsAllows(robots,path),true,path);
  for(const path of ['/api/me','/api/auth/register','/api/profile','/api/admin/profiles','/api/moderator/comments','/api/support','/api/blog-editor','/api/masters-private','/admin','/moderator','/account','/account/support','/cabinet','/verify-email','/results'])assert.equal(robotsAllows(robots,path),false,path);
 }finally{e.close()}
});
