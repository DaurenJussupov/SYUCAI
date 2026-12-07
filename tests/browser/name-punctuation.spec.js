import {test,expect} from '@playwright/test';
for(const withBirth of [false,true])test('dots and dashes stay unnumbered in '+(withBirth?'combined':'name-only')+' results',async({page})=>{
 const raw='A. B—C–D-E.';await page.setViewportSize({width:390,height:844});await page.addInitScript(()=>localStorage.setItem('syucai-analytics-consent','no'));
 await page.goto('/');await page.locator('#calculator').waitFor();if(withBirth)await page.locator('#birth').fill('24091987');await page.locator('#name').fill(raw);
 await expect(page.locator('#name-error')).toBeEmpty();await expect(page.locator('#name')).toHaveAttribute('aria-invalid','false');await page.getByRole('button',{name:'Рассчитать',exact:true}).click();await expect(page).toHaveURL(/\/results$/);
 const result=page.locator('[data-result=name]'),row=result.locator('.letter-row');await expect(result.locator('.number')).toHaveText('6');await expect(row.locator('small')).toHaveText(['1','2','3','4','5']);await expect(row.locator('.letter-separator small')).toHaveCount(0);
 expect(await row.locator(':scope > span').evaluateAll(nodes=>nodes.map(node=>node.firstChild.textContent).join(''))).toBe(raw);await expect(page.locator('.page-head p')).toContainText(raw);
 expect(await row.locator('.letter-separator').evaluateAll(nodes=>nodes.every(node=>getComputedStyle(node).borderTopWidth==='0px'))).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 if(!withBirth){await row.screenshot({path:'/tmp/syucai-name-punctuation-mobile.png'});await page.locator('#language-button').click();await page.locator('[data-language=ar]').click();await expect(page.locator('html')).toHaveAttribute('dir','rtl');await expect(row).toHaveAttribute('dir','ltr');expect(await row.locator(':scope > span').evaluateAll(nodes=>nodes.map(node=>node.firstChild.textContent).join(''))).toBe(raw)}
 await page.locator('#edit').click();await expect(page.locator('#name')).toHaveValue(raw);
});
test('punctuation-only input and non-Latin letters still fail validation',async({page})=>{
 await page.goto('/');await page.locator('#calculator').waitFor();
 for(const value of ['... — -','A.Б','A1.B']){await page.locator('#name').fill(value);await page.getByRole('button',{name:'Рассчитать',exact:true}).click();await expect(page.locator('#name-error')).toContainText('Use Latin letters');await expect(page.locator('#name')).toHaveAttribute('aria-invalid','true');await expect(page).toHaveURL('http://127.0.0.1:8787/')}
 await page.locator('#name').fill('An.na—');await expect(page.locator('#name-error')).toBeEmpty();await page.locator('#name').press('Enter');await expect(page.locator('[data-result=name] .number')).toHaveText('3');
});
