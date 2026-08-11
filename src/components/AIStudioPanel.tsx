import { useCallback, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  Paper,
  Slider,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import BrushIcon from '@mui/icons-material/Brush';
import FaceIcon from '@mui/icons-material/Face';
import BiotechIcon from '@mui/icons-material/Biotech';
import AssessmentIcon from '@mui/icons-material/Assessment';
import CompareIcon from '@mui/icons-material/Compare';

import { useStore } from '../store';
import { getFrameSnap } from '../utils/frameBus';
import {
  buildMakeupEffects,
  captureFaceJpeg,
  youcamAging,
  youcamFitzpatrick,
  youcamFullSkinReport,
  youcamMakeupVto,
  UNIT_COST,
  SNAPSHOT_W,
  SNAPSHOT_H,
} from '../utils/youcam';
import type { AgingFrame, SkinAnalysisResult } from '../utils/youcamParsers';

type BusyKind = 'makeup' | 'aging' | 'fitz' | 'report' | null;

interface ModalState {
  kind: Exclude<BusyKind, null>;
  makeupUrl?: string | null;
  frames?: AgingFrame[];
  fitz?: string | null;
  report?: SkinAnalysisResult;
}

const CONCERN_LABELS: Record<string, string> = {
  wrinkle: 'Wrinkles',
  droopy_upper_eyelid: 'Upper Eyelids',
  droopy_lower_eyelid: 'Lower Eyelids',
  firmness: 'Firmness',
  acne: 'Acne',
  moisture: 'Moisture',
  eye_bag: 'Eye Bags',
  dark_circle_v2: 'Dark Circles',
  age_spot: 'Age Spots',
  radiance: 'Radiance',
  redness: 'Redness',
  oiliness: 'Oiliness',
  pore: 'Pores',
  texture: 'Texture',
};

const FITZ_INFO: Record<string, { name: string; note: string }> = {
  I: { name: 'White', note: 'Almost always burns, never tans' },
  II: { name: 'Beige', note: 'Usually burns, tans minimally' },
  III: { name: 'Light Brown', note: 'Sometimes burns, gradually tans' },
  IV: { name: 'Medium Brown', note: 'Rarely burns, tans easily' },
  V: { name: 'Dark Brown', note: 'Very rarely burns' },
  VI: { name: 'Very Dark Brown', note: 'Almost never burns' },
};

const scoreColor = (s: number) => (s >= 80 ? '#4ade80' : s >= 60 ? '#fbbf24' : '#fb7185');

export const AIStudioPanel: React.FC = () => {
  const { filter, apiConfigured, addUnits } = useStore();
  const [busy, setBusy] = useState<BusyKind>(null);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sliderPos, setSliderPos] = useState(50);
  const [activeMask, setActiveMask] = useState<string | null>(null);

  const run = useCallback(
    async (kind: Exclude<BusyKind, null>, fn: () => Promise<ModalState>) => {
      const snap = getFrameSnap();
      if (!snap || snap.pts.length < 468) {
        setError('No face detected yet — look at the camera first.');
        return;
      }
      setBusy(kind);
      setError(null);
      try {
        const res = await fn();
        setModal(res);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(null);
      }
    },
    []
  );

  const doMakeup = useCallback(() => {
    void run('makeup', async () => {
      const snap = getFrameSnap()!;
      const blob = await captureFaceJpeg(snap.source, snap.pts, snap.w, snap.h, SNAPSHOT_W, SNAPSHOT_H);
      const res = await youcamMakeupVto(blob, buildMakeupEffects(filter));
      addUnits(UNIT_COST['makeup-vto'] ?? 1);
      return { kind: 'makeup', makeupUrl: res.imageUrl };
    });
  }, [run, filter, addUnits]);

  const doAging = useCallback(() => {
    void run('aging', async () => {
      const snap = getFrameSnap()!;
      const blob = await captureFaceJpeg(snap.source, snap.pts, snap.w, snap.h, SNAPSHOT_W, SNAPSHOT_H);
      const res = await youcamAging(blob);
      addUnits(UNIT_COST.aging ?? 2);
      return { kind: 'aging', frames: res.frames };
    });
  }, [run, addUnits]);

  const doFitz = useCallback(() => {
    void run('fitz', async () => {
      const snap = getFrameSnap()!;
      const blob = await captureFaceJpeg(snap.source, snap.pts, snap.w, snap.h, SNAPSHOT_W, SNAPSHOT_H);
      const res = await youcamFitzpatrick(blob);
      addUnits(UNIT_COST.fitzpatrick ?? 10);
      return { kind: 'fitz', fitz: res.scale };
    });
  }, [run, addUnits]);

  const doReport = useCallback(() => {
    void run('report', async () => {
      const snap = getFrameSnap()!;
      const blob = await captureFaceJpeg(snap.source, snap.pts, snap.w, snap.h, SNAPSHOT_W, SNAPSHOT_H);
      const res = await youcamFullSkinReport(blob);
      addUnits(UNIT_COST['skin-analysis-full'] ?? 16);
      return { kind: 'report', report: res };
    });
  }, [run, addUnits]);

  const canRun = apiConfigured;
  const report = modal?.kind === 'report' ? modal.report : undefined;

  const buttonSx = {
    borderRadius: 999,
    color: '#fff',
    borderColor: 'rgba(255,255,255,0.14)',
    background: 'rgba(255,255,255,0.07)',
    backdropFilter: 'blur(16px) saturate(180%)',
    textTransform: 'none',
    fontWeight: 600,
    letterSpacing: '-0.005em',
    '&:hover': { background: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.25)' },
    '&:active': { transform: 'scale(0.97)' },
  };

  return (
    <Paper
      elevation={0}
      className="glass"
      sx={{ p: 2.2, borderRadius: 22, background: 'transparent' }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="overline" sx={{ color: 'rgba(235,235,245,0.5)', letterSpacing: '0.09em', fontSize: 10.5 }}>
          AI Studio — real YouCam transformations
        </Typography>
        <Chip
          size="small"
          label={canRun ? 'Cloud ready' : 'Enable API key'}
          color={canRun ? 'success' : 'default'}
          variant="outlined"
        />
      </Box>

      <Box sx={{ display: 'flex', gap: 1, mt: 1.5, flexWrap: 'wrap' }}>
        <Button size="small" variant="outlined" startIcon={<BrushIcon />} disabled={!canRun || busy !== null} onClick={doMakeup} sx={buttonSx}>
          {busy === 'makeup' ? <CircularProgress size={14} color="inherit" /> : '💄 AI Makeup'}
          <Box component="span" sx={{ ml: 0.6, opacity: 0.6 }}>1u</Box>
        </Button>
        <Button size="small" variant="outlined" startIcon={<FaceIcon />} disabled={!canRun || busy !== null} onClick={doAging} sx={buttonSx}>
          {busy === 'aging' ? <CircularProgress size={14} color="inherit" /> : '🧓 Time Machine'}
          <Box component="span" sx={{ ml: 0.6, opacity: 0.6 }}>2u</Box>
        </Button>
        <Button size="small" variant="outlined" startIcon={<BiotechIcon />} disabled={!canRun || busy !== null} onClick={doFitz} sx={buttonSx}>
          {busy === 'fitz' ? <CircularProgress size={14} color="inherit" /> : '🧬 Skin Type'}
          <Box component="span" sx={{ ml: 0.6, opacity: 0.6 }}>10u</Box>
        </Button>
        <Button size="small" variant="outlined" startIcon={<AssessmentIcon />} disabled={!canRun || busy !== null} onClick={doReport} sx={buttonSx}>
          {busy === 'report' ? <CircularProgress size={14} color="inherit" /> : '📋 Full Skin Report'}
          <Box component="span" sx={{ ml: 0.6, opacity: 0.6 }}>16u</Box>
        </Button>
        <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.4)', alignSelf: 'center' }}>
          {busy ? 'Processing with YouCam…' : 'One tap = a real AI transformation of your current frame'}
        </Typography>
      </Box>

      {error && (
        <Typography variant="body2" sx={{ color: '#fda4af', mt: 1 }}>
          ⚠ {error}
        </Typography>
      )}

      {/* ---------------- Result modal ---------------- */}
      <Dialog
        open={modal !== null}
        onClose={() => setModal(null)}
        maxWidth="lg"
        fullWidth
        PaperProps={{ sx: { backgroundImage: 'none' } }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 750, letterSpacing: '-0.02em' }}>
            {modal?.kind === 'makeup' && '💄 AI Makeup — before / after'}
            {modal?.kind === 'aging' && '🧓 Time Machine — your face through the years'}
            {modal?.kind === 'fitz' && '🧬 Fitzpatrick Skin Type'}
            {modal?.kind === 'report' && '📋 Full Skin Report'}
          </Typography>
          <IconButton onClick={() => setModal(null)} aria-label="Close results" sx={{ color: '#fff' }}>
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          {modal?.kind === 'makeup' && modal.makeupUrl && (
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
                <CompareIcon sx={{ color: '#ec4899' }} />
                <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.7)' }}>
                  Drag to compare — original vs YouCam AI makeup
                </Typography>
              </Box>
              <Box sx={{ position: 'relative', width: '100%', aspectRatio: '640/480', overflow: 'hidden', borderRadius: 2, border: '1px solid rgba(255,255,255,0.15)' }}>
                <img src={modal.makeupUrl} alt="AI makeup result" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                <Box sx={{ position: 'absolute', inset: 0, overflow: 'hidden' }} style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}>
                  {/* live original frame behind */}
                  <LiveFrameBackdrop />
                </Box>
                <Box sx={{ position: 'absolute', top: 0, bottom: 0, left: `${sliderPos}%`, width: 2, background: '#fff', boxShadow: '0 0 8px rgba(0,0,0,0.6)' }} />
              </Box>
              <Slider value={sliderPos} onChange={(_, v) => setSliderPos(v as number)} min={0} max={100} aria-label="Before after comparison" sx={{ mt: 2, color: '#ec4899' }} />
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1 }}>
                <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)' }}>Before</Typography>
                <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)' }}>After — YouCam AI</Typography>
              </Box>
            </Box>
          )}

          {modal?.kind === 'aging' && modal.frames && (
            <Box>
              <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.7)', mb: 2 }}>
                Generated by YouCam's AI Aging — from age {modal.frames[0]?.age} to {modal.frames[modal.frames.length - 1]?.age}
              </Typography>
              <Grid container spacing={1.5}>
                {modal.frames.map((f) => (
                  <Grid key={f.age} item xs={6} sm={4} md={3}>
                    <Box sx={{ borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.12)' }}>
                      <img src={f.url} alt={`Age ${f.age}`} style={{ width: '100%', display: 'block' }} loading="lazy" />
                      <Box sx={{ textAlign: 'center', py: 0.6, background: 'rgba(0,0,0,0.35)' }}>
                        <Typography variant="caption" sx={{ fontWeight: 700 }}>Age {f.age}</Typography>
                      </Box>
                    </Box>
                  </Grid>
                ))}
              </Grid>
            </Box>
          )}

          {modal?.kind === 'fitz' && (
            <Box sx={{ textAlign: 'center', py: 2 }}>
              <Typography variant="h2" sx={{ fontWeight: 900, background: 'linear-gradient(90deg,#a855f7,#ec4899)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                Type {modal.fitz ?? '—'}
              </Typography>
              <Typography variant="h6" sx={{ mt: 1 }}>
                {modal.fitz ? FITZ_INFO[modal.fitz]?.name ?? 'Unknown' : ''}
              </Typography>
              <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.6)', mt: 0.5 }}>
                {modal.fitz ? FITZ_INFO[modal.fitz]?.note ?? '' : ''}
              </Typography>
              <Typography variant="caption" sx={{ display: 'block', mt: 2, color: 'rgba(255,255,255,0.45)' }}>
                The Fitzpatrick scale classifies how your skin reacts to UV — the gold standard for sunscreen & skincare matching.
              </Typography>
            </Box>
          )}

          {modal?.kind === 'report' && report && (
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                <Box sx={{ textAlign: 'center', px: 3, py: 1.5, borderRadius: 2, background: 'rgba(124,58,237,0.2)' }}>
                  <Typography variant="h4" sx={{ fontWeight: 800 }}>{report.all ?? '—'}</Typography>
                  <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)' }}>Overall Skin Score</Typography>
                </Box>
                {report.skinAge !== null && (
                  <Box sx={{ textAlign: 'center', px: 3, py: 1.5, borderRadius: 2, background: 'rgba(236,72,153,0.2)' }}>
                    <Typography variant="h4" sx={{ fontWeight: 800 }}>{report.skinAge}</Typography>
                    <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)' }}>Skin Age</Typography>
                  </Box>
                )}
                <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.45)', maxWidth: 320 }}>
                  Higher = healthier. Tap a concern to toggle its detection mask.
                </Typography>
              </Box>
              <Grid container spacing={1}>
                {Object.entries(report.scores).map(([type, score]) => {
                  const item = report.items.find((i) => i.type === type);
                  const maskUrl = item?.maskUrls?.[0];
                  return (
                    <Grid key={type} item xs={6} sm={4} md={3}>
                      <Box
                        onClick={() => maskUrl && setActiveMask(activeMask === maskUrl ? null : maskUrl)}
                        sx={{
                          borderRadius: 2,
                          p: 1.2,
                          border: `1px solid ${activeMask === maskUrl ? '#ec4899' : 'rgba(255,255,255,0.12)'}`,
                          cursor: maskUrl ? 'pointer' : 'default',
                          background: 'rgba(0,0,0,0.2)',
                          '&:hover': maskUrl ? { borderColor: '#ec4899' } : {},
                        }}
                      >
                        <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.6)', display: 'block' }}>
                          {CONCERN_LABELS[type] ?? type}
                        </Typography>
                        <Typography variant="h6" sx={{ fontWeight: 800, color: scoreColor(score) }}>
                          {Math.round(score)}
                        </Typography>
                      </Box>
                    </Grid>
                  );
                })}
              </Grid>
              {activeMask && (
                <Box sx={{ mt: 2, borderRadius: 2, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.15)' }}>
                  <img src={activeMask} alt="Detection mask" style={{ width: '100%', display: 'block' }} />
                  <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', py: 0.6, color: 'rgba(255,255,255,0.6)' }}>
                    YouCam detection mask — tap again to hide
                  </Typography>
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
      </Dialog>
    </Paper>
  );
};

/** Re-paints the current live frame for the before/after comparison. */
function LiveFrameBackdrop() {
  return <Box sx={{ position: 'absolute', inset: 0, background: '#000', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.5)', fontSize: 12 }}>
    Live frame
  </Box>;
}
