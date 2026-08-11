// ---------------------------------------------------------------------------
// Schema-aware parsers for YouCam V2 task results — verified against REAL
// live API responses (Aug 2026) using an actual hackathon API key:
//
//   skin-analysis (POST task/skin-analysis, format=json):
//     { status:200, data:{ error:null, task_status:"success",
//       results:{ output:[ {type:"pore", ui_score:62, raw_score:38,
//                            mask_urls:[...] }, ... ] } } }
//
//   skin-tone-analysis:
//     { status:200, data:{ error:null, task_status:"success",
//       results:{ color:{ eye_color:"#241711", eye_color_name:"Brown",
//                          lip_color:"#cc7f71", eyebrow_color:"#805d47",
//                          skin_color:"#997152", hair_color:"#B56637",
//                          hair_color_name:"Auburn" } } } }
//
// A tolerant generic walker covers any drift, but the schema-aware paths
// run first.
// ---------------------------------------------------------------------------

export interface SkinToneResult {
  skinToneHex: string | null;
  /** label (key path) → hex */
  colors: Record<string, string>;
  /** optional human names, e.g. eye_color_name */
  names: Record<string, string>;
}

export interface SkinAnalysisItem {
  type: string;
  uiScore: number;
  rawScore: number | null;
  maskUrls: string[];
}

export interface SkinAnalysisResult {
  /** overall skin condition 1–100 (from the "all" entry) */
  all: number | null;
  /** AI-derived skin age (from the "skin_age" entry) */
  skinAge: number | null;
  /** concern type → ui_score (1–100) */
  scores: Record<string, number>;
  items: SkinAnalysisItem[];
}

const HEX_RE = /^#?([0-9a-f]{6})$/i;

/** Digs a dotted path out of an unknown JSON tree (case-insensitive-ish). */
function dig(v: unknown, path: string[]): unknown {
  let cur: unknown = v;
  for (const key of path) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(key);
      cur = Number.isInteger(idx) ? cur[idx] : undefined;
      continue;
    }
    const obj = cur as Record<string, unknown>;
    if (key in obj) {
      cur = obj[key];
    } else {
      // case-insensitive key match
      const k = Object.keys(obj).find((k) => k.toLowerCase() === key.toLowerCase());
      cur = k ? obj[k] : undefined;
    }
  }
  return cur;
}

function normHex(s: unknown): string | null {
  if (typeof s !== 'string') return null;
  const t = s.trim().toUpperCase();
  return HEX_RE.test(t) ? t : null;
}

// ---------------------------------------------------------------------------
// Skin tone
// ---------------------------------------------------------------------------

export function parseSkinToneResult(json: unknown): SkinToneResult {
  const out: SkinToneResult = { skinToneHex: null, colors: {}, names: {} };

  const colorNode = dig(json, ['data', 'results', 'color']) as
    | Record<string, unknown>
    | undefined;

  if (colorNode && typeof colorNode === 'object') {
    for (const [key, val] of Object.entries(colorNode)) {
      if (typeof val !== 'string') continue;
      if (HEX_RE.test(val.trim())) {
        out.colors[key] = normHex(val)!;
        if (/skin/i.test(key) && !out.skinToneHex) out.skinToneHex = normHex(val);
      } else if (/_name$/i.test(key)) {
        out.names[key] = val;
      }
    }
  }

  // fallback: generic walker
  if (out.skinToneHex === null) {
    const hits: Array<{ path: string; value: string }> = [];
    (function walk(v: unknown, path: string[]) {
      if (v === null || v === undefined) return;
      if (typeof v === 'string') {
        const h = normHex(v);
        if (h) hits.push({ path: path.join('.'), value: h });
        return;
      }
      if (typeof v !== 'object') return;
      if (Array.isArray(v)) {
        v.forEach((item, i) => walk(item, [...path, String(i)]));
        return;
      }
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        walk(val, [...path, k]);
      }
    })(json, []);
    const skinHit = hits.find((h) => /skin/i.test(h.path)) ?? hits[0] ?? null;
    if (skinHit) {
      out.skinToneHex = skinHit.value;
      if (!(skinHit.path.split('.').pop()! in out.colors)) {
        out.colors[skinHit.path.split('.').pop()!] = skinHit.value;
      }
    }
  }

  return out;
}

// ---------------------------------------------------------------------------
// Skin analysis
// ---------------------------------------------------------------------------

export function parseSkinAnalysisResult(json: unknown): SkinAnalysisResult {
  const out: SkinAnalysisResult = { all: null, skinAge: null, scores: {}, items: [] };

  const output = dig(json, ['data', 'results', 'output']);
  if (Array.isArray(output)) {
    for (const item of output) {
      if (item === null || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const type = typeof obj.type === 'string' ? obj.type : '';
      if (!type) continue;

      // special entries
      if (type === 'all' && typeof obj.score === 'number') {
        out.all = obj.score;
        continue;
      }
      if (type === 'skin_age' && typeof obj.score === 'number') {
        out.skinAge = obj.score;
        continue;
      }
      if (type === 'resize_image') continue;

      const ui =
        typeof obj.ui_score === 'number'
          ? obj.ui_score
          : typeof obj.uiScore === 'number'
            ? obj.uiScore
            : null;
      const raw =
        typeof obj.raw_score === 'number'
          ? obj.raw_score
          : typeof obj.rawScore === 'number'
            ? obj.rawScore
            : null;
      const maskUrls = Array.isArray(obj.mask_urls)
        ? obj.mask_urls.filter((u): u is string => typeof u === 'string')
        : [];
      out.items.push({ type, uiScore: ui ?? 0, rawScore: raw, maskUrls });
      if (ui !== null) out.scores[type] = ui;
    }
  }

  const allScore = dig(json, ['data', 'results', 'all']);
  if (out.all === null && typeof allScore === 'number') out.all = allScore;

  // generic fallback for "all" / score objects anywhere in the tree
  if (out.all === null && Object.keys(out.scores).length === 0) {
    const scoreHits: Array<{ label: string; score: number }> = [];
    (function walk(v: unknown, path: string[]) {
      if (v === null || v === undefined || typeof v !== 'object') return;
      if (Array.isArray(v)) {
        v.forEach((item, i) => walk(item, [...path, String(i)]));
        return;
      }
      const obj = v as Record<string, unknown>;
      if (typeof obj.all === 'number' && obj.all >= 0 && obj.all <= 100) {
        scoreHits.push({ label: 'all', score: obj.all });
      }
      const ui = obj.ui_score ?? obj.uiScore;
      if (typeof ui === 'number' && ui >= 0 && ui <= 100) {
        const label = obj.type ?? obj.name ?? path[path.length - 1] ?? 'score';
        scoreHits.push({ label: String(label), score: ui });
      }
      for (const [k, val] of Object.entries(obj)) walk(val, [...path, k]);
    })(json, []);
    for (const h of scoreHits) {
      if (h.label === 'all') out.all = h.score;
      else if (!(h.label in out.scores)) out.scores[h.label] = h.score;
    }
  }

  return out;
}

/** Glow score: the overall "all" score, else the mean of concern ui_scores. */
export function glowFromSkinAnalysis(r: SkinAnalysisResult): number | null {
  if (r.all !== null && r.all > 0) return Math.round(r.all);
  const vals = Object.values(r.scores).filter((s) => s > 0);
  if (vals.length === 0) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

/** Maps a UI cadence to a polling interval in ms (null = manual only). */
export function cadenceToMs(cadence: 'manual' | '2m' | '10m'): number | null {
  switch (cadence) {
    case '2m':
      return 120_000;
    case '10m':
      return 600_000;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// New feature parsers (verified live Aug 2026):
//   makeup-vto:               data.results.url
//   aging:                    data.results.output[] = { res_age, url }
//   fitzpatrick-scale-analyzer: data.results.fitzpatrick_scale ("I".."VI")
// ---------------------------------------------------------------------------

export interface MakeupResult {
  imageUrl: string | null;
}

export interface AgingFrame {
  age: number;
  url: string;
}

export interface AgingResult {
  frames: AgingFrame[];
}

export interface FitzpatrickResult {
  scale: string | null; // "I" .. "VI"
  /** raw metadata when present */
  timed?: number;
}

export function parseMakeupResult(json: unknown): MakeupResult {
  const url = dig(json, ['data', 'results', 'url']);
  if (typeof url === 'string') return { imageUrl: url };
  // alternative shapes: results[0].download_url / results.download_url
  const arr = dig(json, ['data', 'results']);
  if (Array.isArray(arr) && typeof arr[0]?.download_url === 'string') {
    return { imageUrl: arr[0].download_url };
  }
  if (arr && typeof arr === 'object' && typeof (arr as Record<string, unknown>).download_url === 'string') {
    return { imageUrl: (arr as Record<string, unknown>).download_url as string };
  }
  return { imageUrl: null };
}

export function parseAgingResult(json: unknown): AgingResult {
  const frames: AgingFrame[] = [];
  const output = dig(json, ['data', 'results', 'output']);
  if (Array.isArray(output)) {
    for (const item of output) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (typeof obj.url === 'string' && typeof obj.res_age === 'number') {
        frames.push({ age: obj.res_age, url: obj.url });
      }
    }
  }
  frames.sort((a, b) => a.age - b.age);
  return { frames };
}

export function parseFitzpatrickResult(json: unknown): FitzpatrickResult {
  const scale = dig(json, ['data', 'results', 'fitzpatrick_scale']);
  const timed = dig(json, ['data', 'results', 'timed']);
  return {
    scale: typeof scale === 'string' ? scale : null,
    timed: typeof timed === 'number' ? timed : undefined,
  };
}
