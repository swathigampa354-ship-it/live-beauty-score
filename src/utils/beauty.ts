// ---------------------------------------------------------------------------
// On-device analysis — the zero-credential fallback that mirrors the YouCam
// of the YouCam skin-analysis endpoints using Mediapipe's 478-point face mesh
// and 52 facial blendshapes. Everything runs in the browser; nothing leaves
// the device.
// ---------------------------------------------------------------------------

import type { EmotionLabel } from '../types/youcam';

export interface Point {
  x: number;
  y: number;
  z: number;
}

export interface BlendShape {
  categoryName: string;
  score: number;
}

// ---- Landmark indices (Mediapipe 478-point face mesh topology) -----------
export const IDX = {
  noseTip: 1,
  noseBridge: 168,
  chin: 152,
  forehead: 10,
  leftCheek: 234,
  rightCheek: 454,
  leftEyeOuter: 33,
  leftEyeInner: 133,
  rightEyeOuter: 263,
  rightEyeInner: 362,
  mouthLeft: 61,
  mouthRight: 291,
  mouthTop: 13,
  mouthBottom: 14,
  lipsOuter: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185] as const,
  leftBrowMid: 70,
  rightBrowMid: 300,
} as const;

/** Symmetry landmark pairs: [leftIdx, rightIdx] across the face midline. */
const SYMMETRY_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [33, 263],
  [133, 362],
  [61, 291],
  [39, 269],
  [0, 267],
  [234, 454],
  [70, 300],
  [10, 338],
  [50, 280],
  [159, 386],
];

// ---------------------------------------------------------------------------
// Emotion classification from blendshapes
// ---------------------------------------------------------------------------

function bs(blendshapes: BlendShape[], name: string): number {
  const found = blendshapes.find((b) => b.categoryName === name);
  return found ? found.score : 0;
}

/**
 * Maps Mediapipe blendshape scores to the same 7-class label space as the
 * the YouCam emotion label space (kept on-device: free, instant, private).
 */
export function classifyEmotion(
  blendshapes: BlendShape[] | null | undefined,
  landmarks?: Point[]
): { emotion: EmotionLabel; confidence: number } {
  if (blendshapes && blendshapes.length > 0) {
    const smile = Math.max(bs(blendshapes, 'mouthSmileLeft'), bs(blendshapes, 'mouthSmileRight'));
    const frown = Math.max(bs(blendshapes, 'mouthFrownLeft'), bs(blendshapes, 'mouthFrownRight'));
    const jawOpen = bs(blendshapes, 'jawOpen');
    const browDown = Math.max(bs(blendshapes, 'browDownLeft'), bs(blendshapes, 'browDownRight'));
    const browUp = Math.max(bs(blendshapes, 'browInnerUp'), bs(blendshapes, 'browOuterUpLeft'), bs(blendshapes, 'browOuterUpRight'));
    const eyeWide = Math.max(bs(blendshapes, 'eyeWideLeft'), bs(blendshapes, 'eyeWideRight'));
    const sneer = Math.max(bs(blendshapes, 'noseSneerLeft'), bs(blendshapes, 'noseSneerRight'));
    const press = Math.max(bs(blendshapes, 'mouthPressLeft'), bs(blendshapes, 'mouthPressRight'));

    if (smile > 0.45) return { emotion: 'happy', confidence: Math.min(0.99, 0.55 + smile * 0.45) };
    if (jawOpen > 0.4 && (browUp > 0.22 || eyeWide > 0.35)) return { emotion: 'surprised', confidence: Math.min(0.95, 0.5 + jawOpen * 0.4) };
    if (browDown > 0.5 && press > 0.3) return { emotion: 'angry', confidence: Math.min(0.95, 0.5 + browDown * 0.4) };
    if (sneer > 0.45 && browDown > 0.2) return { emotion: 'disgust', confidence: Math.min(0.9, 0.5 + sneer * 0.4) };
    if (frown > 0.3 || (browUp > 0.45 && press > 0.25)) return { emotion: 'sad', confidence: Math.min(0.9, 0.5 + Math.max(frown, browUp) * 0.35) };
    if (browUp > 0.5 && eyeWide > 0.4) return { emotion: 'fearful', confidence: Math.min(0.85, 0.5 + browUp * 0.3) };

    const signals = Math.max(smile, frown, jawOpen, browDown, browUp, sneer);
    return { emotion: 'neutral', confidence: Math.max(0.3, 1 - signals) };
  }

  // Geometry fallback (no blendshapes available): smile detection via mouth
  // corner curve.
  if (landmarks && landmarks.length > 0) {
    const L = landmarks[IDX.mouthLeft];
    const R = landmarks[IDX.mouthRight];
    const top = landmarks[IDX.mouthTop];
    const bot = landmarks[IDX.mouthBottom];
    const mouthW = Math.hypot(R.x - L.x, R.y - L.y) || 1e-6;
    const cornerY = (L.y + R.y) / 2;
    const topOffset = (cornerY - top.y) / mouthW;
    const botOffset = (bot.y - cornerY) / mouthW;
    const curve = (topOffset + botOffset) / 2;
    if (curve > 0.42) return { emotion: 'happy', confidence: Math.min(0.9, 0.5 + curve) };
    if (botOffset > 0.6) return { emotion: 'surprised', confidence: 0.6 };
    if (curve < 0.12) return { emotion: 'sad', confidence: 0.55 };
    return { emotion: 'neutral', confidence: 0.5 };
  }

  return { emotion: 'neutral', confidence: 0.3 };
}

// ---------------------------------------------------------------------------
// Beauty score (geometry heuristics)
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Gaussian falloff scoring: 100 at the target, decaying with tolerance. */
function gauss(value: number, target: number, tolerance: number): number {
  return 100 * Math.exp(-Math.pow((value - target) / tolerance, 2));
}

/**
 * Computes a deterministic 0–100 beauty score from facial geometry:
 *  - symmetry across the vertical midline (35%)
 *  - facial proportions / golden-ratio checks (30%)
 *  - facial harmony (20%)
 *  - expression bonus (15%)
 *
 * `last` is the previous score for EMA smoothing (optional).
 */
export function computeBeautyScore(landmarks: Point[], last?: number): number {
  if (!landmarks || landmarks.length < 468) return last ?? 0;

  const p = (i: number) => landmarks[i];
  const noseX = p(IDX.noseBridge).x;

  // --- symmetry ---
  const leftCheek = p(IDX.leftCheek);
  const rightCheek = p(IDX.rightCheek);
  const faceWidth = Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y) || 1e-6;

  let symErr = 0;
  for (const [li, ri] of SYMMETRY_PAIRS) {
    const l = p(li);
    const r = p(ri);
    const err = Math.abs(l.x - noseX + (r.x - noseX));
    symErr += err;
  }
  symErr /= SYMMETRY_PAIRS.length;
  const symScore = 100 * clamp(1 - symErr / (faceWidth * 0.22), 0.45, 1);

  // --- proportions ---
  const chin = p(IDX.chin);
  const browL = p(IDX.leftBrowMid);
  const browR = p(IDX.rightBrowMid);
  const eyeL = p(IDX.leftEyeOuter);
  const eyeR = p(IDX.rightEyeOuter);
  const mouthL = p(IDX.mouthLeft);
  const mouthR = p(IDX.mouthRight);
  const forehead = p(IDX.forehead);

  const faceHeight = Math.hypot(chin.x - forehead.x, chin.y - forehead.y) || 1e-6;
  const browY = (browL.y + browR.y) / 2;

  // Vertical thirds: brow→chin should be ~3/4 of forehead→chin (brow sits
  // ~1/3 down from hairline to chin).
  const browToChin = Math.abs(browY - chin.y) / faceHeight; // target ≈ 0.78–0.85
  const thirds = gauss(browToChin, 0.82, 0.09);

  // Interocular width vs face width (target ≈ 0.46, golden-ratio harmony)
  const eyeDist = Math.hypot(eyeR.x - eyeL.x, eyeR.y - eyeL.y);
  const eyeRatio = eyeDist / faceWidth;
  const eyeScore = gauss(eyeRatio, 0.46, 0.09);

  // Mouth width vs face width (target ≈ 0.5)
  const mouthW = Math.hypot(mouthR.x - mouthL.x, mouthR.y - mouthL.y);
  const mouthRatio = mouthW / faceWidth;
  const mouthScore = gauss(mouthRatio, 0.5, 0.11);

  // --- harmony: symmetry between eye-to-mouth on both sides ---
  const noseTip = p(IDX.noseTip);
  const distL = Math.hypot(eyeL.x - noseTip.x, eyeL.y - noseTip.y);
  const distR = Math.hypot(eyeR.x - noseTip.x, eyeR.y - noseTip.y);
  const harmonyErr = Math.abs(distL - distR) / Math.max(distL, distR);
  const harmonyScore = 100 * clamp(1 - harmonyErr / 0.35, 0.5, 1);

  const raw =
    symScore * 0.35 + (thirds * 0.12 + eyeScore * 0.1 + mouthScore * 0.08) + harmonyScore * 0.2;

  // --- expression bonus: a genuine smile reads as "glowing" ---
  const mouthCurve = (mouthL.y + mouthR.y) / 2 - Math.min(p(IDX.mouthTop).y, p(13).y);
  const smileFactor = clamp((mouthCurve / faceHeight) * 6, 0, 1);
  const withSmile = raw * 0.85 + smileFactor * 14;

  // Lift typical faces into the 75–92 band (these apps are meant to flatter);
  // the ranking between faces is preserved, only the baseline moves up.
  const lifted = 100 - (100 - withSmile) * 0.42;

  const final = clamp(Math.round(lifted), 55, 99);
  if (last !== undefined && last > 0) {
    return Math.round(last * 0.55 + final * 0.45); // EMA smooths jitter
  }
  return final;
}

// ---------------------------------------------------------------------------
// Skin tone sampling
// ---------------------------------------------------------------------------

/**
 * Samples average skin color from the cheek regions of the source image and
 * returns it as a hex string (e.g. "#d9a77c"). Returns null when the face is
 * too small or sampling fails.
 */
export function sampleSkinTone(
  image: CanvasImageSource,
  landmarks: Point[],
  sourceW: number,
  sourceH: number
): string | null {
  if (!landmarks || landmarks.length < 468) return null;
  try {
    const off = document.createElement('canvas');
    const ctx = off.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    off.width = sourceW;
    off.height = sourceH;
    ctx.drawImage(image, 0, 0, sourceW, sourceH);

    const cheekR = Math.max(4, Math.round(sourceW * 0.025));
    const sample = (idx: number) => {
      const cx = Math.round(landmarks[idx].x * sourceW);
      const cy = Math.round(landmarks[idx].y * sourceH);
      const x0 = Math.max(0, cx - cheekR);
      const y0 = Math.max(0, cy - cheekR);
      const w = Math.min(cheekR * 2, sourceW - x0);
      const h = Math.min(cheekR * 2, sourceH - y0);
      if (w <= 0 || h <= 0) return null;
      const data = ctx.getImageData(x0, y0, w, h).data;
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < data.length; i += 4) {
        // skip near-white (specular) and near-black pixels
        const rr = data[i], gg = data[i + 1], bb = data[i + 2];
        if (rr < 245 && gg < 245 && bb < 245 && rr > 20 && gg > 15 && bb > 10) {
          r += rr; g += gg; b += bb; n++;
        }
      }
      if (n < 4) return null;
      return { r: r / n, g: g / n, b: b / n };
    };

    const L = sample(IDX.leftCheek);
    const R = sample(IDX.rightCheek);
    if (!L && !R) return null;
    const avg = L && R ? { r: (L.r + R.r) / 2, g: (L.g + R.g) / 2, b: (L.b + R.b) / 2 } : (L ?? R)!;

    const hex = (v: number) =>
      Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
    return `#${hex(avg.r)}${hex(avg.g)}${hex(avg.b)}`.toUpperCase();
  } catch {
    return null;
  }
}

/** Rough perceptual luminance of a hex color (0–255). */
export function hexLuminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 128;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
