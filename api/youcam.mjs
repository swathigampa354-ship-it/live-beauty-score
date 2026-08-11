// ---------------------------------------------------------------------------
// Vercel serverless function — the ONLY place the YouCam API key lives.
//
//   GET  /api/youcam?action=health                    → { configured }
//   POST /api/youcam?action=upload&slug={slug}        → { file_id }
//        body: { dataBase64, contentType, fileName }
//   POST /api/youcam?action=task&slug={slug}          → { task_id }
//        body: task request JSON (src_file_id, dst_actions, ...)
//   GET  /api/youcam?action=poll&slug={slug}&task_id= → task result JSON
//
// Deploy: set YOUCAM_API_KEY in Vercel Project Settings → Environment
// Variables. Local dev: `npm run proxy` (scripts/dev-proxy.mjs).
// ---------------------------------------------------------------------------
import { createTask, getUploadSlot, pollTask, putBytes, pickKey, youcamKeysFromEnv } from '../lib/youcamProxy.mjs';

/**
 * Vercel's Node runtime auto-parses application/json bodies into objects,
 * while a raw Node server (dev proxy) gives a string. Handle both.
 */
function parseBody(req) {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body || '{}');
    } catch {
      return {};
    }
  }
  return req.body;
}

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const action = url.searchParams.get('action');
  const slug = url.searchParams.get('slug') || '';
  const keys = youcamKeysFromEnv(process.env);
  const key = pickKey(keys);

  if (action === 'health') {
    res.status(200).json({ configured: Boolean(key) });
    return;
  }
  if (!key) {
    res.status(401).json({ error: 'YOUCAM_API_KEY is not configured on the server' });
    return;
  }

  try {
    if (action === 'upload') {
      const body = parseBody(req);
      const buf = Buffer.from(body.dataBase64 || '', 'base64');
      if (buf.length === 0) throw new Error('empty payload');
      const slot = await getUploadSlot(key, slug, {
        contentType: body.contentType || 'image/jpeg',
        fileName: body.fileName || 'frame.jpg',
        fileSize: buf.length,
      });
      const up = slot.requests[0];
      await putBytes(up.url, up.method, up.headers, buf);
      res.status(200).json({ file_id: slot.file_id });
    } else if (action === 'task') {
      const body = parseBody(req);
      const taskId = await createTask(key, slug, body);
      res.status(200).json({ task_id: taskId });
    } else if (action === 'poll') {
      const taskId = url.searchParams.get('task_id') || '';
      const data = await pollTask(key, slug, taskId);
      res.status(200).json(data);
    } else {
      res.status(400).json({ error: 'unknown action' });
    }
  } catch (err) {
    const status = err.status || 502;
    res.status(status).json({ error: err.message || String(err) });
  }
}
