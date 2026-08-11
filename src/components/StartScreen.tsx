import React from 'react';
import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import MovieIcon from '@mui/icons-material/Movie';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SpeedIcon from '@mui/icons-material/Speed';
import LockIcon from '@mui/icons-material/Lock';
import type { LiveMode } from './FaceMesh';

interface Props {
  onStart: (mode: LiveMode) => void;
}

const FEATURES = [
  { icon: <AutoAwesomeIcon fontSize="small" />, label: 'Instant AR makeup that tracks your face' },
  { icon: <SpeedIcon fontSize="small" />, label: 'Live beauty score (0–100) updated every 2 s' },
  { icon: <LockIcon fontSize="small" />, label: 'On-device vision — your video never leaves the browser' },
];

/** Landing screen with a choice between the live camera and the demo reel. */
export const StartScreen: React.FC<Props> = ({ onStart }) => (
  <Paper
    elevation={0}
    sx={{
      p: { xs: 3, sm: 5 },
      borderRadius: 4,
      textAlign: 'center',
      background: 'linear-gradient(160deg, rgba(124,58,237,0.18), rgba(236,72,153,0.12))',
      border: '1px solid rgba(255,255,255,0.12)',
      backdropFilter: 'blur(10px)',
    }}
  >
    <Box sx={{ mb: 2 }}>
      <img src="/assets/logo.svg" alt="Live-Beauty-Score logo" style={{ width: 88, height: 88 }} />
    </Box>

    <Typography variant="h4" sx={{ fontWeight: 800, letterSpacing: '-0.02em' }} gutterBottom>
      Live‑Beauty‑Score
    </Typography>
    <Typography variant="subtitle1" sx={{ color: 'rgba(255,255,255,0.75)', mb: 3 }}>
      Instant AR makeup + emotion‑aware beauty scoring
      <Box component="span" sx={{ display: 'block', mt: 0.5, opacity: 0.6 }}>
        Powered by Mediapipe (on‑device) · YouCam Cloud API
      </Box>
    </Typography>

    <Stack spacing={1.2} sx={{ alignItems: 'center', mb: 3 }}>
      {FEATURES.map((f) => (
        <Box key={f.label} sx={{ display: 'flex', alignItems: 'center', gap: 1.2, color: 'rgba(255,255,255,0.85)' }}>
          <Box sx={{ color: '#ec4899', display: 'flex' }}>{f.icon}</Box>
          <Typography variant="body2">{f.label}</Typography>
        </Box>
      ))}
    </Stack>

    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'center' }}>
      <Button
        variant="contained"
        size="large"
        startIcon={<VideocamIcon />}
        onClick={() => onStart('live')}
        sx={{
          borderRadius: 3,
          px: 3.5,
          background: 'linear-gradient(90deg, #7c3aed, #ec4899)',
          '&:hover': { background: 'linear-gradient(90deg, #6d28d9, #db2777)' },
        }}
      >
        Start Live Camera
      </Button>
      <Button
        variant="outlined"
        size="large"
        startIcon={<MovieIcon />}
        onClick={() => onStart('demo')}
        sx={{ borderRadius: 3, px: 3.5, borderColor: 'rgba(255,255,255,0.35)', color: '#fff' }}
      >
        Watch Demo Reel
      </Button>
    </Stack>

    <Box sx={{ mt: 3, display: 'flex', gap: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
      <Chip size="small" variant="outlined" label="YouCam Skin AI: skin-analysis + skin-tone-analysis" sx={{ color: 'rgba(255,255,255,0.7)', borderColor: 'rgba(255,255,255,0.25)' }} />
      <Chip size="small" variant="outlined" label="30–60 fps face mesh" sx={{ color: 'rgba(255,255,255,0.7)', borderColor: 'rgba(255,255,255,0.25)' }} />
      <Chip size="small" variant="outlined" label="Works on phone & laptop" sx={{ color: 'rgba(255,255,255,0.7)', borderColor: 'rgba(255,255,255,0.25)' }} />
    </Box>

    <Typography variant="caption" sx={{ display: 'block', mt: 3, color: 'rgba(255,255,255,0.5)' }}>
      Tip: no camera? The <strong>Demo Reel</strong> plays sample faces through the full pipeline.
    </Typography>
  </Paper>
);
