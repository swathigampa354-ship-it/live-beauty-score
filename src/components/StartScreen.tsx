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
  { icon: <AutoAwesomeIcon sx={{ fontSize: 15 }} />, label: 'Instant AR makeup that tracks your face' },
  { icon: <SpeedIcon sx={{ fontSize: 15 }} />, label: 'Live beauty score — updated in real time' },
  { icon: <EmojiEmotionsIcon sx={{ fontSize: 15 }} />, label: 'Emotion-aware effects — confetti when you smile' },
  { icon: <LockIcon sx={{ fontSize: 15 }} />, label: 'On-device vision — your video never leaves the browser' },
];

/**
 * Apple-style hero: display typography with tight negative tracking,
 * staggered rise-in, a soft glow behind the logo, a white primary pill and
 * a translucent secondary pill.
 */
export const StartScreen: React.FC<Props> = ({ onStart }) => (
  <Box sx={{ textAlign: 'center', pt: { xs: 5, sm: 9 }, pb: { xs: 4, sm: 7 }, px: 2, maxWidth: 620, mx: 'auto' }}>
    {/* logo + soft glow */}
    <Box className="animate-rise" sx={{ position: 'relative', width: 84, height: 84, mx: 'auto', mb: 2.5 }}>
      <Box
        sx={{
          position: 'absolute',
          inset: -40,
          background:
            'radial-gradient(circle, rgba(168,85,247,0.35), rgba(236,72,153,0.18) 55%, transparent 75%)',
          filter: 'blur(18px)',
        }}
      />
      <img src="/assets/logo.svg" alt="Live-Beauty-Score logo" style={{ position: 'relative', width: 84, height: 84 }} />
    </Box>

    <Typography
      component="h1"
      className="animate-rise"
      sx={{
        fontSize: { xs: '2.15rem', sm: '3rem' },
        fontWeight: 750,
        letterSpacing: '-0.035em',
        lineHeight: 1.04,
        background: 'linear-gradient(180deg, #fff 55%, rgba(235,235,245,0.72))',
        WebkitBackgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
      }}
    >
      Live‑Beauty‑Score
    </Typography>

    <Typography
      className="animate-rise"
      sx={{ mt: 1.3, color: 'rgba(235,235,245,0.62)', fontSize: { xs: 15, sm: 17 }, letterSpacing: '-0.01em', animationDelay: '60ms' }}
    >
      Instant AR makeup · real-time beauty scoring
      <Box component="span" sx={{ display: 'block', mt: 0.4, fontSize: '0.86em', color: 'rgba(235,235,245,0.4)' }}>
        Powered by Mediapipe on-device vision + YouCam Skin AI
      </Box>
    </Typography>

    <Box
      component="ul"
      sx={{
        listStyle: 'none',
        p: 0,
        m: '30px auto 34px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        alignItems: 'center',
        maxWidth: 360,
      }}
    >
      {FEATURES.map((f, i) => (
        <Box component="li" key={f.label} className="animate-rise" sx={{ display: 'flex', alignItems: 'center', gap: 10, animationDelay: `${120 + i * 50}ms` }}>
          <Box
            sx={{
              width: 28,
              height: 28,
              borderRadius: 9,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              background: 'rgba(255,255,255,0.1)',
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            {f.icon}
          </Box>
          <Typography sx={{ fontSize: 13.5, color: 'rgba(235,235,245,0.78)', letterSpacing: '-0.005em' }}>{f.label}</Typography>
        </Box>
      ))}
    </Box>

    <Box className="animate-rise" sx={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', animationDelay: '320ms' }}>
      <button type="button" className="btn-primary pressable" onClick={() => onStart('live')}>
        <VideocamIcon sx={{ fontSize: 18 }} /> Start Live Camera
      </button>
      <button type="button" className="btn-glass pressable" onClick={() => onStart('demo')}>
        <MovieIcon sx={{ fontSize: 18 }} /> Watch Demo Reel
      </button>
    </Box>

    <Box className="animate-rise" sx={{ mt: 3.2, display: 'flex', gap: 0.9, justifyContent: 'center', flexWrap: 'wrap', animationDelay: '380ms' }}>
      <Chip size="small" variant="outlined" label="YouCam Skin AI: analysis + try-on" sx={{ color: 'rgba(235,235,245,0.55)', borderColor: 'rgba(255,255,255,0.16)', fontSize: 11 }} />
      <Chip size="small" variant="outlined" label="30–60 fps face mesh" sx={{ color: 'rgba(235,235,245,0.55)', borderColor: 'rgba(255,255,255,0.16)', fontSize: 11 }} />
      <Chip size="small" variant="outlined" label="Works on phone & laptop" sx={{ color: 'rgba(235,235,245,0.55)', borderColor: 'rgba(255,255,255,0.16)', fontSize: 11 }} />
    </Box>

    <Typography className="animate-rise" variant="caption" sx={{ display: 'block', mt: 2.6, color: 'rgba(235,235,245,0.36)', animationDelay: '430ms' }}>
      No camera? The <strong style={{ color: 'rgba(235,235,245,0.6)' }}>Demo Reel</strong> runs sample faces through the full pipeline.
    </Typography>
  </Box>
);
