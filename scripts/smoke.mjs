// ---------------------------------------------------------------------------
// E2E smoke test — launches the dev server URL in headless Chromium and
// verifies the full pipeline: landing → demo reel → face detected → score
// updated → canvas actually painted.
//
//   npm run dev          (in one terminal)
//   npm run smoke        (in another)
//
// Set SMOKE_URL to point at a deployed instance, e.g.:
//   SMOKE_URL=https://live-beauty-score.vercel.app npm run smoke
// ---------------------------------------------------------------------------
import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const url = process.env.SMOKE_URL ?? 'http://localhost:5173';
// Mock the webcam with a canvas stream so the live-camera path can be
// exercised in headless CI.
const FAKE_CAMERA = process.env.FAKE_CAMERA !== '0';
// CLOUD_E2E=1 additionally enables YouCam Cloud in the UI and presses
// "Glow score" — makes REAL paid API calls (~29 units: 9 glow + 20 tones).
// Leave off for routine runs.
const CLOUD_E2E = process.env.CLOUD_E2E === '1';
const headlessShell = join(homedir(), '.cache', 'ms-playwright');
const executablePath = existsSync(join(headlessShell, 'chromium_headless_shell-1234'))
  ? join(headlessShell, 'chromium_headless_shell-1234', 'chrome-headless-shell-linux64', 'chrome-headless-shell')
  : undefined;

const browser = await chromium.launch({
  executablePath,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });

if (FAKE_CAMERA) {
  await page.addInitScript(() => {
    // Draw a sample face onto a canvas and stream it as a fake webcam.
    // Each getUserMedia call gets a FRESH stream (like a real camera), and
    // the canvas is repainted continuously so frames keep flowing.
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 480;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.src = '/demo/face-1.jpg';
    window.__fakeCameraReady = new Promise((resolve) => {
      img.onload = () => {
        ctx.drawImage(img, 0, 0, 640, 480);
        resolve(true);
      };
    });
    (function repaint() {
      if (img.complete && img.naturalWidth > 0) ctx.drawImage(img, 0, 0, 640, 480);
      requestAnimationFrame(repaint);
    })();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          await window.__fakeCameraReady;
          return canvas.captureStream(12);
        },
      },
    });
  });
  console.log('ℹ fake webcam armed (fresh canvas stream per request)');
}
const errors = [];
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('console', (m) => {
  const text = m.text();
  if (m.type() === 'log' && text.includes('[cloud-gate]')) console.log(text);
  if (m.type() === 'warning' && (text.includes('YouCam') || text.includes('cloud'))) console.log('WARN:', text.slice(0, 300));
  // benign library INFO logged via console.error (TF Lite delegate notice)
  if (m.type() === 'error' && !text.includes('XNNPACK')) errors.push(`console: ${text}`);
});

console.log(`→ opening ${url}`);
await page.goto(url, { waitUntil: 'networkidle' });

const startBtn = page.getByRole('button', { name: /watch demo reel/i });
await startBtn.waitFor({ state: 'visible', timeout: 15_000 });
console.log('✓ landing screen rendered');
await page.screenshot({ path: 'docs/screenshots/smoke-landing.png' });

await startBtn.click();
console.log('→ entering demo reel…');

// wait until the canvas is actually painted (not blank black)
await page.waitForFunction(
  () => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return false;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let colored = 0;
    for (let i = 0; i < d.length; i += 97) {
      if (d[i] > 30 || d[i + 1] > 30 || d[i + 2] > 30) colored++;
    }
    return colored > 200;
  },
  { timeout: 60_000 }
);
console.log('✓ canvas is painting frames');

// wait for the beauty score to update (store-driven DOM)
await page.waitForFunction(
  () => {
    const meter = document.querySelector('[role="meter"]');
    return meter && Number(meter.getAttribute('aria-valuenow')) >= 60; // spring settles
  },
  { timeout: 60_000 }
);
const score = await page.evaluate(
  () => document.querySelector('[role="meter"]')?.getAttribute('aria-valuenow') ?? '0'
);
const scoreNum = Number(score);
if (scoreNum < 60 || scoreNum > 99) {
  console.error(`✗ unexpected score ${scoreNum} (expected 60–99)`);
  process.exit(1);
}
console.log(`✓ beauty score updated: ${score}/100`);
await page.waitForTimeout(2500);
await page.screenshot({ path: 'docs/screenshots/smoke-demo.png' });

// chip checks
const chipTexts = await page.locator('.MuiChip-root').allTextContents();
console.log('✓ chips:', chipTexts.slice(0, 6).join(' | '));

// ---- live-camera phase (fake webcam) ----
if (FAKE_CAMERA) {
  // sanity: mock in place?
  const mocked = await page.evaluate(() => typeof navigator.mediaDevices?.getUserMedia === 'function');
  if (!mocked) throw new Error('getUserMedia mock failed to install');

  await page.getByRole('button', { name: /back/i }).click();
  await page.getByRole('button', { name: /start live camera/i }).click();
  console.log('→ live camera phase…');

  try {
    await page.waitForFunction(
      () => {
        const meter = document.querySelector('[role="meter"]');
        return meter && Number(meter.getAttribute('aria-valuenow')) >= 60; // spring settles
      },
      { timeout: 90_000 }
    );
  } catch (e) {
    const diag = await page.evaluate(() => {
      const video = document.querySelector('video');
      const meter = document.querySelector('[role="meter"]');
      const chips = [...document.querySelectorAll('.MuiChip-root')].map((c) => c.textContent);
      return {
        videoReady: video?.readyState ?? -1,
        videoW: video?.videoWidth ?? 0,
        videoH: video?.videoHeight ?? 0,
        tracks: video?.srcObject instanceof MediaStream ? video.srcObject.getTracks().map((t) => `${t.kind}:${t.readyState}`) : 'none',
        score: meter?.getAttribute('aria-valuenow'),
        statusChips: chips,
        bodyText: document.body.innerText.slice(0, 400),
      };
    });
    console.error('✗ live phase diagnostic:', JSON.stringify(diag, null, 2));
    throw e;
  }
  const liveScore = await page.evaluate(
    () => document.querySelector('[role="meter"]')?.getAttribute('aria-valuenow') ?? '0'
  );
  console.log(`✓ live camera score updated: ${liveScore}/100`);
  const modeChip = await page.locator('.MuiChip-root', { hasText: 'fps' }).first().textContent();
  console.log(`✓ live-mode chip: ${modeChip?.trim()}`);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'docs/screenshots/smoke-live.png' });

  if (CLOUD_E2E) {
    console.log('→ CLOUD E2E: enabling YouCam Cloud…');
    const sw = page.locator('input[aria-label="Enable YouCam cloud scoring"]');
    await sw.click({ force: true });
    await page.waitForTimeout(800); // let React re-render

    // wait for the switch to flip + units chip to appear
    await page.waitForFunction(
      () => {
        const chips = [...document.querySelectorAll('.MuiChip-root')].map((c) => c.textContent ?? '');
        return chips.some((t) => /units left/i.test(t));
      },
      { timeout: 20_000 }
    );
    console.log('✓ cloud switch on, units chip visible');

    // press "Glow score" → real skin-analysis call through the proxy
    await page.getByRole('button', { name: /glow score/i }).click();
    console.log('→ waiting for real YouCam results (may take ~10-30s)…');

    try {
      await page.waitForFunction(
        () => {
          const chips = [...document.querySelectorAll('.MuiChip-root')].map((c) => c.textContent ?? '');
          return chips.some((t) => /^Glow \d+/i.test(t.trim()));
        },
        { timeout: 120_000 }
      );
    } catch (e) {
      const diag = await page.evaluate(() => ({
        chips: [...document.querySelectorAll('.MuiChip-root')].map((c) => c.textContent),
        meters: [...document.querySelectorAll('[role="meter"]')].map((m) => m.getAttribute('aria-valuenow')),
        buttons: [...document.querySelectorAll('button')].map((b) => b.textContent?.trim()).filter(Boolean).slice(0, 12),
        body: document.body.innerText.slice(0, 300),
      }));
      console.error('✗ glow wait failed. diagnostics:', JSON.stringify(diag, null, 2));
      if (errors.length) console.error('page errors:', errors.slice(-6));
      throw e;
    }
    const cloudChips = await page.locator('.MuiChip-root').allTextContents();
    const glow = cloudChips.find((t) => /^Glow \d+/i.test(t.trim()))?.trim();
    const units = cloudChips.find((t) => /units left/i.test(t))?.trim();
    const skinAge = cloudChips.find((t) => /^Skin age \d+/i.test(t.trim()))?.trim();
    console.log(`✓ REAL YouCam result — ${glow}, ${units ?? 'units?'}${skinAge ? `, ${skinAge}` : ''}`);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: 'docs/screenshots/smoke-cloud.png' });

    const glowVal = Number(glow?.replace(/\D/g, ''));
    if (!glowVal || glowVal < 1 || glowVal > 100) {
      console.error('✗ glow score out of range or missing');
      process.exit(1);
    }

    // ---- AI Studio: real AI Makeup transformation ----
    console.log('→ AI STUDIO: AI Makeup…');
    await page.getByRole('button', { name: /ai makeup/i }).click();

    // wait for the result dialog to appear with the processed image
    try {
      await page.waitForFunction(
        () => {
          const imgs = [...document.querySelectorAll('.MuiDialog-root img')];
          return imgs.some((i) => (i.src || '').includes('amazonaws.com'));
        },
        { timeout: 120_000 }
      );
      const imgSrc = await page.evaluate(() => {
        const imgs = [...document.querySelectorAll('.MuiDialog-root img')];
        return imgs.find((i) => (i.src || '').includes('amazonaws.com'))?.src ?? '';
      });
      console.log(`✓ AI Makeup dialog opened with processed image (${imgSrc.slice(0, 60)}…)`);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: 'docs/screenshots/smoke-aimakeup.png' });
    } catch (e) {
      const diag = await page.evaluate(() => ({
        dialogs: document.querySelectorAll('.MuiDialog-root').length,
        imgs: [...document.querySelectorAll('.MuiDialog-root img')].map((i) => i.src.slice(0, 80)),
        body: document.body.innerText.slice(-400),
      }));
      console.error('✗ AI Makeup dialog wait failed. diagnostics:', JSON.stringify(diag, null, 2));
      if (errors.length) console.error('page errors:', errors.slice(-6));
      throw e;
    }
    // close dialog
    await page.getByRole('button', { name: /close results/i }).click().catch(() => {});
    await page.waitForTimeout(500);
  }
}

await browser.close();

if (errors.length > 0) {
  console.error('\n⚠ page errors detected:');
  for (const e of errors.slice(0, 10)) console.error('  ' + e);
  process.exit(1);
}
console.log('\n✅ SMOKE TEST PASSED');
