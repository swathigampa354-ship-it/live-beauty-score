// ---------------------------------------------------------------------------
// Minimal spring engine — the Apple "behavior over animation" principle:
//   - animates FROM the current value (interruptible at any instant)
//   - carries velocity through re-targets (no "brick wall" on reversal)
//   - settle time emerges from stiffness/damping (no fixed duration)
//   - respects prefers-reduced-motion (snaps instead of animating)
//
// Semantically maps to Apple's designer params: damping ≈ damping ratio
// (higher = less bounce), stiffness ≈ 1/response² (higher = snappier).
// ---------------------------------------------------------------------------
import { useEffect, useRef, useState } from 'react';

export interface SpringConfig {
  /** stiffness — how snappy (default 180) */
  stiffness?: number;
  /** damping — 1.0-ish critical; lower = bouncier (default 26) */
  damping?: number;
  mass?: number;
  precision?: number;
}

const prefersReduced = (): boolean =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Returns the current spring value for `target` — updating every frame with
 * semi-implicit Euler integration. Interrupting (changing target mid-flight)
 * continues from the live value and current velocity.
 */
export function useSpring(
  target: number,
  { stiffness = 180, damping = 26, mass = 1, precision = 0.001 }: SpringConfig = {}
): number {
  const [value, setValue] = useState(target);
  const state = useRef({ x: target, v: 0, t: target });

  useEffect(() => {
    const s = state.current;
    s.t = target;

    if (prefersReduced()) {
      s.x = target;
      s.v = 0;
      setValue(target);
      return;
    }

    let raf = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      // a = (−k·(x−t) − c·v) / m  →  integrate velocity & position
      const a = (-stiffness * (s.x - s.t) - damping * s.v) / mass;
      s.v += a * dt;
      s.x += s.v * dt;
      setValue(s.x);
      if (Math.abs(s.x - s.t) < precision && Math.abs(s.v) < 0.01) {
        s.x = s.t;
        s.v = 0;
        setValue(s.t);
      } else {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, stiffness, damping, mass, precision]);

  return value;
}

/** Apple's momentum projection (Designing Fluid Interfaces sample code). */
export function projectMomentum(
  velocity: number /* px/s */,
  decelerationRate = 0.998
): number {
  return (velocity / 1000) * (decelerationRate / (1 - decelerationRate));
}

/** Progressive resistance at boundaries (rubber-banding). */
export function rubberband(
  overshoot: number,
  dimension: number,
  constant = 0.55
): number {
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}
