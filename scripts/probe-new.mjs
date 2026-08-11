// Probes makeup-vto, aging, fitzpatrick live to capture exact schemas.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = readFileSync(join(ROOT, '.env'), 'utf-8');
const KEY = (env.match(/YOUCAM_API_KEY=(.*)/)?.[1] ?? '').trim();
const BASE = 'https://yce-api-01.makeupar.com';
const AUTH = { Authorization: `Bearer ${KEY}` };

async function jf(url, init = {}) {
  const r = await fetch(url, init);
  const t = await r.text();
  let d; try { d = JSON.parse(t); } catch { d = { raw: t.slice(0, 200) }; }
  return { status: r.status, ok: r.ok, data: d };
}

async function upload(buf, slug) {
  const slot = await jf(`${BASE}/s2s/v2.0/file/${slug}`, {
    method: 'POST', headers: { ...AUTH, 'Content-Type': 'application/json' },
    body: JSON.stringify({ files: [{ content_type: 'image/jpeg', file_name: 'f.jpg', file_size: buf.length }] }),
  });
  const file = slot.data.data.files[0];
  await fetch(file.requests[0].url, { method: 'PUT', headers: file.requests[0].headers, body: buf });
  return file.file_id;
}

async function task(slug, body, label, timeout = 120000) {
  console.log(`\n=== ${label} (${slug}) ===`);
  const t = await jf(`${BASE}/s2s/v2.0/task/${slug}`, {
    method: 'POST', headers: { ...AUTH, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  console.log('create → HTTP', t.status, t.ok ? '' : JSON.stringify(t.data).slice(0, 300));
  if (!t.ok) return;
  const taskId = t.data.data?.task_id ?? t.data.task_id;
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const p = await jf(`${BASE}/s2s/v2.0/task/${slug}/${taskId}`, { headers: AUTH });
    const d = p.data?.data ?? p.data;
    const st = d?.task_status ?? d?.status;
    if (st === 'success' || st === 'error') {
      console.log(`→ ${st} (${Math.round((Date.now() - start) / 1000)}s)`);
      console.log(JSON.stringify(p.data, null, 1).slice(0, 1800));
      return;
    }
    await new Promise(r => setTimeout(r, 2500));
  }
  console.log('→ timeout');
}

const buf = readFileSync(join(ROOT, 'public/demo/face-1.jpg'));

// 1. makeup-vto
const mfid = await upload(buf, 'makeup-vto');
await task('makeup-vto', {
  src_file_id: mfid,
  effects: [
    { category: 'lip_color', pattern: { name: 'full' }, palettes: [{ color: '#E11D48', texture: 'matte', colorIntensity: 50 }] },
    { category: 'blush', pattern: { name: '2colors6' }, palettes: [{ color: '#F472B6', texture: 'matte', colorIntensity: 30 }] },
    { category: 'eye_shadow', pattern: { name: '1color1' }, palettes: [{ color: '#8B5E3C', texture: 'matte', colorIntensity: 35 }] },
  ],
  version: '1.0',
}, 'MAKEUP VTO');

// 2. aging
const afid = await upload(buf, 'aging');
await task('aging', { src_file_id: afid }, 'AGING');

// 3. fitzpatrick
const ffid = await upload(buf, 'fitzpatrick-scale-analyzer');
await task('fitzpatrick-scale-analyzer', { src_file_id: ffid }, 'FITZPATRICK');

console.log('\nDONE');
