import { useCallback, useState } from 'react';
import {
  Alert,
  AppBar,
  Box,
  Button,
  Container,
  CssBaseline,
  Snackbar,
  ThemeProvider,
  Toolbar,
  Typography,
  createTheme,
} from '@mui/material';
import ShareIcon from '@mui/icons-material/Share';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

import { FaceMeshComponent, LiveMode } from './components/FaceMesh';
import { StartScreen } from './components/StartScreen';
import { FilterPicker } from './components/FilterPicker';
import { CloudPanel } from './components/CloudPanel';
import { AIStudioPanel } from './components/AIStudioPanel';
import { useStore } from './store';

const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#a855f7' },
    secondary: { main: '#ec4899' },
    background: { default: '#0d0818', paper: '#1a1030' },
  },
  typography: {
    fontFamily:
      "'Inter', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          background:
            'radial-gradient(1200px 700px at 15% -10%, #2a1452 0%, transparent 55%), radial-gradient(1000px 600px at 110% 15%, #3b0f33 0%, transparent 50%), #0d0818',
        },
      },
    },
  },
});

type Screen = 'home' | 'live' | 'demo';

export default function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const start = useCallback((mode: LiveMode) => {
    setError(null);
    useStore.getState().reset();
    setScreen(mode);
  }, []);

  const goHome = useCallback(() => setScreen('home'), []);

  const handleError = useCallback((message: string) => setError(message), []);

  const share = useCallback(async () => {
    const { beautyScore, emotion } = useStore.getState();
    const text = `My Live-Beauty-Score: ${beautyScore}/100 · feeling ${emotion} ✨`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Live-Beauty-Score', text, url: location.href });
      } else {
        await navigator.clipboard.writeText(`${text} — ${location.href}`);
        setShareOpen(true);
      }
    } catch {
      /* user cancelled */
    }
  }, []);

  const running = screen !== 'home';

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AppBar position="sticky" elevation={0} sx={{ background: 'rgba(13,8,24,0.85)', backdropFilter: 'blur(10px)' }}>
        <Toolbar sx={{ gap: 1 }}>
          <img src="/assets/logo.svg" alt="" style={{ height: 34, width: 34 }} />
          <Typography variant="h6" component="div" sx={{ fontWeight: 800, flexGrow: 1 }}>
            Live‑Beauty‑Score
          </Typography>
          {running && (
            <>
              <Button size="small" startIcon={<ArrowBackIcon />} onClick={goHome} sx={{ color: 'rgba(255,255,255,0.8)' }}>
                Back
              </Button>
              <Button
                size="small"
                variant="contained"
                startIcon={<ShareIcon />}
                onClick={share}
                sx={{ borderRadius: 3, background: 'linear-gradient(90deg, #7c3aed, #ec4899)' }}
              >
                Share
              </Button>
            </>
          )}
        </Toolbar>
      </AppBar>

      <Container maxWidth="md" sx={{ py: { xs: 2, sm: 4 } }}>
        {screen === 'home' ? (
          <StartScreen onStart={start} />
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Box sx={{ textAlign: 'center' }}>
              <Typography variant="h5" sx={{ fontWeight: 700 }} gutterBottom>
                {screen === 'live' ? 'Live AR mirror' : 'Demo reel'}
              </Typography>
              <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.6)' }}>
                {screen === 'live'
                  ? 'Smile for confetti, frown and it rains — your score updates every 2 seconds.'
                  : 'Sample faces run through the full pipeline — no camera needed.'}
              </Typography>
            </Box>

            <FaceMeshComponent mode={screen} onError={handleError} />

            <FilterPicker />
            <CloudPanel />
            <AIStudioPanel />
          </Box>
        )}
      </Container>

      <Box component="footer" sx={{ textAlign: 'center', py: 3, color: 'rgba(255,255,255,0.45)' }}>
        <Typography variant="caption">
          Built for the YouCam API Hackathon · React + TypeScript + Mediapipe + MUI ·{' '}
          <FooterStatus />
        </Typography>
      </Box>

      <Snackbar
        open={shareOpen}
        autoHideDuration={3000}
        onClose={() => setShareOpen(false)}
        message="Link + score copied to clipboard ✨"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
      <Snackbar
        open={Boolean(error)}
        autoHideDuration={8000}
        onClose={() => setError(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="warning" variant="filled" onClose={() => setError(null)} action={
          <Button color="inherit" size="small" onClick={() => start('demo')}>
            Try demo reel
          </Button>
        }>
          {error}
        </Alert>
      </Snackbar>
    </ThemeProvider>
  );
}

/** Footer status: reflects the backend health probe result. */
function FooterStatus() {
  const { apiConfigured, cloudEnabled, unitsUsed } = useStore();
  if (!apiConfigured) return <span>On-device AI mode (add <strong>YOUCAM_API_KEY</strong> on the server to enable YouCam Cloud)</span>;
  if (cloudEnabled) return <span>YouCam Cloud mode · ~{unitsUsed} units used</span>;
  return <span>YouCam Cloud ready — enable it in the panel below the camera</span>;
}
