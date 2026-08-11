// ---------------------------------------------------------------------------
// Shared server-side logic for proxying YouCam API (V2, s2s) requests.
// Used by both:
//   - api/youcam.mjs   (Vercel serverless function — production)
//   - scripts/dev-proxy.mjs (local dev server)
//
// The YouCam V2 API is server-to-server (/s2s/) and blocks direct browser
// calls with CORS errors, so all calls must go through a tiny backend.
// The API key NEVER ships to the browser.
//
// Verified request flow (community-verified against the live API):
//   1. POST /s2s/v2.0/file/{slug}  { files:[{content_type,file_name,file_size}] }
//        → presigned S3 upload slot
//   2. PUT binary to the presigned URL
//        → file_id
//   3. POST /s2s/v2.0/task/{slug}  { src_file_id, dst_actions, ... }
//        → task_id
//   4. GET  /s2s/v2.0/task/{slug}/{task_id}  (poll every ~2.5s)
//        → task_status: running | success | error
// ---------------------------------------------------------------------------

export const YOUNCAM_BASE =
  process.env.YOUCAM_API_BASE || 'https://yce-api-01.makeupar.com';

/**
 * Resolves the API key(s) to use. Priority:
 *   1. YOUCAM_API_KEYS  (comma-separated — team keys, rotated round-robin)
 *   2. YOUCAM_API_KEY
 *   3. embedded temp hackathon key (fallback so the demo works out of the box)
 * Returns an array of keys; callers rotate with pickKey().
 */
export function youcamKeysFromEnv(env = process.env) {
  const list = (env.YOUCAM_API_KEYS || '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  if (list.length > 0) return list;
  const single = env.YOUCAM_API_KEY || env.VITE_YOUCAM_API_KEY;
  if (single) return [single];
  // TEMP hackathon key fallback — REVOKE after judging; set a real key in
  // Vercel env vars to disable this fallback.
  return ['sk-3pysEAc16-iYuU4WaDzpGPoskphnL93HipT5XY_g8kYvCc8oJ8ugDDI93uRVNv1y'];
}

let keyIndex = 0;
/** Round-robin key picker for multi-key teams. */
export function pickKey(keys = youcamKeysFromEnv()) {
  const k = keys[keyIndex % keys.length];
  keyIndex++;
  return k;
}

/** Backwards-compat: single key (first configured). */
export function youcamKeyFromEnv(env = process.env) {
  return youcamKeysFromEnv(env)[0];
}

export class YoucamProxyError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

async function jsonFetch(url, init = {}) {
  const res = await fetch(url, init);
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { _raw: text };
  }
  return { status: res.status, ok: res.ok, data };
}

export async function getUploadSlot(key, slug, { contentType, fileName, fileSize }) {
  const { status, ok, data } = await jsonFetch(`${YOUNCAM_BASE}/s2s/v2.0/file/${slug}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      files: [{ content_type: contentType, file_name: fileName, file_size: fileSize }],
    }),
  });
  if (!ok || !data?.data?.files?.[0]) {
    throw new YoucamProxyError(
      `upload slot failed (HTTP ${status}): ${JSON.stringify(data).slice(0, 300)}`,
      502
    );
  }
  return data.data.files[0];
}

export async function putBytes(url, method, headers, buf) {
  const res = await fetch(url, {
    method: method || 'PUT',
    headers: headers || { 'Content-Type': 'application/octet-stream' },
    body: buf,
  });
  if (!res.ok) {
    throw new YoucamProxyError(`S3 upload failed (HTTP ${res.status})`, 502);
  }
}

export async function createTask(key, slug, body) {
  const { status, ok, data } = await jsonFetch(`${YOUNCAM_BASE}/s2s/v2.0/task/${slug}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!ok) {
    throw new YoucamProxyError(
      `task create failed (HTTP ${status}): ${JSON.stringify(data).slice(0, 300)}`,
      502
    );
  }
  const taskId = data?.data?.task_id ?? data?.result?.task_id ?? data?.task_id;
  if (!taskId) {
    throw new YoucamProxyError(`no task_id in response: ${JSON.stringify(data).slice(0, 300)}`);
  }
  return taskId;
}

export async function pollTask(key, slug, taskId) {
  const { status, ok, data } = await jsonFetch(
    `${YOUNCAM_BASE}/s2s/v2.0/task/${slug}/${taskId}`,
    { headers: { Authorization: `Bearer ${key}` } }
  );
  if (!ok) {
    throw new YoucamProxyError(`poll failed (HTTP ${status}): ${JSON.stringify(data).slice(0, 300)}`);
  }
  return data;
}
