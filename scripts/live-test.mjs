// ---------------------------------------------------------------------------
// LIVE verification against the real YouCam API with a real API key.
//   - probes unit-info endpoints
//   - uploads demo faces via the official File API
//   - runs skin-tone-analysis + skin-analysis (4 concerns), polls to done
//   - prints the FULL real response JSON so we can fix parsers if needed
//   - measures ACTUAL unit consumption (before/after)
// Usage: node scripts/live-test.mjs [facePath] [facePath2]
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// load .env
const env = readFileSync(join(ROOT, '.env'), 'utf-8');
const KEY = (env.match(/YOUCAM_API_KEY=(.*)/)?.[1] ?? '').trim();
const BASE = 'https://yce-api-01.makeupar.com';
if (!KEY) {
  console.error('NO KEY in .env');
  process.exit(1);
}
const AUTH = { Authorization: `Bearer ${KEY}` };

const step = (s) => console.log(`\n=== ${s} ===`);
const log = (s) => console.log('  ' + s);

async function jfetch(url, init = {}) {
  const r = await fetch(url, init);
  const text = await r.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { _raw: text.slice(0, 500) }; }
  return { status: r.status, ok: r.ok, data };
}

// ---- probe unit endpoints ----
async function probeUnits() {
  step('Probing unit-info endpoints');
  const paths = [
    '/s2s/v2.0/unit/info',
    '/s2s/v2.0/unit',
    '/s2s/v2.0/unit/history',
    '/s2s/v2.0/unit/feature-cost',
    '/s2s/v2.0/units/info',
  ];
  let found = null;
  for (const p of paths) {
    try {
      const { status, ok, data } = await jfetch(`${BASE}${p}`, { headers: AUTH });
      log(`GET ${p} → HTTP ${status}`);
      if (ok) {
        found = { path: p, data };
        log('   FOUND: ' + JSON.stringify(data).slice(0, 400));
      }
    } catch (e) {
      log(`GET ${p} → error ${e.message}`);
    }
  }
  return found;
}

// ---- upload ----
async function upload(filePath, slug) {
  step(`Upload ${filePath}${slug ? ` (slot: ${slug})` : ''}`);
  const buf = readFileSync(filePath);
  const contentType = filePath.endsWith('.png') ? 'image/png' : 'image/jpeg';
  const fileName = filePath.split('/').pop();

  // try official path first, then slug path
  let resp = null;
  for (const path of [`/s2s/v2.0/file${slug ? `/${slug}` : ''}`, `/s2s/v2.0/file/${slug}`]) {
    const r = await jfetch(`${BASE}${path}`, {
      method: 'POST',
      headers: { ...AUTH, 'Content-Type': 'application/json' },
      body: JSON.stringify({ files: [{ content_type: contentType, file_name: fileName, file_size: buf.length }] }),
    });
    log(`POST ${path} → HTTP ${r.status}`);
    if (r.ok) { resp = r; break; }
    log('   ' + JSON.stringify(r.data).slice(0, 200));
  }
  if (!resp) throw new Error('upload slot failed on all paths');

  const file = resp.data.data.files[0];
  const up = file.requests[0];
  log(`file_id: ${file.file_id.slice(0, 30)}…`);
  const put = await fetch(up.url, { method: up.method || 'PUT', headers: up.headers, body: buf });
  log(`PUT bytes → HTTP ${put.status}`);
  if (!put.ok) throw new Error('S3 upload failed');
  return file.file_id;
}

// ---- task + poll ----
async function runTask(slug, body, timeoutMs = 180000) {
  step(`Task ${slug}`);
  const { status, ok, data } = await jfetch(`${BASE}/s2s/v2.0/task/${slug}`, {
    method: 'POST',
    headers: { ...AUTH, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  log(`POST task → HTTP ${status}`);
  if (!ok) { console.log(JSON.stringify(data, null, 2)); throw new Error('task create failed'); }
  const taskId = data.data?.task_id ?? data.result?.task_id ?? data.task_id;
  log(`task_id: ${taskId.slice(0, 30)}…`);

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const r = await jfetch(`${BASE}/s2s/v2.0/task/${slug}/${taskId}`, { headers: AUTH });
    const d = r.data?.data ?? r.data ?? r.data;
    const st = d?.task_status ?? d?.status;
    if (st === 'success') {
      log(`poll → success (${Math.round((Date.now() - start) / 1000)}s)`);
      return r.data;
    }
    if (st === 'error' || st === 'failed') {
      log('poll → ERROR');
      return r.data;
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error('poll timeout');
}

// ---- main ----
const faces = process.argv.slice(2);
const targets = faces.length > 0 ? faces : [join(ROOT, 'public/demo/face-1.jpg')];

const unitProbe = await probeUnits();
let before = unitProbe?.data ?? null;

for (const face of targets) {
  log(`\n############ FACE: ${face} ############`);

  // skin-tone-analysis
  try {
    const fid = await upload(face, 'skin-tone-analysis');
    const res = await runTask('skin-tone-analysis', { src_file_id: fid, format: 'json' });
    console.log('\n--- REAL skin-tone-analysis response ---');
    console.log(JSON.stringify(res, null, 2).slice(0, 2500));
  } catch (e) { console.error('skin-tone failed:', e.message); }

  // skin-analysis (4 concerns)
  try {
    const fid = await upload(face, 'skin-analysis');
    const res = await runTask('skin-analysis', {
      src_file_id: fid,
      dst_actions: ['radiance', 'firmness', 'texture', 'pore'],
      format: 'json',
    });
    console.log('\n--- REAL skin-analysis response ---');
    console.log(JSON.stringify(res, null, 2).slice(0, 4000));
  } catch (e) { console.error('skin-analysis failed:', e.message); }
}

// units after
if (unitProbe) {
  step('Units after');
  const { data } = await jfetch(`${BASE}${unitProbe.path}`, { headers: AUTH });
  console.log(JSON.stringify(data, null, 2).slice(0, 1500));
}
console.log('\nDONE');
