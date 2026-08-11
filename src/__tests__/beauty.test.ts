import { describe, expect, it } from 'vitest';
import {
  classifyEmotion,
  computeBeautyScore,
  hexLuminance,
  IDX,
  sampleSkinTone,
} from '../utils/beauty';
import type { Point } from '../utils/beauty';

/** Builds a plausible frontal-face landmark set from a 2D grid of points. */
function syntheticFace(overrides: Record<number, Partial<Point>> = {}): Point[] {
  const pts: Point[] = [];
  for (let i = 0; i < 478; i++) {
    // spread landmarks across a normalized face-ish region
    pts.push({ x: 0.3 + ((i * 37) % 100) / 250, y: 0.3 + ((i * 53) % 100) / 250, z: 0 });
  }
  // impose real topology anchors
  const set = (i: number, x: number, y: number) => (pts[i] = { x, y, z: 0 });
  set(IDX.noseBridge, 0.5, 0.42);
  set(IDX.noseTip, 0.5, 0.5);
  set(IDX.chin, 0.5, 0.85);
  set(IDX.forehead, 0.5, 0.18);
  set(IDX.leftCheek, 0.35, 0.55);
  set(IDX.rightCheek, 0.65, 0.55);
  set(IDX.leftEyeOuter, 0.4, 0.44);
  set(IDX.leftEyeInner, 0.47, 0.44);
  set(IDX.rightEyeOuter, 0.6, 0.44);
  set(IDX.rightEyeInner, 0.53, 0.44);
  set(IDX.leftBrowMid, 0.42, 0.38);
  set(IDX.rightBrowMid, 0.58, 0.38);
  set(IDX.mouthLeft, 0.44, 0.68);
  set(IDX.mouthRight, 0.56, 0.68);
  set(IDX.mouthTop, 0.5, 0.655);
  set(IDX.mouthBottom, 0.5, 0.71);
  set(0, 0.5, 0.66);
  set(13, 0.5, 0.665);
  set(14, 0.5, 0.7);
  set(17, 0.5, 0.705);
  for (const [k, v] of Object.entries(overrides)) {
    const i = Number(k);
    pts[i] = { ...pts[i], ...v };
  }
  return pts;
}

const blends = (map: Record<string, number>) =>
  Object.entries(map).map(([categoryName, score]) => ({ categoryName, score }));

describe('classifyEmotion (blendshapes)', () => {
  it('detects happy from mouthSmile', () => {
    const r = classifyEmotion(blends({ mouthSmileLeft: 0.8, mouthSmileRight: 0.75 }));
    expect(r.emotion).toBe('happy');
    expect(r.confidence).toBeGreaterThan(0.8);
  });

  it('detects surprised from jawOpen + brow raise', () => {
    const r = classifyEmotion(blends({ jawOpen: 0.6, browInnerUp: 0.5 }));
    expect(r.emotion).toBe('surprised');
  });

  it('detects sad from mouthFrown', () => {
    const r = classifyEmotion(blends({ mouthFrownLeft: 0.55, mouthFrownRight: 0.5 }));
    expect(r.emotion).toBe('sad');
  });

  it('falls back to neutral for flat blendshapes', () => {
    const r = classifyEmotion(blends({}));
    expect(r.emotion).toBe('neutral');
  });

  it('falls back to geometry when blendshapes are missing', () => {
    const wide = syntheticFace({ [IDX.mouthBottom]: { y: 0.76 } });
    const r = classifyEmotion(null, wide);
    expect(['surprised', 'happy', 'neutral']).toContain(r.emotion);
  });
});

describe('computeBeautyScore', () => {
  it('returns a score within 55–99 for a synthetic face', () => {
    const face = syntheticFace();
    const score = computeBeautyScore(face);
    expect(score).toBeGreaterThanOrEqual(55);
    expect(score).toBeLessThanOrEqual(99);
  });

  it('returns last score when landmarks are insufficient', () => {
    expect(computeBeautyScore([], 71)).toBe(71);
    expect(computeBeautyScore([])).toBe(0);
  });

  it('penalizes strong asymmetry', () => {
    const symmetric = computeBeautyScore(syntheticFace());
    const asymmetric = computeBeautyScore(
      syntheticFace({ [IDX.leftCheek]: { x: 0.18 }, [IDX.leftEyeOuter]: { x: 0.24 } })
    );
    expect(asymmetric).toBeLessThanOrEqual(symmetric);
  });

  it('smooths toward the previous value', () => {
    const face = syntheticFace();
    const a = computeBeautyScore(face);
    const b = computeBeautyScore(face, a);
    expect(Math.abs(b - a)).toBeLessThanOrEqual(25);
  });
});

describe('skin tone', () => {
  it('returns null when landmarks are missing', () => {
    expect(sampleSkinTone({} as CanvasImageSource, [], 100, 100)).toBeNull();
  });

  it('parses luminance from hex', () => {
    expect(hexLuminance('#ffffff')).toBeGreaterThan(hexLuminance('#000000'));
    expect(hexLuminance('garbage')).toBe(128);
  });
});
