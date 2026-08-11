// ---------------------------------------------------------------------------
// Tiny module-level frame bus: FaceMesh publishes the latest frame + face
// landmarks; AIStudioPanel reads them to run cloud transformations
// (makeup-vto, aging, fitzpatrick, skin report) on the CURRENT view.
// ---------------------------------------------------------------------------

import type { Point } from './beauty';

export interface FrameSnap {
  source: CanvasImageSource;
  w: number;
  h: number;
  pts: Point[];
}

let snap: FrameSnap | null = null;

export function setFrameSnap(s: FrameSnap | null): void {
  snap = s;
}

export function getFrameSnap(): FrameSnap | null {
  return snap;
}
