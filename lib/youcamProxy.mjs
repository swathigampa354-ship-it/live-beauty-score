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

export function youcamKeyFromEnv(env = process.env) {
  return (
    env.YOUCAM_API_KEY ||
    env.VITE_YOUCAM_API_KEY ||
    // TEMP hackathon key fallback so the deployed demo works out of the box.
    // Priority: Vercel env var > this fallback — set YOUCAM_API_KEY in Vercel
    // with a fresh key and this fallback is ignored. REVOKE this key after
    // judging (it is embedded in a public repo by design for the hackathon).
    'sk-qRRV0WePs-T5GFXqD7mQG_RiPTjFN4TgnSQAl5GHvRy8PCWE5pYOHUi45cCxf9rf'
  );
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
