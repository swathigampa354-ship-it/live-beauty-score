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
    mode: 'light',
    primary: { main: '#a9583e' }, // AA-safe terracotta (5.06:1 on white)
    secondary: { main: '#5db8a6' },
    success: { main: '#5db872' },
    warning: { main: '#d4a017' },
    error: { main: '#c64545' },
    background: { default: '#faf9f5', paper: '#efe9de' },
    text: { primary: '#141413', secondary: '#3d3d3a' },
  },
  typography: {
    fontFamily:
      "'Inter', 'Styrene B', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    // editorial serif display headings (Copernicus → web serif stack)
    h4: { fontFamily: "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif", fontWeight: 400, letterSpacing: '-0.02em', lineHeight: 1.1 },
    h5: { fontFamily: "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif", fontWeight: 400, letterSpacing: '-0.015em', lineHeight: 1.15 },
    h6: { fontFamily: "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif", fontWeight: 400, letterSpacing: '-0.01em', lineHeight: 1.2 },
    subtitle1: { letterSpacing: 0 },
    body2: { letterSpacing: 0 },
    caption: { letterSpacing: '0.02em' },
    overline: { letterSpacing: '0.12em', fontWeight: 600 },
  },
  shape: { borderRadius: 8 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          background:
            'radial-gradient(900px 520px at 10% -6%, rgba(169,88,62,0.09) 0%, transparent 55%), radial-gradient(800px 480px at 108% 8%, rgba(232,165,90,0.07) 0%, transparent 50%), #faf9f5',
          backgroundAttachment: 'fixed',
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: 'none' },
        // tinted, warm elevation shadows (no flat black)
        elevation1: { boxShadow: '0 1px 2px rgba(169,88,62,0.08), 0 4px 16px rgba(169,88,62,0.08)' },
        elevation2: { boxShadow: '0 2px 4px rgba(169,88,62,0.08), 0 12px 32px rgba(169,88,62,0.12)' },
      },
    },
    MuiButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 500, borderRadius: 8 } } },
    MuiChip: { styleOverrides: { root: { borderRadius: 999 } } },
    MuiBackdrop: {
      styleOverrides: {
        root: {
          backgroundColor: 'rgba(20,20,19,0.4)',
          backdropFilter: 'blur(6px)',
          WebkitBackdropFilter: 'blur(6px)',
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          background: '#181715', // dark product surface — results pop
          borderRadius: 20,
          border: '1px solid rgba(250,249,245,0.12)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.45)',
          color: '#faf9f5',
          backgroundImage: 'none',
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: { background: '#181715', color: '#faf9f5', fontSize: 12, borderRadius: 8 },
        arrow: { color: '#181715' },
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

      {/* cream translucent header */}
      <Box
        component="header"
        sx={{
          position: 'sticky',
          top: 0,
          zIndex: 1200,
          backdropFilter: 'blur(20px) saturate(160%)',
          WebkitBackdropFilter: 'blur(20px) saturate(160%)',
          background: 'rgba(250,249,245,0.82)',
          borderBottom: '1px solid var(--hairline)',
        }}
      >
        <Box sx={{ maxWidth: 900, mx: 'auto', px: { xs: 2, sm: 3 }, height: 56, display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <img src={`${import.meta.env.BASE_URL}assets/logo.svg`} alt="" style={{ height: 30, width: 30 }} />
          <Typography sx={{ flexGrow: 1, fontWeight: 600, fontSize: 17, letterSpacing: '-0.01em', color: 'var(--ink)' }}>
            Live‑Beauty‑Score
          </Typography>
          {running && (
            <>
              <button type="button" className="btn-secondary pressable" style={{ padding: '7px 14px', fontSize: 13 }} onClick={goHome}>
                <ArrowBackIcon sx={{ fontSize: 14 }} /> Back
              </button>
              <button type="button" className="btn-primary pressable" style={{ padding: '7px 14px', fontSize: 13 }} onClick={share}>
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
              <Typography variant="body2" sx={{ color: 'var(--muted)' }}>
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

      {/* dark footer band — closes the page with product chrome */}
      <Box component="footer" sx={{ textAlign: 'center', py: 4, mt: 4, background: '#181715', color: 'rgba(160,157,150,0.9)' }}>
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
