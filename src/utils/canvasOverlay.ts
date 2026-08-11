// ---------------------------------------------------------------------------
// AR overlay renderer: draws the video frame, landmark-anchored makeup
// (lip tint, eyeshadow, blush, glow), an optional face-mesh wireframe, and an
// emotion-driven particle system (confetti / rain / sparkles / embers).
// ---------------------------------------------------------------------------

import type { EmotionLabel } from '../types/youcam';
import type { FilterConfig } from '../store';
import type { Point } from './beauty';
import { hexLuminance } from './beauty';

// ---------------------------------------------------------------------------
// Landmark topology helpers
// ---------------------------------------------------------------------------

const FACE_OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378,
  400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21,
  54, 103, 67, 109,
];
const LEFT_BROW = [70, 63, 105, 66, 107];
const RIGHT_BROW = [300, 293, 334, 296, 336];
const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246];
const RIGHT_EYE = [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466];
const NOSE = [168, 6, 195, 4, 1, 19, 94, 2, 164, 0, 11, 12, 166, 121, 125, 78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78];
const LIPS_OUTER = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185];
const LIPS_INNER = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const CONTOURS: ReadonlyArray<readonly number[]> = [
  FACE_OVAL, LEFT_BROW, RIGHT_BROW, LEFT_EYE, RIGHT_EYE, NOSE, LIPS_OUTER, LIPS_INNER,
];

/** Order points by angle around their centroid so `fill()` gets a clean silhouette. */
function orderByAngle(pts: Point[]): Point[] {
  if (pts.length === 0) return pts;
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return [...pts].sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
}

function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(h.trim());
    if (!m) return [128, 128, 128];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const ca = p(a);
  const cb = p(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  const hex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${hex(c[0])}${hex(c[1])}${hex(c[2])}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(200,60,90,${alpha})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

// ---------------------------------------------------------------------------
// Particles
// ---------------------------------------------------------------------------

type ParticleKind = 'confetti' | 'rain' | 'sparkle' | 'ember' | 'shimmer';

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  phase: number;
}

const CONFETTI_COLORS = ['#f43f5e', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#facc15'];

function spawnParticles(
  list: Particle[],
  kind: ParticleKind,
  count: number,
  w: number,
  h: number
): void {
  for (let i = 0; i < count; i++) {
    list.push({
      kind,
      x: Math.random() * w,
      y: kind === 'sparkle' || kind === 'ember' ? h * (0.35 + Math.random() * 0.55) : -20 - Math.random() * 60,
      vx: (Math.random() - 0.5) * 60,
      vy: kind === 'rain' ? 620 + Math.random() * 420 : kind === 'confetti' ? 160 + Math.random() * 160 : kind === 'ember' ? -(90 + Math.random() * 130) : -(30 + Math.random() * 60),
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 6,
      size: kind === 'confetti' ? 6 + Math.random() * 7 : kind === 'rain' ? 14 + Math.random() * 8 : 3 + Math.random() * 5,
      color: kind === 'confetti' ? CONFETTI_COLORS[i % CONFETTI_COLORS.length] : kind === 'ember' ? '#fb923c' : '#fef3c7',
      life: 1,
      maxLife: kind === 'confetti' || kind === 'rain' ? 5 + Math.random() * 3 : 2 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
    });
  }
}

function updateParticles(list: Particle[], dt: number): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt / p.maxLife;
    if (p.life <= 0) {
      list.splice(i, 1);
      continue;
    }
    if (p.kind === 'confetti') {
      p.vy += 340 * dt;
      p.vx += Math.sin(p.phase + p.life * 8) * 60 * dt;
      p.rot += p.vr * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else if (p.kind === 'rain') {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else if (p.kind === 'sparkle') {
      p.y += p.vy * dt;
      p.x += Math.sin(p.phase + p.life * 10) * 24 * dt;
      p.rot += p.vr * dt;
    } else if (p.kind === 'ember') {
      p.y += p.vy * dt;
      p.x += Math.sin(p.phase + p.life * 12) * 30 * dt;
    } else {
      // shimmer — slow drift
      p.x += p.vx * dt * 0.4;
      p.y += p.vy * dt * 0.4;
    }
    if (p.y > 520 || p.y < -80) list.splice(i, 1);
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, list: Particle[]): void {
  for (const p of list) {
    const fade = Math.min(1, p.life * 2.5);
    if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = 0.92 * fade;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
    } else if (p.kind === 'rain') {
      ctx.globalAlpha = 0.55 * fade;
      ctx.strokeStyle = 'rgba(147,181,255,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 3, p.y + p.size);
      ctx.stroke();
    } else if (p.kind === 'sparkle') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const s = p.size * (0.7 + 0.3 * Math.sin(p.life * 12 + p.phase));
      ctx.globalAlpha = 0.95 * fade;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.28, -s * 0.28);
      ctx.lineTo(s, 0);
      ctx.lineTo(s * 0.28, s * 0.28);
      ctx.lineTo(0, s);
      ctx.lineTo(-s * 0.28, s * 0.28);
      ctx.lineTo(-s, 0);
      ctx.lineTo(-s * 0.28, -s * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 'ember') {
      const flicker = 0.5 + 0.5 * Math.sin(p.life * 18 + p.phase);
      ctx.globalAlpha = 0.85 * fade * flicker;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.globalAlpha = 0.35 * fade;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function particleKindFor(emotion: EmotionLabel): ParticleKind {
  switch (emotion) {
    case 'happy':
      return 'confetti';
    case 'sad':
      return 'rain';
    case 'surprised':
      return 'sparkle';
    case 'angry':
      return 'ember';
    default:
      return 'shimmer';
  }
}

// ---------------------------------------------------------------------------
// Renderer
// ---------------------------------------------------------------------------

export interface OverlayOptions {
  filter: FilterConfig;
  emotion: EmotionLabel;
  showMesh: boolean;
  skinTone: string | null;
}

export interface SourceDims {
  w: number;
  h: number;
}

export class OverlayRenderer {
  private particles: Particle[] = [];
  private lastEmotion: EmotionLabel | null = null;
  private lastT = 0;

  /**
   * Draws one frame. `landmarks` are normalized (0..1) Mediapipe coordinates.
   * `mirror` horizontally flips both the source image and the landmarks
   * (selfie view for live camera).
   */
  draw(
    ctx: CanvasRenderingContext2D,
    image: CanvasImageSource,
    landmarks: Point[],
    source: SourceDims,
    canvas: { w: number; h: number },
    mirror: boolean,
    opts: OverlayOptions,
    now: number
  ): void {
    const { w: cw, h: ch } = canvas;

    // ---- source transform (cover-fit) ----
    const scale = Math.max(cw / source.w, ch / source.h);
    const ox = (cw - source.w * scale) / 2;
    const oy = (ch - source.h * scale) / 2;
    ctx.clearRect(0, 0, cw, ch);
    ctx.save();
    if (mirror) {
      ctx.translate(cw, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(image, ox, oy, source.w * scale, source.h * scale);
    ctx.restore();

    const pt = (lm: Point) => {
      let x = lm.x * source.w * scale + ox;
      const y = lm.y * source.h * scale + oy;
      if (mirror) x = cw - x;
      return { x, y };
    };

    const hasFace = landmarks.length >= 468;

    if (hasFace) {
      this.drawMakeup(ctx, landmarks, pt, opts, now);
      if (opts.showMesh) this.drawMesh(ctx, landmarks, pt);
    }

    // ---- particles ----
    if (opts.filter.particles) {
      if (this.lastEmotion !== opts.emotion) {
        const kind = particleKindFor(opts.emotion);
        const count = kind === 'confetti' ? 70 : kind === 'rain' ? 55 : kind === 'sparkle' ? 45 : 30;
        spawnParticles(this.particles, kind, count, cw, ch);
        this.lastEmotion = opts.emotion;
      }
      const kind = particleKindFor(opts.emotion);
      if (kind === 'shimmer' && this.particles.length < 40 && Math.random() < 0.35) {
        spawnParticles(this.particles, 'shimmer', 1, cw, ch);
      }
      const dt = this.lastT ? Math.min(0.1, Math.max(1 / 60, (now - this.lastT) / 1000)) : 1 / 60;
      this.lastT = now;
      updateParticles(this.particles, dt);
      drawParticles(ctx, this.particles);
    }
  }

  private drawMakeup(
    ctx: CanvasRenderingContext2D,
    landmarks: Point[],
    pt: (p: Point) => { x: number; y: number },
    opts: OverlayOptions,
    now: number
  ): void {
    const { filter } = opts;
    const skinTone = opts.skinTone ?? '#d9a77c';
    const skinDark = hexLuminance(skinTone) < 100;

    // ---- glow ----
    if (filter.glow) {
      const nose = pt(landmarks[1]);
      const lCheek = pt(landmarks[234]);
      const rCheek = pt(landmarks[454]);
      const faceW = Math.hypot(rCheek.x - lCheek.x, rCheek.y - lCheek.y);
      const breathe = 0.05 + 0.02 * Math.sin(now / 900);
      const g = ctx.createRadialGradient(nose.x, nose.y, faceW * 0.1, nose.x, nose.y, faceW * 0.85);
      g.addColorStop(0, `rgba(255,255,255,${breathe + 0.05})`);
      g.addColorStop(0.55, `rgba(244,114,182,${breathe * 0.6})`);
      g.addColorStop(1, 'rgba(244,114,182,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(nose.x, nose.y, faceW * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // ---- blush ----
    if (filter.blush) {
      const cheekIdx = [234, 454];
      const lCheek = pt(landmarks[234]);
      const rCheek = pt(landmarks[454]);
      const faceW = Math.hypot(rCheek.x - lCheek.x, rCheek.y - lCheek.y);
      const blushColor = mixHex('#f43f5e', skinTone, skinDark ? 0.35 : 0.55);
      for (const idx of cheekIdx) {
        const c = pt(landmarks[idx]);
        const r = faceW * 0.16;
        const g = ctx.createRadialGradient(c.x, c.y, r * 0.1, c.x, c.y, r);
        g.addColorStop(0, hexToRgba(blushColor, 0.2));
        g.addColorStop(1, hexToRgba(blushColor, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ---- eyeshadow ----
    if (filter.eyeshadow) {
      const eyes: Array<[number, number, number]> = [
        [33, 133, 159], // left: outer, inner, upper-lid midpoint
        [263, 362, 386], // right
      ];
      const shadowColor = mixHex(filter.lipColor, '#7c3aed', 0.5);
      for (const [outerIdx, innerIdx, lidIdx] of eyes) {
        const outer = pt(landmarks[outerIdx]);
        const inner = pt(landmarks[innerIdx]);
        const lid = pt(landmarks[lidIdx]);
        const eyeW = Math.hypot(inner.x - outer.x, inner.y - outer.y);
        const cx = (outer.x + inner.x) / 2;
        const cy = (outer.y + inner.y + lid.y) / 3 - eyeW * 0.12;
        ctx.fillStyle = hexToRgba(shadowColor, 0.28);
        ctx.beginPath();
        ctx.ellipse(cx, cy, eyeW * 0.62, eyeW * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = hexToRgba(mixHex(shadowColor, '#ffffff', 0.35), 0.18);
        ctx.beginPath();
        ctx.ellipse(cx, cy - eyeW * 0.06, eyeW * 0.4, eyeW * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ---- lip tint ----
    const lipIdx = [...LIPS_OUTER];
    const lipPts = orderByAngle(
      lipIdx.map((i) => landmarks[i]).filter((p): p is Point => Boolean(p))
    );
    if (lipPts.length > 3) {
      ctx.globalAlpha = filter.lipOpacity;
      ctx.fillStyle = filter.lipColor;
      ctx.beginPath();
      lipPts.forEach((p, i) => {
        const c = pt(p);
        if (i === 0) ctx.moveTo(c.x, c.y);
        else ctx.lineTo(c.x, c.y);
      });
      ctx.closePath();
      ctx.fill();

      // gloss highlight on the lower lip
      ctx.globalAlpha = 0.28 * filter.lipOpacity;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      const lower = pt(landmarks[17]);
      const leftC = pt(landmarks[61]);
      const rightC = pt(landmarks[291]);
      const lipW = Math.hypot(rightC.x - leftC.x, rightC.y - leftC.y);
      ctx.ellipse(lower.x, lower.y + lipW * 0.02, lipW * 0.22, lipW * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  private drawMesh(
    ctx: CanvasRenderingContext2D,
    landmarks: Point[],
    pt: (p: Point) => { x: number; y: number }
  ): void {
    ctx.strokeStyle = 'rgba(103,232,249,0.75)';
    ctx.lineWidth = 1;
    for (const contour of CONTOURS) {
      ctx.beginPath();
      contour.forEach((idx, i) => {
        const c = pt(landmarks[idx]);
        if (i === 0) ctx.moveTo(c.x, c.y);
        else ctx.lineTo(c.x, c.y);
      });
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(103,232,249,0.9)';
    for (let i = 0; i < landmarks.length; i += 2) {
      const c = pt(landmarks[i]);
      ctx.fillRect(c.x - 0.5, c.y - 0.5, 1.2, 1.2);
    }
  }

  /** Clears particle state (e.g. when the source changes). */
  reset(): void {
    this.particles = [];
    this.lastEmotion = null;
  }
}
