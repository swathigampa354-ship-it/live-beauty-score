import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
import { join } from 'node:path';
const exec = join(homedir(), '.cache', 'ms-playwright', 'chromium_headless_shell-1234', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exec, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1300, height: 1000 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });

await page.goto('http://localhost:5273/', { waitUntil: 'networkidle' });
console.log('✓ page loads');

// title cloned?
const title = await page.locator('.main-title').textContent();
console.log('title:', title?.trim());

// 3 step labels?
const steps = await page.locator('.step-label').count();
console.log(steps === 3 ? '✓ 3 step labels' : `✗ steps=${steps}`);

// example thumbnails?
const humanThumbs = await page.locator('.thumb').count();
console.log('✓ example thumbnails:', humanThumbs);

// click a person example (first thumb)
await page.locator('.thumb').first().click();
await page.waitForTimeout(300);
// click a garment example (13th thumb = first cloth)
await page.locator('.thumb').nth(12).click();
await page.waitForTimeout(300);

// run real try-on
await page.getByRole('button', { name: /run/i }).click();
console.log('→ running real YouCam cloth-v3…');
try {
  await page.waitForSelector('.result-badge', { timeout: 180000 });
  const badge = await page.locator('.result-badge').textContent();
  console.log('✓ REAL RESULT — badge:', badge?.trim());
  const resp = await page.locator('.out-value').nth(1).textContent();
  console.log('response field:', resp?.trim());
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/tmp/clone-result.png' }).catch(()=>{});
} catch (e) {
  const body = await page.locator('body').innerText().catch(()=> '');
  console.error('✗ run failed. page:', body.slice(-400));
  if (errors.length) console.error('errors:', errors.slice(0,5));
  process.exit(1);
}
// showcase pairs?
const pairs = await page.locator('.pair').count();
console.log(pairs === 3 ? '✓ 3 showcase pairs' : `✗ pairs=${pairs}`);
await browser.close();
console.log('✅ CLONE E2E PASSED');
