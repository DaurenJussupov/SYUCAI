import {test,expect} from '@playwright/test';
import {robotsAllows} from '../helpers/robots.js';
import {blogSources} from '../../shared/blog-translations.js';
import source from '../../src/i18n/source.json' with {type:'json'};
test('public language URLs, canonical tags and FAQ survive navigation without leaking private routes into alternates',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/i18n/manifest.json*',r=>r.fulfill({json:{sourceHash:source.sourceHash,languages:{ru:{status:'ready'},en:{status:'ready'}}}}));await page.route('**/i18n/en.json*',r=>r.fulfill({json:{locale:'en',sourceHash:source.sourceHash,status:'ready',translations:Object.fromEntries(source.strings.map((s,i)=>[s,`English ${i} ${(s.match(/\{\d+\}/g)||[]).join(' ')}`]))}}));
 await page.setViewportSize({width:390,height:844});await page.goto('/en/guide');await expect(page.locator('html')).toHaveAttribute('lang','en');await expect(page.locator('.seo-guide h1')).toContainText('English');await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href','https://syucai.me/en/guide');expect(await page.locator('#seo-structured-data').textContent()).toContain('FAQPage');await page.locator('.menu-button').click();await expect(page.locator('#site-menu a[href="/en/about"]')).toBeVisible();await page.locator('#site-menu a[href="/en/about"]').click();await expect(page).toHaveURL(/\/en\/about$/);await page.goBack();await expect(page.locator('html')).toHaveAttribute('lang','en');await expect(page.locator('.seo-guide')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.goto('/cabinet');await expect(page.locator('#auth-form')).toBeVisible();await expect(page.locator('link[rel=alternate][hreflang]')).toHaveCount(0);await expect(page.locator('meta[name=robots]')).toHaveAttribute('content','noindex,follow');expect(errors).toEqual([]);
});

test('unknown URLs send HTTP 404 and private route aliases keep the correct destination',async({page,request})=>{
 for(const path of ['/missing-page','/en/missing-page','/assets/missing.js','/en/sitemap.xml']){
  const response=await request.get(path);expect(response.status(),path).toBe(404);
 }
 const response=await page.goto('/missing-page');expect(response.status()).toBe(404);await expect(page.getByRole('heading',{name:'Этой страницы пока нет'})).toBeVisible();await expect(page.locator('meta[name=robots]')).toHaveAttribute('content','noindex,follow');
 const alias=await request.get('/en/cabinet',{maxRedirects:0});expect(alias.status()).toBe(308);expect(alias.headers().location).toBe('https://syucai.me/cabinet');await page.goto('/cabinet');await expect(page.locator('#auth-form')).toBeVisible();
});
test('crawler can render a public article with the robots rules applied to API requests',async({page,request})=>{
 const robots=await(await request.get('/robots.txt')).text(),posts=await(await request.get('/api/blog')).json();expect(posts.posts.length).toBeGreaterThan(0);const post=posts.posts[0],blocked=[];
 await page.addInitScript(()=>localStorage.setItem('syucai-analytics-consent','no'));
 await page.route('**/api/**',route=>{const url=new URL(route.request().url());if(!robotsAllows(robots,url.pathname+url.search)){blocked.push(url.pathname);return route.abort()}return route.continue()});
 const response=await page.goto('/blog/'+post.slug);expect(response.status()).toBe(200);await expect(page.locator('.blog-article header h1')).toHaveText(post.title.replace(/Сюцай/gi,'SYUCAI'));await expect(page.locator('.blog-content')).not.toBeEmpty();await expect(page.locator('#blog-interactions .loading')).toHaveCount(0);expect(blocked).not.toContain('/api/blog/'+post.slug);expect(blocked).not.toContain('/api/blog/'+post.slug+'/comments');
});

for(const path of ['/en/blog','/en/guide','/en/blog/'+blogSources[0].slug])test('language canonical stays stable while catalogs and article data load: '+path,async({page})=>{
 let releaseCatalog,releaseArticle,catalogRequested,articleRequested;
 const catalogGate=new Promise(resolve=>releaseCatalog=resolve),articleGate=new Promise(resolve=>releaseArticle=resolve),catalogStarted=new Promise(resolve=>catalogRequested=resolve),articleStarted=new Promise(resolve=>articleRequested=resolve);
 await page.addInitScript(()=>{localStorage.setItem('syucai-analytics-consent','no');window.canonicalHistory=[];new MutationObserver(()=>{const href=document.querySelector('link[rel=canonical]')?.href;if(href&&window.canonicalHistory.at(-1)!==href)window.canonicalHistory.push(href)}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['href']})});
 await page.route('**/i18n/manifest.json*',async route=>{catalogRequested();await catalogGate;await route.continue()});
 if(path.startsWith('/en/blog/'))await page.route('**/api/blog/'+blogSources[0].slug,async route=>{articleRequested();await articleGate;await route.continue()});
 const expected='https://syucai.me'+path;
 try{
  await page.goto(path);await catalogStarted;await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',expected);releaseCatalog();
  if(path.startsWith('/en/blog/')){await articleStarted;await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',expected);releaseArticle();await page.locator('.blog-article header h1').waitFor()}
  await expect(page.locator('#language-button')).toBeVisible();await expect(page.locator('html')).toHaveAttribute('lang','en');await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href',expected);expect(await page.evaluate(()=>window.canonicalHistory)).toEqual([expected]);
 }finally{releaseCatalog();releaseArticle()}
});

test('calculator keeps data entered into the server-rendered form before the catalog finishes loading',async({page})=>{
 let release,requested;const gate=new Promise(resolve=>release=resolve),started=new Promise(resolve=>requested=resolve);
 await page.route('**/i18n/manifest.json*',async route=>{requested();await gate;await route.continue()});
 try{await page.goto('/');await started;await page.locator('#birth').fill('24091987');await page.locator('#name').fill('Anna');release();await page.locator('#calculator').waitFor();await expect(page.locator('#birth')).toHaveValue('24.09.1987');await expect(page.locator('#name')).toHaveValue('Anna');await page.getByRole('button',{name:'Рассчитать',exact:true}).click();await expect(page).toHaveURL(/\/results$/);await expect(page.locator('.energy-grid .number')).toHaveText(['6','4','3'])}finally{release()}
});
