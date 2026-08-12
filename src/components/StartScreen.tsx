import { Box, Chip, Typography } from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import MovieIcon from '@mui/icons-material/Movie';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SpeedIcon from '@mui/icons-material/Speed';
import LockIcon from '@mui/icons-material/Lock';
import EmojiEmotionsIcon from '@mui/icons-material/EmojiEmotions';
import type { LiveMode } from './FaceMesh';

interface Props {
  onStart: (mode: LiveMode) => void;
}

const FEATURES = [
  { icon: <AutoAwesomeIcon sx={{ fontSize: 16 }} />, label: 'Instant AR makeup that tracks your face' },
  { icon: <SpeedIcon sx={{ fontSize: 16 }} />, label: 'Live beauty score — updated in real time' },
  { icon: <EmojiEmotionsIcon sx={{ fontSize: 16 }} />, label: 'Emotion-aware effects — confetti when you smile' },
  { icon: <LockIcon sx={{ fontSize: 16 }} />, label: 'On-device vision — your video never leaves the browser' },
];

/**
 * Warm-canvas editorial hero (Claude playbook):
 * serif display headline with negative tracking, coral primary CTA,
 * cream feature tiles, badge-pill chips, dark footer of page reserved
 * for product chrome (the camera).
 */
export const StartScreen: React.FC<Props> = ({ onStart }) => (
  <Box sx={{ textAlign: 'center', pt: { xs: 5, sm: 8 }, pb: { xs: 4, sm: 6 }, px: 2, maxWidth: 640, mx: 'auto' }}>
    {/* logo */}
    <Box className="animate-rise" sx={{ width: 72, height: 72, mx: 'auto', mb: 2 }}>
      <img src={`${import.meta.env.BASE_URL}assets/logo.svg`} alt="Live-Beauty-Score logo" style={{ width: 72, height: 72 }} />
    </Box>

    <Typography
      component="h1"
      className="animate-rise"
      sx={{
        fontFamily: "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif",
        fontSize: { xs: '2.4rem', sm: '3.4rem' },
        fontWeight: 400,
        letterSpacing: '-0.02em',
        lineHeight: 1.05,
        color: 'var(--ink)',
      }}
    >
      Live‑Beauty‑Score
    </Typography>

    <Typography
      className="animate-rise"
      sx={{ mt: 1.2, color: 'var(--muted)', fontSize: { xs: 15, sm: 17 }, animationDelay: '60ms' }}
    >
      Instant AR makeup · real-time beauty scoring
      <Box component="span" sx={{ display: 'block', mt: 0.3, fontSize: '0.85em', color: 'var(--muted-soft)' }}>
        Powered by Mediapipe on-device vision + YouCam Skin AI
      </Box>
    </Typography>

    <Box
      component="ul"
      sx={{
        listStyle: 'none',
        p: 0,
        m: '28px auto 32px',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
        gap: 10,
        maxWidth: 460,
        textAlign: 'left',
      }}
    >
      {FEATURES.map((f, i) => (
        <Box
          component="li"
          key={f.label}
          className="animate-rise card-cream"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            px: 1.4,
            py: 1.2,
            borderRadius: 2,
            animationDelay: `${120 + i * 50}ms`,
          }}
        >
          <Box
            sx={{
              width: 30,
              height: 30,
              borderRadius: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--primary)',
              background: 'rgba(204,120,92,0.12)',
              flexShrink: 0,
            }}
          >
            {f.icon}
          </Box>
          <Typography sx={{ fontSize: 13, color: 'var(--body)', lineHeight: 1.4 }}>{f.label}</Typography>
        </Box>
      ))}
    </Box>

    <Box className="animate-rise" sx={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', animationDelay: '320ms' }}>
      <button type="button" className="btn-primary pressable" onClick={() => onStart('live')}>
        <VideocamIcon sx={{ fontSize: 17 }} /> Start Live Camera
      </button>
      <button type="button" className="btn-secondary pressable" onClick={() => onStart('demo')}>
        <MovieIcon sx={{ fontSize: 17 }} /> Watch Demo Reel
      </button>
    </Box>

    <Box className="animate-rise" sx={{ mt: 3, display: 'flex', gap: 0.9, justifyContent: 'center', flexWrap: 'wrap', animationDelay: '380ms' }}>
      <Chip size="small" label="YouCam Skin AI: analysis + try-on" sx={{ color: 'var(--muted)', borderColor: 'var(--hairline)', fontSize: 11, background: 'var(--surface-card)' }} />
      <Chip size="small" label="30–60 fps face mesh" sx={{ color: 'var(--muted)', borderColor: 'var(--hairline)', fontSize: 11, background: 'var(--surface-card)' }} />
      <Chip size="small" label="Works on phone & laptop" sx={{ color: 'var(--muted)', borderColor: 'var(--hairline)', fontSize: 11, background: 'var(--surface-card)' }} />
    </Box>

    <Typography className="animate-rise" variant="caption" sx={{ display: 'block', mt: 2.4, color: 'var(--muted-soft)', animationDelay: '430ms' }}>
      No camera? The <strong style={{ color: 'var(--body)' }}>Demo Reel</strong> runs sample faces through the full pipeline.
    </Typography>
  </Box>
);
