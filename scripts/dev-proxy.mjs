// ---------------------------------------------------------------------------
// Local dev proxy — same behavior as the Vercel function (api/youcam.mjs),
// run as a plain Node HTTP server for `npm run dev` without Vercel.
//
//   npm run proxy     (starts on http://localhost:8787)
//   npm run dev       (vite proxies /api → localhost:8787)
//
// Reads YOUCAM_API_KEY from .env (or the environment).
// ---------------------------------------------------------------------------
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { createTask, getUploadSlot, pollTask, putBytes, pickKey, youcamKeysFromEnv } from '../lib/youcamProxy.mjs';

// tiny .env loader (no deps)
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf-8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 0) continue;
    const k = t.slice(0, i).trim();
    if (!process.env[k]) process.env[k] = t.slice(i + 1).trim();
  }
}

const PORT = Number(process.env.PROXY_PORT || 8787);
const keys = youcamKeysFromEnv(process.env);
const key = pickKey(keys);

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }

  const send = (status, json) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(json));
  };

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const action = url.searchParams.get('action');
  const slug = url.searchParams.get('slug') || '';

  if (action === 'health') {
    send(200, { configured: Boolean(key) });
    return;
  }
  if (!key) {
    send(401, { error: 'YOUCAM_API_KEY is not configured on the server' });
    return;
  }

  // read JSON body
  const chunks = [];
  for await (const c of req) chunks.push(c);
  let body = {};
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}');
  } catch {
    send(400, { error: 'invalid JSON body' });
    return;
  }

  try {
    if (action === 'upload') {
      const buf = Buffer.from(body.dataBase64 || '', 'base64');
      if (buf.length === 0) throw new Error('empty payload');
      const slot = await getUploadSlot(key, slug, {
        contentType: body.contentType || 'image/jpeg',
        fileName: body.fileName || 'frame.jpg',
        fileSize: buf.length,
      });
      const up = slot.requests[0];
      await putBytes(up.url, up.method, up.headers, buf);
      send(200, { file_id: slot.file_id });
    } else if (action === 'task') {
      const taskId = await createTask(key, slug, body);
      send(200, { task_id: taskId });
    } else if (action === 'poll') {
      const taskId = url.searchParams.get('task_id') || '';
      const data = await pollTask(key, slug, taskId);
      send(200, data);
    } else {
      send(400, { error: 'unknown action' });
    }
  } catch (err) {
    send(err.status || 502, { error: err.message || String(err) });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[youcam-proxy] listening on http://localhost:${PORT}`);
  console.log(`[youcam-proxy] API key: ${key ? 'configured' : 'NOT configured (health will say false)'}`);
});
