import {verifyTestAccount} from './verify-test-account.js';
import {test,expect} from '@playwright/test';
test.use({timezoneId:'Asia/Qyzylorda'});
const origin='http://127.0.0.1:8787';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j3ioAAAAASUVORK5CYII=','base64');
test('minimal home, Latin validation, exact calculations and responsive navigation',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.clock.install({time:new Date('2026-11-09T07:00:00Z')});
 await page.goto('/');await expect(page.locator('main input')).toHaveCount(2);
 await page.locator('#name').fill('Анна');await expect(page.locator('#name-error')).toContainText('Use Latin letters');
 await page.locator('#birth').fill('24091987');await page.locator('#name').fill('Anna');await page.clock.runFor(1500);await expect(page).toHaveURL(origin+'/');await page.getByRole('button',{name:'Рассчитать',exact:true}).click();await expect(page).toHaveURL(/\/results$/);
 await expect(page.locator('.day-summary [data-day-value]')).toHaveText(['9','3','7','9']);
 await expect(page.locator('.day-results')).toHaveCount(0);
 await expect(page.locator('.energy-grid .number')).toHaveText(['6','4','3']);
 await page.getByRole('link',{name:/Мастер SYUCAI в Вашем городе/}).click();await page.locator('#search-city').fill('Кызылорда, Казахстан');await page.getByRole('button',{name:'Найти мастера'}).click();await expect(page.locator('#master-list')).toContainText('пока нет опубликованных анкет');
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Открыть меню'}).click();await page.getByRole('link',{name:'О SYUCAI',exact:true}).click();await expect(page.getByRole('heading',{name:'Жанат Кожамжаров'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect(errors).toEqual([]);
});
test('real D1/R2 registration, private documents, moderation, reviews, contact and logout',async({page,browser})=>{
 const email=`master-${Date.now()}@example.com`,password='TestPassword123!';
 await page.goto('/account');await page.locator('#master-first-name').fill('Тестовый');await page.locator('#master-last-name').fill('мастер');await page.locator('#email').fill(email);await page.locator('#password').fill(password);await page.locator('#password-confirm').fill(password);await page.locator('.consent input[required]').check();await page.getByRole('button',{name:'Создать аккаунт'}).click();await expect(page.getByRole('heading',{name:'Профиль мастера.'})).toBeVisible();await verifyTestAccount(page);await expect(page.locator('#promotion-toggle')).toHaveCount(0);
 await page.locator('#photo-file').setInputFiles({name:'portrait.png',mimeType:'image/png',buffer:png});await expect(page.locator('#upload-status')).toContainText('Файл загружен');
 await expect(page.locator('#document-file')).toHaveCount(0);expect((await page.request.post('/api/files',{headers:{Origin:origin},multipart:{kind:'document',file:{name:'diploma.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nTest diploma\n%%EOF')}}})).status()).toBe(201);
 await expect(page.locator('#profile-form [name=name]')).toHaveValue('Тестовый мастер');await page.locator('#profile-city').fill('Алматы, Казахстан');await page.locator('[name=phone]').fill('+77001234567');await page.locator('[name=credentials]').fill('Тестовая квалификация');await page.locator('[name=bio]').fill('Тестовая анкета для автоматической проверки сайта. Это не настоящий мастер и не публичная рекомендация. Проверяем загрузку документов и публикацию.');await page.locator('.consent input[required]').check();await expect(page.locator('#promotion-toggle')).toHaveCount(0);await page.getByRole('button',{name:'Сохранить и отправить на проверку'}).click();await expect(page.locator('#master-application-state')).toContainText('Ваша анкета находится на проверке');await expect(page.locator('#profile-form')).toHaveCount(0);
 await expect(page.locator('#promotion-toggle')).toBeVisible();await expect(page.locator('#promotion-toggle')).toHaveAttribute('aria-disabled','true');await page.locator('#promotion-toggle').click({force:true});await expect(page.locator('#master-promotion-notice')).toHaveText('Ваша анкета находится на проверке');await expect(page.locator('#promotion-form')).toHaveCount(0);await page.reload();await expect(page.locator('#promotion-toggle')).toBeVisible();
 const me=await (await page.request.get('/api/me')).json(),id=me.user.id,doc=me.files.find(f=>f.kind==='document').id;
 const outsider=await browser.newContext();const other=await outsider.newPage();
 const privateResponse=await outsider.request.get(origin+'/api/files/'+doc);expect(privateResponse.status()).toBe(401);
 const before=await (await page.request.get('/api/masters?city=almaty')).json();expect(before.masters.some(m=>m.id===id)).toBe(false);
 const cross=await page.request.put('/api/profile',{headers:{Origin:'https://evil.example'},data:{}});expect(cross.status()).toBe(403);
 await other.goto(origin+'/admin');await other.locator('#admin-token').fill('incorrect-key');await other.getByRole('button',{name:'Открыть анкеты'}).click();await expect(other.locator('#admin-error')).toContainText('Неверный ключ администратора');
 await other.locator('#admin-token').fill('local-test-admin');await other.getByRole('button',{name:'Открыть анкеты'}).click();const card=other.locator('.admin-profile').filter({hasText:email});await expect(card).toBeVisible();
 const downloadPromise=other.waitForEvent('download');await card.getByRole('button',{name:/Документ: diploma.pdf/}).click();const download=await downloadPromise;expect(download.suggestedFilename()).toBe('diploma.pdf');
 await card.getByRole('button',{name:'Опубликовать',exact:true}).click();await expect(card).toHaveCount(0);await other.locator('[data-application-section=published]').click();await expect(card).toBeVisible();
 const after=await (await page.request.get('/api/masters?city=almaty')).json();expect(after.masters.find(m=>m.id===id)?.distance).toBe(0);
 await page.reload();await expect(page.locator('.membership-notice')).toContainText('размещение профиля мастера на платформе SYUCAI бесплатно');await page.locator('#promotion-toggle').click();await expect(page.locator('#promotion-days option')).toHaveCount(3);await page.locator('#promotion-days').selectOption('3');await expect(page.locator('#promotion-cost')).toHaveText('1200 ₸');await page.getByRole('button',{name:'Отправить заявку',exact:true}).click();await expect(page.locator('#promotion-notice')).toContainText('Заявка отправлена');
 await other.getByRole('button',{name:'Продвижение',exact:true}).click();const promotion=other.locator('.admin-promotion').filter({hasText:email});await expect(promotion).toContainText('3 дня');await promotion.getByRole('button',{name:'Активировать продвижение',exact:true}).click();await expect(promotion).toContainText('Продвижение активно');const boosted=await(await page.request.get('/api/masters?city=almaty')).json();expect(boosted.masters.find(m=>m.id===id).promoted).toBe(1);
 await page.reload();await page.locator('#promotion-toggle').click();await expect(page.locator('.promotion-history')).toContainText('Продвижение активно');

 const anonymous=await browser.newContext();expect((await anonymous.request.get(origin+'/api/files/'+doc)).status()).toBe(401);await anonymous.close();
 expect((await page.request.post(`/api/masters/${id}/reviews`,{headers:{Origin:origin},data:{author:'Мастер',rating:5,text:'Сам себе отзыв оставлять нельзя'}})).status()).toBe(401);
 await other.goto(origin+'/cabinet');await other.locator('#member-name').fill('Посетитель');await other.locator('#member-last-name').fill('Тестовый');await other.locator('#email').fill(`review-${Date.now()}@example.com`);await other.locator('#password').fill(password);await other.locator('#password-confirm').fill(password);await other.locator('.consent input[required]').check();await other.getByRole('button',{name:'Зарегистрироваться',exact:true}).click();await expect(other.locator('#member-preferences')).toBeVisible();await verifyTestAccount(other);
 await other.goto(origin+'/masters/'+id);await other.locator('summary').filter({hasText:'Оставить отзыв'}).click();await expect(other.locator('[name=author]')).toHaveValue('Посетитель');await other.locator('[name=text]').fill('Тестовый отзыв о консультации для проверки функций сайта.');await other.locator('[name=evidence]').setInputFiles({name:'receipt.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nTest consultation receipt\n%%EOF')});await other.getByRole('button',{name:'Отправить отзыв на модерацию'}).click();await expect(other.locator('#review-status')).toContainText('отправлен на модерацию');await expect(other.locator('.review')).toHaveCount(0);await other.goto(origin+'/admin');await other.getByRole('button',{name:'Отзывы',exact:true}).click();const reviewCard=other.locator('.admin-review').filter({hasText:'Тестовый мастер'}).filter({hasText:'Тестовый отзыв'}).first();await reviewCard.locator('[data-confirm-consultation]').check();await reviewCard.getByRole('button',{name:'Опубликовать',exact:true}).click();await expect(reviewCard).toContainText('Опубликовано');await other.goto(origin+'/masters/'+id);await expect(other.locator('.review')).toContainText('Тестовый отзыв');await expect(other.locator('.profile-copy > .rating')).toContainText('5.0');
 await other.getByRole('button',{name:'Связаться с мастером'}).click();await other.locator('#contact-city').fill('Алматы, Казахстан');await other.locator('#contact-city').dispatchEvent('input');await expect(other.locator('#message')).toHaveValue('Добрый день, беспокою Вас с сайта syucai.me, я из г. Алматы хочу пройти консультацию по SYUCAI');
 let target='';await other.route('https://wa.me/**',async route=>{target=route.request().url();await route.abort()});await other.getByRole('button',{name:'Перейти в WhatsApp'}).click();await expect.poll(()=>target).toContain('https://wa.me/77001234567?text=');expect(decodeURIComponent(target)).toContain('Алматы');
 await page.getByRole('button',{name:'Выйти',exact:false}).click();await expect(page.locator('#auth-form')).toBeVisible();expect((await (await page.request.get('/api/me')).json()).user).toBeNull();
 // Remove the test master from discovery; only local emulator data is used.
 await page.request.post('/api/admin/moderate',{headers:{Origin:origin,Authorization:'Bearer local-test-admin'},data:{id,status:'rejected'}});
 await outsider.close();
});

for (const mode of ['birth-only', 'name-only']) {
 test('calculate button accepts '+mode+' and keeps the other field optional', async ({page}) => {
  await page.clock.install({time:new Date('2026-11-09T07:00:00Z')});
  await page.goto('/');
  if (mode==='birth-only') await page.locator('#birth').fill('24091987');
  else await page.locator('#name').fill('Anna');
  await page.getByRole('button',{name:'Рассчитать',exact:true}).click();
  await expect(page).toHaveURL(/\/results$/);
  if (mode==='birth-only') {
   await expect(page.locator('.energy-grid .number')).toHaveText(['6','4']);
   await expect(page.locator('.day-summary [data-day-value]')).toHaveText(['9','3','7','9']);
   await expect(page.locator('[data-result="name"]')).toHaveCount(0);
   await expect(page.locator('[data-calendar-result], #calendar-panel, .calendar-cell')).toHaveCount(0);
  } else {
   await expect(page.locator('.number')).toHaveText(['3']);
   await expect(page.locator('.day-summary')).toHaveCount(0);
  }
 });
}
test('button and Enter validate supplied fields without silently ignoring errors', async ({page}) => {
 await page.goto('/');
 await page.getByRole('button',{name:'Рассчитать',exact:true}).click();
 await expect(page.locator('#birth-error')).toContainText('Введите дату рождения или имя');
 await page.locator('#birth').fill('31022000');await page.locator('#name').fill('Anna');
 await page.getByRole('button',{name:'Рассчитать',exact:true}).click();
 await expect(page.locator('#birth-error')).toContainText('Проверьте дату');
 await expect(page).toHaveURL(origin+'/');
 await page.locator('#birth').fill('24091987');await page.locator('#name').fill('Анна');
 await page.getByRole('button',{name:'Рассчитать',exact:true}).click();
 await expect(page.locator('#name-error')).toContainText('Use Latin letters');
 await page.locator('#name').fill('');await page.locator('#birth').press('Enter');
 await expect(page).toHaveURL(/\/results$/);await expect(page.locator('[data-result="consciousness"] .number')).toHaveText('6');
 await page.getByRole('button',{name:'Изменить данные'}).click();
 await page.locator('#birth').fill('');await page.locator('#name').fill('Anna');await page.locator('#name').press('Enter');
 await expect(page).toHaveURL(/\/results$/);await expect(page.locator('.number')).toHaveText(['3']);
});
