import { useCallback, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Container,
  CssBaseline,
  Snackbar,
  ThemeProvider,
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
    success: { main: '#30d158' },
    warning: { main: '#ffd60a' },
    error: { main: '#ff453a' },
    background: { default: '#0a0a0c', paper: '#1c1c1e' },
  },
  typography: {
    fontFamily:
      "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, system-ui, sans-serif",
    h4: { fontWeight: 750, letterSpacing: '-0.03em', lineHeight: 1.05 },
    h5: { fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.15 },
    h6: { fontWeight: 700, letterSpacing: '-0.02em' },
    subtitle1: { letterSpacing: '-0.01em' },
    body2: { letterSpacing: 0 },
    caption: { letterSpacing: '0.02em' },
    overline: { letterSpacing: '0.09em' },
  },
  shape: { borderRadius: 14 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          background:
            'radial-gradient(1100px 650px at 12% -8%, rgba(124,58,237,0.14) 0%, transparent 55%), radial-gradient(900px 550px at 108% 12%, rgba(236,72,153,0.1) 0%, transparent 50%), #0a0a0c',
          backgroundAttachment: 'fixed',
        },
      },
    },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600, borderRadius: 12 } } },
    MuiChip: { styleOverrides: { root: { borderRadius: 999 } } },
    MuiBackdrop: {
      styleOverrides: {
        root: {
          backgroundColor: 'rgba(0,0,0,0.5)',
          backdropFilter: 'blur(8px)',
          WebkitBackdropFilter: 'blur(8px)',
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          background: 'rgba(28,28,30,0.85)',
          backdropFilter: 'blur(40px) saturate(180%)',
          WebkitBackdropFilter: 'blur(40px) saturate(180%)',
          borderRadius: 28,
          border: '1px solid rgba(255,255,255,0.12)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.1)',
          color: '#fff',
          backgroundImage: 'none',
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

      {/* translucent material header — content scrolls under it */}
      <Box
        component="header"
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 1200,
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          background: 'rgba(10,10,12,0.62)',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
        }}
      >
        <Box sx={{ maxWidth: 900, mx: 'auto', px: { xs: 2, sm: 3 }, height: 56, display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <img src="/assets/logo.svg" alt="" style={{ height: 30, width: 30 }} />
          <Typography sx={{ flexGrow: 1, fontWeight: 700, fontSize: 17, letterSpacing: '-0.02em', color: '#fff' }}>
            Live‑Beauty‑Score
          </Typography>
          {running && (
            <>
              <button type="button" className="btn-glass pressable" style={{ padding: '7px 14px', fontSize: 12.5 }} onClick={goHome}>
                <ArrowBackIcon sx={{ fontSize: 14 }} /> Back
              </button>
              <button type="button" className="btn-primary pressable" style={{ padding: '7px 14px', fontSize: 12.5 }} onClick={share}>
                <ShareIcon sx={{ fontSize: 14 }} /> Share
              </button>
            </>
          )}
        </Box>
      </Box>

      <Container maxWidth="md" sx={{ py: { xs: 2, sm: 4 }, px: { xs: 1.5, sm: 3 } }}>
        {screen === 'home' ? (
          <StartScreen onStart={start} />
        ) : (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.2 }} className="animate-materialize">
            <Box sx={{ textAlign: 'center', px: 2 }}>
              <Typography variant="h5" gutterBottom sx={{ mb: 0.5 }}>
                {screen === 'live' ? 'Live AR mirror' : 'Demo reel'}
              </Typography>
              <Typography variant="body2" sx={{ color: 'rgba(235,235,245,0.5)' }}>
                {screen === 'live'
                  ? 'Smile for confetti, frown and it rains — your score updates in real time.'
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

      <Box component="footer" sx={{ textAlign: 'center', py: 3, color: 'rgba(235,235,245,0.4)' }}>
        <Typography variant="caption">
          Built for the YouCam API Hackathon · React + TypeScript + Mediapipe ·{' '}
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
