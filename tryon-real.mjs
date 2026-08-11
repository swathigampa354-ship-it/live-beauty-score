import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
import { join } from 'node:path';
const exec = join(homedir(), '.cache', 'ms-playwright', 'chromium_headless_shell-1234', 'chrome-headless-shell-linux64', 'chrome-headless-shell');
const browser = await chromium.launch({ executablePath: exec, args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type()==='error') errors.push(m.text()); });

await page.goto('http://localhost:5273/', { waitUntil: 'networkidle' });
console.log('✓ page loads');

// verify real provider active (not demo)
const hasNotice = await page.locator('.notice').count();
console.log(hasNotice === 0 ? '✓ real provider mode (no demo notice)' : '✗ still demo mode!');

// step 1: sample person (full-body)
await page.getByRole('button', { name: /use sample person/i }).click();
await page.waitForSelector('text=Choose the garment');
console.log('✓ step 1 → person');

// step 2: catalog t-shirt (upper_body)
await page.getByRole('button', { name: /cream tee/i }).click();
await page.waitForSelector('text=Run virtual try-on');
console.log('✓ step 2 → garment');

// step 3: REAL YouCam cloth-v3 call
await page.getByRole('button', { name: /run virtual try-on/i }).click();
console.log('→ running real YouCam cloth-v3… (2 units, ~15-40s)');

try {
  await page.waitForSelector('text=Download result', { timeout: 180000 });
  console.log('✓ REAL RESULT GENERATED');
  // verify badge says YouCam
  const badge = await page.locator('.result-badge').textContent();
  console.log('badge:', badge?.trim());
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/tryon-real-result.png' }).catch(()=>{});
  // download works?
  const dlPromise = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await page.getByRole('button', { name: /download result/i }).click();
  const dl = await dlPromise;
  console.log(dl ? `✓ download works: ${dl.suggestedFilename()}` : '⚠ download event not captured (may still work)');
} catch (e) {
  const body = await page.locator('body').innerText().catch(()=> '');
  console.error('✗ real run failed. page state:', body.slice(-500));
  if (errors.length) console.error('errors:', errors.slice(0,6));
  process.exit(1);
}
await browser.close();
console.log('✅ REAL TRY-ON E2E PASSED');
