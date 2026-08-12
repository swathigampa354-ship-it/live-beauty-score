import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Chip, CircularProgress, IconButton, Paper, Tooltip, Typography } from '@mui/material';
import ReplayIcon from '@mui/icons-material/Replay';
import CameraswitchIcon from '@mui/icons-material/Cameraswitch';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import FaceRetouchingOffIcon from '@mui/icons-material/FaceRetouchingOff';
import type {
  FaceLandmarker as FaceLandmarkerType,
  FaceLandmarkerResult,
} from '@mediapipe/tasks-vision';

import { useStore } from '../store';
import { OverlayRenderer } from '../utils/canvasOverlay';
import { classifyEmotion, computeBeautyScore, sampleSkinTone, type Point } from '../utils/beauty';
import {
  apiHealth,
  captureFaceJpeg,
  youcamSkinAnalysis,
  youcamSkinToneAnalysis,
  UNIT_COST,
  unitsRemaining,
  MIN_UNITS_BUFFER,
  SNAPSHOT_W,
  SNAPSHOT_H,
} from '../utils/youcam';
import { glowFromSkinAnalysis } from '../utils/youcamParsers';
import { cadenceToMs } from '../utils/youcamParsers';
import { setFrameSnap } from '../utils/frameBus';
import type { EmotionLabel } from '../types/youcam';
import { ScoreGauge } from './ScoreGauge';
import { EmotionBadge } from './EmotionBadge';

export type LiveMode = 'live' | 'demo';

interface Props {
  mode: LiveMode;
  onError: (message: string) => void;
}

const CANVAS_W = 640;
const CANVAS_H = 480;
const DEMO_IMAGE_MS = 5200;

// ---------------------------------------------------------------------------
// Lazily-created Mediapipe landmarkers (cached across mounts).
// ---------------------------------------------------------------------------

type LandmarkerKind = 'VIDEO' | 'IMAGE';

const landmarkers = new Map<LandmarkerKind, Promise<FaceLandmarkerType>>();

function getLandmarker(kind: LandmarkerKind): Promise<FaceLandmarkerType> {
  const existing = landmarkers.get(kind);
  if (existing) return existing;

  const promise = (async () => {
    const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
    const vision = await FilesetResolver.forVisionTasks(`${import.meta.env.BASE_URL}vendor/wasm`);
    const options = {
      baseOptions: { modelAssetPath: '/models/face_landmarker.task' },
      runningMode: kind,
      numFaces: 1,
      outputFaceBlendshapes: true,
      outputFacialTransformationMatrixes: false,
    };
    // Prefer GPU (WebGL); fall back to CPU on machines/iframes without WebGL.
    try {
      return await FaceLandmarker.createFromOptions(vision, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: 'GPU' },
      });
    } catch (err) {
      console.warn('GPU delegate unavailable, falling back to CPU', err);
      return FaceLandmarker.createFromOptions(vision, {
        ...options,
        baseOptions: { ...options.baseOptions, delegate: 'CPU' },
      });
    }
  })();

  landmarkers.set(kind, promise);
  return promise;
}

const DEMO_FACES = [
  `${import.meta.env.BASE_URL}demo/face-1.jpg`,
  `${import.meta.env.BASE_URL}demo/face-2.jpg`,
  `${import.meta.env.BASE_URL}demo/face-3.jpg`,
];

function preloadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

// ---------------------------------------------------------------------------

export const FaceMeshComponent: React.FC<Props> = ({ mode, onError }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<OverlayRenderer | null>(null);
  const rafRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const stopRef = useRef(false);
  /** increments per start; stale async continuations bail out (StrictMode / remounts) */
  const runIdRef = useRef(0);

  const [status, setStatus] = useState<'loading' | 'running' | 'failed'>('loading');
  const [demoIndex, setDemoIndex] = useState(0);

  // scoring state
  const lastReScoreTick = useRef(useStore.getState().reScoreTick);
  const lastEmotionRef = useRef<EmotionLabel>('neutral');
  const cloudBusyRef = useRef(false);
  const lastCloudAtRef = useRef(0);
  const tonesDoneRef = useRef(false);
  const lastTonesTickRef = useRef(useStore.getState().tonesTick);

  const setFps = useStore((s) => s.setFps);
  const setApiMode = useStore((s) => s.setApiMode);
  const setApiError = useStore((s) => s.setApiError);
  const setApiConfigured = useStore((s) => s.setApiConfigured);
  const setBeautyScore = useStore((s) => s.setBeautyScore);
  const setEmotion = useStore((s) => s.setEmotion);
  const setSkinTone = useStore((s) => s.setSkinTone);
  const setGlowScore = useStore((s) => s.setGlowScore);
  const setSkinAge = useStore((s) => s.setSkinAge);
  const setLastUpdate = useStore((s) => s.setLastUpdate);

  // -------------------------------------------------------------------------
  // YouCam cloud scoring (unit-gated, costs verified live):
  //   Glow (skin-analysis, 4 concerns) → 9 units per success
  //   Tones (skin-tone-analysis)       → 20 units per success
  // -------------------------------------------------------------------------

  /** True when the face is too small for cloud analysis (snapshots are
   * face-cropped, so anything beyond a tiny detection is sendable — failed
   * tasks cost 0 units anyway). */
  const faceTooSmall = (landmarks: Point[], srcW: number): boolean => {
    if (!landmarks || landmarks.length < 468) return true;
    const l = landmarks[234];
    const r = landmarks[454];
    return Math.abs(r.x - l.x) * srcW < srcW * 0.12;
  };

  const runCloudGlow = useCallback(
    async (source: CanvasImageSource, pts: Point[], srcW: number, srcH: number) => {
    const snapshot = await captureFaceJpeg(source, pts, srcW, srcH, SNAPSHOT_W, SNAPSHOT_H);
    const skin = await youcamSkinAnalysis(snapshot);
    useStore.getState().addUnits(UNIT_COST['skin-analysis'] ?? 9);
    setSkinAge(skin.skinAge);
    return glowFromSkinAnalysis(skin);
  }, [setSkinAge]);

  const runCloudTones = useCallback(
    async (source: CanvasImageSource, pts: Point[], srcW: number, srcH: number) => {
    const snapshot = await captureFaceJpeg(source, pts, srcW, srcH, SNAPSHOT_W, SNAPSHOT_H);
    const tones = await youcamSkinToneAnalysis(snapshot);
    useStore.getState().addUnits(UNIT_COST['skin-tone-analysis'] ?? 20);
    return tones;
  }, []);

  // -------------------------------------------------------------------------
  // Scoring: on-device runs ALWAYS (free). YouCam cloud runs on top when
  // enabled — the final beauty score blends geometry (60%) + glow (40%).
  // -------------------------------------------------------------------------

  const runScore = useCallback(
    async (source: CanvasImageSource, srcW: number, srcH: number, landmarks?: Point[], blendshapes?: FaceLandmarkerResult['faceBlendshapes']) => {
      const now = performance.now();
      const s0 = useStore.getState();

      // ---- on-device (always, free, instant) ----
      const pts = landmarks ?? [];
      const bsList =
        blendshapes?.[0]?.categories.map((c) => ({ categoryName: c.categoryName, score: c.score })) ??
        [];
      const { emotion, confidence } = classifyEmotion(bsList, pts);
      const geo = computeBeautyScore(pts, s0.beautyScore);
      if (confidence > 0.35 || emotion !== lastEmotionRef.current) {
        setEmotion(emotion, confidence);
        lastEmotionRef.current = emotion;
      }
      const tone = sampleSkinTone(source, pts, srcW, srcH);
      if (tone) setSkinTone(tone);
      setBeautyScore(geo);

      // ---- cloud (optional, unit-gated) ----
      const force = s0.reScoreTick !== lastReScoreTick.current;
      const cadenceMs = cadenceToMs(s0.cadence);
      const enoughUnits = unitsRemaining(s0.unitsUsed) >= MIN_UNITS_BUFFER;
      const autoDue =
        s0.cloudEnabled &&
        s0.apiConfigured &&
        !cloudBusyRef.current &&
        cadenceMs !== null &&
        now - lastCloudAtRef.current >= cadenceMs;
      const glowDue = (force || autoDue) && enoughUnits && !faceTooSmall(pts, srcW);
      const tonesForced = s0.tonesTick !== lastTonesTickRef.current;
      const tonesDue =
        (s0.cloudEnabled && s0.apiConfigured && !tonesDoneRef.current && enoughUnits && !faceTooSmall(pts, srcW)) ||
        (tonesForced && enoughUnits && !faceTooSmall(pts, srcW));
      if (tonesDue) lastTonesTickRef.current = s0.tonesTick;

      if (glowDue || tonesDue) {
        if (glowDue) {
          lastReScoreTick.current = s0.reScoreTick;
          lastCloudAtRef.current = now;
        }
        cloudBusyRef.current = true;
        try {
          if (glowDue) {
            const glow = await runCloudGlow(source, pts, srcW, srcH);
            if (glow !== null) {
              setGlowScore(glow);
              // blend: geometry 60% + YouCam glow 40%
              setBeautyScore(Math.round(geo * 0.6 + glow * 0.4));
            }
            setApiMode('youcam', true);
          }
          if (tonesDue) {
            const tones = await runCloudTones(source, pts, srcW, srcH);
            tonesDoneRef.current = true;
            if (tones.skinToneHex) setSkinTone(tones.skinToneHex);
            setApiMode('youcam', true);
          }
          setLastUpdate(Date.now());
        } catch (err) {
          console.warn('YouCam cloud score failed — keeping on-device score', err);
          setApiMode('youcam', false);
          setApiError(err instanceof Error ? err.message : String(err));
        } finally {
          cloudBusyRef.current = false;
        }
      }
    },
    [runCloudGlow, runCloudTones, setApiMode, setBeautyScore, setEmotion, setGlowScore, setSkinTone, setLastUpdate, setSkinAge]
  );

  // -------------------------------------------------------------------------
  // Shared result handler
  // -------------------------------------------------------------------------

  const handleResults = useCallback(
    (results: FaceLandmarkerResult, source: CanvasImageSource, srcW: number, srcH: number, mirror: boolean) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (!rendererRef.current) rendererRef.current = new OverlayRenderer();

      const { filter, emotion, showMesh, skinTone } = useStore.getState();
      const landmarks: { x: number; y: number; z: number }[] =
        results.faceLandmarks?.[0]?.map((l) => ({ x: l.x, y: l.y, z: l.z ?? 0 })) ?? [];

      rendererRef.current.draw(
        ctx,
        source,
        landmarks,
        { w: srcW, h: srcH },
        { w: canvas.width, h: canvas.height },
        mirror,
        { filter, emotion, showMesh, skinTone },
        performance.now()
      );

      // publish to the AI studio (used by makeup/aging/skin-report buttons)
      setFrameSnap({ source, w: srcW, h: srcH, pts: landmarks });

      if (landmarks.length >= 468) {
        void runScore(source, srcW, srcH, landmarks, results.faceBlendshapes);
      }
    },
    [runScore]
  );

  // -------------------------------------------------------------------------
  // LIVE camera pipeline
  // -------------------------------------------------------------------------

  const startLive = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const runId = ++runIdRef.current;
    setStatus('loading');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: CANVAS_W }, height: { ideal: CANVAS_H }, facingMode: 'user' },
      audio: false,
    });
    if (runId !== runIdRef.current || stopRef.current) {
      // Only release the stream if no newer run is actively using it.
      if (streamRef.current !== stream) stream.getTracks().forEach((t) => t.stop());
      return;
    }
    streamRef.current = stream;
    video.srcObject = stream;
    try {
      await video.play();
    } catch (err) {
      // play() aborts when cleanup (or StrictMode remount) swaps the source
      if (runId !== runIdRef.current || stopRef.current) return;
      throw err;
    }

    const landmarker = await getLandmarker('VIDEO');
    if (runId !== runIdRef.current || stopRef.current) return;

    setStatus('running');
    let fpsFrames = 0;
    let fpsAt = performance.now();

    const loop = async () => {
      if (stopRef.current) return;
      try {
        const results = await landmarker.detectForVideo(video, performance.now());
        const w = video.videoWidth || CANVAS_W;
        const h = video.videoHeight || CANVAS_H;
        handleResults(results, video, w, h, true);

        fpsFrames++;
        const t = performance.now();
        if (t - fpsAt >= 1000) {
          setFps(fpsFrames);
          fpsFrames = 0;
          fpsAt = t;
        }
      } catch (err) {
        console.warn('detectForVideo error', err);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [handleResults, setFps]);

  // -------------------------------------------------------------------------
  // DEMO reel pipeline (works without camera permissions)
  // -------------------------------------------------------------------------

  const startDemo = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const runId = ++runIdRef.current;
    setStatus('loading');
    const images = await Promise.all(DEMO_FACES.map(preloadImage));
    if (runId !== runIdRef.current || stopRef.current) return;

    const landmarker = await getLandmarker('IMAGE');
    if (runId !== runIdRef.current || stopRef.current) return;
    setStatus('running');

    const ctx = canvas.getContext('2d')!;
    let startAt = performance.now();
    let imgIdx = 0;
    let fpsFrames = 0;
    let fpsAt = performance.now();
    let lastDetect = 0;
    const DETECT_INTERVAL = 90; // ms — IMAGE-mode inference is synchronous

    const loop = () => {
      if (stopRef.current) return;
      const now = performance.now();
      const elapsed = now - startAt;

      // switch image after DEMO_IMAGE_MS
      if (elapsed >= DEMO_IMAGE_MS) {
        imgIdx = (imgIdx + 1) % images.length;
        startAt = now;
        rendererRef.current?.reset();
      }
      setDemoIndex(imgIdx);

      // Ken-Burns gentle zoom for a "live" feel
      const img = images[imgIdx];
      const prog = Math.min(1, elapsed / DEMO_IMAGE_MS);
      const zoom = 1.0 + 0.055 * prog;
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const baseScale = Math.max(CANVAS_W / iw, CANVAS_H / ih);
      const scale = baseScale * zoom;
      const dw = iw * scale;
      const dh = ih * scale;
      const dx = (CANVAS_W - dw) / 2 + Math.sin(prog * Math.PI * 2) * CANVAS_W * 0.01;
      const dy = (CANVAS_H - dh) / 2;
      ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
      ctx.drawImage(img, dx, dy, dw, dh);

      // IMAGE-mode detection on the canvas we just painted (throttled —
      // synchronous inference, so we don't need it at display rate).
      if (now - lastDetect >= DETECT_INTERVAL) {
        lastDetect = now;
        const results = landmarker.detect(ctx.canvas);
        handleResults(results, ctx.canvas, CANVAS_W, CANVAS_H, false);
      }

      fpsFrames++;
      const t = performance.now();
      if (t - fpsAt >= 1000) {
        setFps(fpsFrames);
        fpsFrames = 0;
        fpsAt = t;
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
  }, [handleResults, setFps]);

  // -------------------------------------------------------------------------
  // Boot / teardown
  // -------------------------------------------------------------------------

  useEffect(() => {
    stopRef.current = false;
    setStatus('loading');

    (async () => {
      try {
        if (mode === 'live') await startLive();
        else await startDemo();
      } catch (err) {
        // AbortError = interrupted by remount / source swap → not a real failure
        if (err instanceof DOMException && err.name === 'AbortError') return;
        console.error('Vision pipeline failed to start', err);
        setStatus('failed');
        onError(
          err instanceof DOMException && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Grant camera access or try the Demo Reel — no camera needed.'
            : `Could not start the vision pipeline: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    })();

    return () => {
      stopRef.current = true;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [mode, startLive, startDemo, onError]);

  // probe the backend once: does it hold a YouCam API key?
  useEffect(() => {
    let dead = false;
    apiHealth().then((ok) => {
      if (!dead) setApiConfigured(ok);
    });
    return () => {
      dead = true;
    };
  }, [setApiConfigured]);

  const { emotion, emotionConfidence, beautyScore, apiMode, apiHealthy, apiError, fps, skinTone, showMesh, glowScore } =
    useStore();

  return (
    <Box sx={{ position: 'relative', width: '100%', maxWidth: CANVAS_W, mx: 'auto' }}>
      {/* hidden video for live mode */}
      <video ref={videoRef} style={{ display: 'none' }} autoPlay muted playsInline />

      <Paper
        elevation={0}
        sx={{
          position: 'relative',
          borderRadius: 16,
          overflow: 'hidden',
          background: '#181715',
          aspectRatio: `${CANVAS_W} / ${CANVAS_H}`,
          boxShadow: '0 24px 70px rgba(20,20,19,0.45)',
          border: '1px solid rgba(250,249,245,0.1)',
        }}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          style={{ width: '100%', height: '100%', display: 'block' }}
          aria-label="Live AR preview with makeup overlay and particles"
        />

        {/* legibility vignette — content fades at the edges */}
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, transparent 22%, transparent 66%, rgba(0,0,0,0.55) 100%)',
          }}
        />

        {/* loading overlay */}
        {status !== 'running' && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1.5,
              background: 'rgba(10,10,12,0.82)',
              backdropFilter: 'blur(12px)',
              color: '#fff',
            }}
          >
            <CircularProgress color="secondary" size={40} />
            <Typography variant="body2">
              {status === 'failed' ? 'Pipeline failed' : 'Loading face-mesh AI…'}
            </Typography>
          </Box>
        )}

        {/* demo reel caption */}
        {mode === 'demo' && status === 'running' && (
          <Chip
            size="small"
            label={`Demo reel · sample ${demoIndex + 1}/${DEMO_FACES.length}`}
            sx={{
              position: 'absolute',
              top: 10,
              left: 10,
              background: 'rgba(28,28,30,0.6)',
              color: '#fff',
              backdropFilter: 'blur(16px) saturate(180%)',
              border: '1px solid rgba(255,255,255,0.14)',
            }}
          />
        )}

        {/* status chips */}
        <Box
          sx={{
            position: 'absolute',
            top: 10,
            right: 10,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.6,
            alignItems: 'flex-end',
          }}
        >
          <Chip
            size="small"
            icon={<AutoAwesomeIcon fontSize="small" />}
            label={
              apiMode === 'youcam'
                ? apiHealthy
                  ? 'YouCam Cloud'
                  : apiError && /credit/i.test(apiError)
                    ? 'Credits exhausted'
                    : 'YouCam (offline)'
                : 'On-device AI'
            }
            color={apiMode === 'youcam' && !apiHealthy && apiError && /credit/i.test(apiError) ? 'error' : 'default'}
            sx={{ background: 'rgba(0,0,0,0.55)', color: '#fff', backdropFilter: 'blur(4px)' }}
          />
          {skinTone && (
            <Chip
              size="small"
              label="skin tone detected"
              sx={{
                background: 'rgba(0,0,0,0.55)',
                color: '#fff',
                backdropFilter: 'blur(4px)',
                '& .MuiChip-label': { display: 'flex', alignItems: 'center', gap: 0.6 },
              }}
              icon={
                <Box
                  component="span"
                  sx={{ width: 12, height: 12, borderRadius: '50%', background: skinTone, border: '1px solid rgba(255,255,255,0.6)' }}
                />
              }
            />
          )}
          {fps > 0 && (
            <Chip
              size="small"
              label={`${fps} fps`}
              sx={{ background: 'rgba(0,0,0,0.55)', color: '#fff', backdropFilter: 'blur(4px)' }}
            />
          )}
        </Box>

        {/* bottom status bar: score + emotion */}
        <Box
          sx={{
            position: 'absolute',
            bottom: 12,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            gap: 2,
            alignItems: 'center',
            background: 'rgba(28,28,30,0.62)',
            borderRadius: 24,
            px: 2.4,
            py: 1.1,
            backdropFilter: 'blur(24px) saturate(180%)',
            border: '1px solid rgba(255,255,255,0.12)',
            boxShadow: '0 12px 40px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1)',
          }}
        >
          <ScoreGauge value={beautyScore} />
          {glowScore !== null && (
            <Chip
              size="small"
              label={`Glow ${glowScore}`}
              sx={{ background: 'rgba(100,210,255,0.16)', color: '#81d8ff', fontWeight: 650, border: '1px solid rgba(100,210,255,0.28)' }}
            />
          )}
          <Box sx={{ width: 1, height: 40, background: 'rgba(255,255,255,0.12)' }} />
          <EmotionBadge emotion={emotion} confidence={emotionConfidence} />
        </Box>

        {/* action buttons */}
        <Box
          sx={{
            position: 'absolute',
            bottom: 10,
            right: 10,
            display: 'flex',
            gap: 0.6,
          }}
        >
          <Tooltip title="Re-score now">
            <IconButton
              size="small"
              aria-label="Re-score now"
              onClick={() => useStore.getState().requestReScore()}
              className="pressable"
              sx={{
                width: 40,
                height: 40,
                background: 'rgba(28,28,30,0.62)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.14)',
                backdropFilter: 'blur(16px) saturate(180%)',
                '&:hover': { background: 'rgba(255,255,255,0.14)' },
              }}
            >
              <ReplayIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title={showMesh ? 'Hide face mesh' : 'Show face mesh'}>
            <IconButton
              size="small"
              aria-label="Toggle face mesh overlay"
              onClick={() => useStore.getState().toggleMesh()}
              className="pressable"
              sx={{
                width: 40,
                height: 40,
                background: 'rgba(28,28,30,0.62)',
                color: '#fff',
                border: '1px solid rgba(255,255,255,0.14)',
                backdropFilter: 'blur(16px) saturate(180%)',
                '&:hover': { background: 'rgba(255,255,255,0.14)' },
              }}
            >
              {showMesh ? <FaceRetouchingOffIcon fontSize="small" /> : <CameraswitchIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        </Box>
      </Paper>
    </Box>
  );
};
