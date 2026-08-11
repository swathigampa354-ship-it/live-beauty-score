import { create } from 'zustand';
import type { EmotionLabel } from './types/youcam';

export interface FilterConfig {
  /** lip tint hex color */
  lipColor: string;
  /** 0..1 lip tint opacity */
  lipOpacity: number;
  eyeshadow: boolean;
  blush: boolean;
  glow: boolean;
  particles: boolean;
}

export const DEFAULT_FILTER: FilterConfig = {
  lipColor: '#e11d48',
  lipOpacity: 0.72,
  eyeshadow: true,
  blush: true,
  glow: true,
  particles: true,
};

export type ApiMode = 'youcam' | 'ondevice';
export type DemoMode = 'live' | 'demo';
export type CloudCadence = 'manual' | '2m' | '10m';

interface AppState {
  // ---- live metrics (driven by the vision pipeline) ----
  beautyScore: number;
  emotion: EmotionLabel;
  emotionConfidence: number;
  skinTone: string | null;
  /** YouCam "glow" score (skin-analysis ui_score blend), when available */
  glowScore: number | null;
  /** AI-derived skin age from YouCam skin-analysis, when available */
  skinAge: number | null;
  /** mode that produced the last score */
  apiMode: ApiMode;
  /** false when the last API call failed (YouCam mode only) */
  apiHealthy: boolean;
  /** last cloud error message (shown in UI, e.g. credits exhausted) */
  apiError: string | null;
  fps: number;
  lastUpdate: number | null;

  // ---- YouCam cloud controls ----
  /** true once the backend reports an API key is configured */
  apiConfigured: boolean;
  cloudEnabled: boolean;
  cadence: CloudCadence;
  /** estimated units spent (1 per successful task on the free tier) */
  unitsUsed: number;

  // ---- user preferences ----
  filter: FilterConfig;
  showMesh: boolean;
  /** bumped to force an immediate re-score */
  reScoreTick: number;
  /** bumped to force an immediate tones analysis (skin-tone-analysis) */
  tonesTick: number;

  // ---- actions ----
  setBeautyScore: (v: number) => void;
  setEmotion: (e: EmotionLabel, confidence: number) => void;
  setSkinTone: (hex: string | null) => void;
  setGlowScore: (v: number | null) => void;
  setSkinAge: (v: number | null) => void;
  setApiMode: (m: ApiMode, healthy: boolean) => void;
  setApiError: (msg: string | null) => void;
  setFps: (fps: number) => void;
  setLastUpdate: (ts: number) => void;
  setApiConfigured: (ok: boolean) => void;
  setCloudEnabled: (on: boolean) => void;
  setCadence: (c: CloudCadence) => void;
  addUnits: (n: number) => void;
  setFilter: (patch: Partial<FilterConfig>) => void;
  toggleMesh: () => void;
  requestReScore: () => void;
  requestTones: () => void;
  reset: () => void;
}

export const useStore = create<AppState>((set) => ({
  beautyScore: 0,
  emotion: 'neutral',
  emotionConfidence: 0,
  skinTone: null,
  glowScore: null,
  skinAge: null,
  apiMode: 'ondevice',
  apiHealthy: true,
  apiError: null,
  fps: 0,
  lastUpdate: null,

  apiConfigured: false,
  cloudEnabled: false,
  cadence: 'manual',
  unitsUsed: 0,

  filter: DEFAULT_FILTER,
  showMesh: false,
  reScoreTick: 0,
  tonesTick: 0,

  setBeautyScore: (v) => set({ beautyScore: v }),
  setEmotion: (e, confidence) => set({ emotion: e, emotionConfidence: confidence }),
  setSkinTone: (hex) => set({ skinTone: hex }),
  setGlowScore: (v) => set({ glowScore: v }),
  setSkinAge: (v) => set({ skinAge: v }),
  setApiMode: (m, healthy) => set({ apiMode: m, apiHealthy: healthy }),
  setApiError: (msg) => set({ apiError: msg }),
  setFps: (fps) => set({ fps }),
  setLastUpdate: (ts) => set({ lastUpdate: ts }),
  setApiConfigured: (ok) => set({ apiConfigured: ok }),
  setCloudEnabled: (on) => set({ cloudEnabled: on }),
  setCadence: (c) => set({ cadence: c }),
  addUnits: (n) => set((s) => ({ unitsUsed: s.unitsUsed + n })),
  setFilter: (patch) => set((s) => ({ filter: { ...s.filter, ...patch } })),
  toggleMesh: () => set((s) => ({ showMesh: !s.showMesh })),
  requestReScore: () => set((s) => ({ reScoreTick: s.reScoreTick + 1 })),
  requestTones: () => set((s) => ({ tonesTick: s.tonesTick + 1 })),
  reset: () =>
    set({
      beautyScore: 0,
      emotion: 'neutral',
      emotionConfidence: 0,
      skinTone: null,
      glowScore: null,
      skinAge: null,
      apiMode: 'ondevice',
      apiHealthy: true,
      apiError: null,
      fps: 0,
      lastUpdate: null,
      apiConfigured: false,
      cloudEnabled: false,
      cadence: 'manual',
      unitsUsed: 0,
      filter: DEFAULT_FILTER,
      showMesh: false,
      reScoreTick: 0,
      tonesTick: 0,
    }),
}));
