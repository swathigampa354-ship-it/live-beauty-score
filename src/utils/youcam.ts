// ---------------------------------------------------------------------------
// YouCam Cloud client (browser side).
//
// IMPORTANT: the YouCam V2 API is server-to-server (/s2s/) and blocks direct
// browser calls with CORS errors. All calls go through our tiny backend
// proxy (`/api/youcam` — Vercel function in production, `scripts/dev-proxy.mjs`
// locally). The API key lives ONLY on the server.
//
// VERIFIED LIVE (Aug 2026, real hackathon API key):
//   - POST /s2s/v2.0/file/{slug} → presigned S3 PUT → file_id        ✅
//   - POST /s2s/v2.0/task/skin-analysis   (4 concerns, format=json)  ✅
//        data.results.output[] = { type, ui_score, raw_score, mask_urls }
//   - POST /s2s/v2.0/task/skin-tone-analysis (format=json)            ✅
//        data.results.color = { skin_color, eye_color, lip_color, ... }
//
// UNIT COSTS (official pricing page, Aug 2026):
//   - skin-analysis SD, 1–4 concerns: 9 units
//   - skin-tone-analysis:             20 units
// Units are charged ONLY on successful tasks; errors and polling are free.
// The 1,000-unit hackathon grant therefore ≈ ~110 full cloud scores, so the
// app defaults to Manual cadence and shows the cost of every action.
// ---------------------------------------------------------------------------

import {
  glowFromSkinAnalysis,
  parseAgingResult,
  parseFitzpatrickResult,
  parseMakeupResult,
  parseSkinAnalysisResult,
  parseSkinToneResult,
} from './youcamParsers';
import type {
  AgingResult,
  FitzpatrickResult,
  MakeupResult,
  SkinAnalysisResult,
  SkinToneResult,
} from './youcamParsers';
import type { FilterConfig } from '../store';

const PROXY_BASE = '/api/youcam';

/** Real per-endpoint unit costs (configurable via env). */
const envCost = (name: string, fallback: number): number => {
  const raw = import.meta.env[`VITE_YOUCAM_UNITS_${name}`];
  const n = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const UNIT_COST: Record<string, number> = {
  'skin-analysis': envCost('SKIN_ANALYSIS', 9),
  'skin-tone-analysis': envCost('SKIN_TONE_ANALYSIS', 20),
  'skin-analysis-full': envCost('SKIN_ANALYSIS_FULL', 16), // 13–16 concerns
  'makeup-vto': envCost('MAKEUP_VTO', 1),
  aging: envCost('AGING', 2),
  fitzpatrick: envCost('FITZPATRICK', 10),
};

/** Total units granted for the hackathon. */
export const TOTAL_UNITS = 1000;

/** Snapshot sent to the API — 640×480 satisfies the SD short-side ≥ 480px rule. */
export const SNAPSHOT_W = 640;
export const SNAPSHOT_H = 480;

/** Cloud call will be skipped when estimated remaining units fall below this. */
export const MIN_UNITS_BUFFER = 30;

export function unitsRemaining(used: number): number {
  return Math.max(0, TOTAL_UNITS - used);
}

// ---------------------------------------------------------------------------
// Proxy plumbing
// ---------------------------------------------------------------------------

export async function apiHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${PROXY_BASE}?action=health`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const json = (await res.json()) as { configured?: boolean };
    return Boolean(json.configured);
  } catch {
    return false;
  }
}

async function proxyJson(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${PROXY_BASE}${path}`, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(90_000),
  });
  if (!res.ok) {
    let detail = '';
    try {
      detail = JSON.stringify(await res.json());
    } catch {
      /* ignore */
    }
    const msg = detail.includes('CreditInsufficien')
      ? 'API credits exhausted — add more units or a fresh key (YOUCAM_API_KEYS).'
      : `YouCam proxy ${path} failed (HTTP ${res.status}) ${detail}`;
    throw new Error(msg);
  }
  return res.json();
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(blob);
  });
}

async function uploadImage(blob: Blob, slug: string): Promise<string> {
  const dataBase64 = await blobToBase64(blob);
  const json = (await proxyJson(`?action=upload&slug=${encodeURIComponent(slug)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      dataBase64,
      contentType: blob.type || 'image/jpeg',
      fileName: 'frame.jpg',
    }),
  })) as { file_id?: string };
  if (!json.file_id) throw new Error('upload returned no file_id');
  return json.file_id;
}

async function createTask(slug: string, body: Record<string, unknown>): Promise<string> {
  const json = (await proxyJson(`?action=task&slug=${encodeURIComponent(slug)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })) as { task_id?: string };
  if (!json.task_id) throw new Error('task create returned no task_id');
  return json.task_id;
}

async function pollTask(slug: string, taskId: string, timeoutMs = 180_000): Promise<unknown> {
  const start = Date.now();
  let last: unknown = null;
  while (Date.now() - start < timeoutMs) {
    last = await proxyJson(
      `?action=poll&slug=${encodeURIComponent(slug)}&task_id=${encodeURIComponent(taskId)}`
    );
    const root = (last as { data?: unknown }) ?? {};
    const d = (root.data ?? root) as { task_status?: string; status?: string; error?: unknown };
    const status = d.task_status ?? d.status;
    if (status === 'success') return last;
    if (status === 'error' || status === 'failed') {
      const err = (d as { error?: unknown }).error;
      throw new Error(
        `YouCam task ${slug} failed${err ? `: ${JSON.stringify(err)}` : ''}`
      );
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw new Error(`YouCam task ${slug} polling timed out`);
}

// ---------------------------------------------------------------------------
// Public API — each returns parsed results; callers add the unit cost.
// ---------------------------------------------------------------------------

/** skin-analysis (SD, ≤4 concerns) → per-concern ui_scores. Cost: 9 units. */
export async function youcamSkinAnalysis(
  imageBlob: Blob,
  actions: string[] = ['radiance', 'firmness', 'texture', 'pore']
): Promise<SkinAnalysisResult> {
  const fileId = await uploadImage(imageBlob, 'skin-analysis');
  const taskId = await createTask('skin-analysis', {
    src_file_id: fileId,
    dst_actions: actions,
    format: 'json',
  });
  const result = await pollTask('skin-analysis', taskId);
  return parseSkinAnalysisResult(result);
}

/** Convenience: glow score (mean ui_score) from skin-analysis. */
export async function youcamGlowScore(imageBlob: Blob): Promise<number | null> {
  const r = await youcamSkinAnalysis(imageBlob);
  return glowFromSkinAnalysis(r);
}

/** skin-tone-analysis → skin/eye/lip/brow/hair colors. Cost: 20 units. */
export async function youcamSkinToneAnalysis(imageBlob: Blob): Promise<SkinToneResult> {
  const fileId = await uploadImage(imageBlob, 'skin-tone-analysis');
  const taskId = await createTask('skin-tone-analysis', {
    src_file_id: fileId,
    format: 'json',
  });
  const result = await pollTask('skin-tone-analysis', taskId);
  return parseSkinToneResult(result);
}

/** Captures a JPEG snapshot from a video/canvas source. */
export async function captureJpeg(
  source: CanvasImageSource,
  width = SNAPSHOT_W,
  height = SNAPSHOT_H
): Promise<Blob> {
  const off = new OffscreenCanvas(width, height);
  const ctx = off.getContext('2d')!;
  ctx.drawImage(source, 0, 0, width, height);
  return off.convertToBlob({ type: 'image/jpeg', quality: 0.82 });
}

/**
 * Captures a JPEG snapshot CROPPED TO THE FACE — the YouCam analyzers need
 * the face to occupy a large fraction of the frame (skin-tone requires
 * >60% width; skin-analysis rejects faces it deems too small). We use the
 * Mediapipe landmarks to crop a padded square around the face and draw it
 * cover-fit into the 640×480 output. Verified live: this format passes
 * both analyzers.
 */
export async function captureFaceJpeg(
  source: CanvasImageSource,
  pts: ReadonlyArray<{ x: number; y: number }>,
  srcW: number,
  srcH: number,
  width = SNAPSHOT_W,
  height = SNAPSHOT_H
): Promise<Blob> {
  if (!pts || pts.length < 468) return captureJpeg(source, width, height);

  // bounding box over the whole mesh + 18% margin
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const cx = ((minX + maxX) / 2) * srcW;
  const cy = ((minY + maxY) / 2) * srcH;
  let size = Math.max((maxX - minX) * srcW, (maxY - minY) * srcH) * 1.45;
  size = Math.min(size, Math.min(srcW, srcH));
  const half = size / 2;
  const sx = Math.max(0, Math.min(cx - half, srcW - size));
  const sy = Math.max(0, Math.min(cy - half, srcH - size));

  const off = new OffscreenCanvas(width, height);
  const ctx = off.getContext('2d')!;
  ctx.drawImage(source, sx, sy, size, size, 0, 0, width, height);
  return off.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
}

/** Full 14-concern skin analysis (SD). Cost: 16 units. */
export const FULL_SKIN_ACTIONS = [
  'wrinkle', 'droopy_upper_eyelid', 'droopy_lower_eyelid', 'firmness',
  'acne', 'moisture', 'eye_bag', 'dark_circle_v2', 'age_spot', 'radiance',
  'redness', 'oiliness', 'pore', 'texture',
];

/** youcamSkinAnalysis with the full 14 concerns. */
export async function youcamFullSkinReport(imageBlob: Blob): Promise<SkinAnalysisResult> {
  return youcamSkinAnalysis(imageBlob, FULL_SKIN_ACTIONS);
}

/** Builds makeup-vto effects from the user's filter config. */
export function buildMakeupEffects(filter: FilterConfig) {
  const effects: Record<string, unknown>[] = [
    // skin smoothing always on (API default; keeps blend natural)
    { category: 'skin_smooth', skinSmoothStrength: 40, skinSmoothColorIntensity: 30 },
  ];
  if (filter.lipColor) {
    effects.push({
      category: 'lip_color',
      shape: { name: 'original' },
      style: { type: 'full' },
      palettes: [{ color: filter.lipColor, texture: 'matte', colorIntensity: Math.round(filter.lipOpacity * 100) }],
    });
  }
  if (filter.eyeshadow) {
    effects.push({
      category: 'eye_shadow',
      pattern: { name: '1color1' },
      palettes: [{ color: '#8B5E3C', texture: 'matte', colorIntensity: 35 }],
    });
  }
  if (filter.blush) {
    effects.push({
      category: 'blush',
      pattern: { name: '2colors6' },
      palettes: [
        { color: '#F472B6', texture: 'matte', colorIntensity: 30 },
        { color: '#F2A53E', texture: 'matte', colorIntensity: 25 },
      ],
    });
  }
  return effects;
}

/** AI Makeup Virtual Try-On → processed image URL. Cost: 1 unit. */
export async function youcamMakeupVto(
  imageBlob: Blob,
  effects: Record<string, unknown>[]
): Promise<MakeupResult> {
  const fileId = await uploadImage(imageBlob, 'makeup-vto');
  const taskId = await createTask('makeup-vto', {
    src_file_id: fileId,
    effects,
    version: '1.0',
  });
  const result = await pollTask('makeup-vto', taskId);
  return parseMakeupResult(result);
}

/** AI Aging Simulation → series of aged photos. Cost: 2 units. */
export async function youcamAging(imageBlob: Blob): Promise<AgingResult> {
  const fileId = await uploadImage(imageBlob, 'aging');
  const taskId = await createTask('aging', { src_file_id: fileId });
  const result = await pollTask('aging', taskId);
  return parseAgingResult(result);
}

/** AI Fitzpatrick Skin Type → "I".."VI". Cost: 10 units. */
export async function youcamFitzpatrick(imageBlob: Blob): Promise<FitzpatrickResult> {
  const fileId = await uploadImage(imageBlob, 'fitzpatrick-scale-analyzer');
  const taskId = await createTask('fitzpatrick-scale-analyzer', {
    src_file_id: fileId,
    version: '1.0',
  });
  const result = await pollTask('fitzpatrick-scale-analyzer', taskId);
  return parseFitzpatrickResult(result);
}

/** AbortError helper for callers that want to swallow timeouts silently. */
export function isAbortError(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}
