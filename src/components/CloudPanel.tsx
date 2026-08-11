import { Box, Button, Chip, Paper, Switch, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import CloudIcon from '@mui/icons-material/Cloud';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import BoltIcon from '@mui/icons-material/Bolt';
import ColorLensIcon from '@mui/icons-material/ColorLens';
import { useStore } from '../store';
import { TOTAL_UNITS, UNIT_COST, unitsRemaining } from '../utils/youcam';

/**
 * YouCam Cloud controls — unit-conserving by design (real costs verified):
 *   Glow (skin-analysis, 4 concerns) → 9 units per successful task
 *   Tones (skin-tone-analysis)       → 20 units per successful task
 * 1,000-unit grant ⇒ ~110 full cloud scores, so everything is opt-in and
 * the UI always shows the cost before you spend.
 */
export const CloudPanel: React.FC = () => {
  const {
    apiConfigured,
    cloudEnabled,
    cadence,
    unitsUsed,
    glowScore,
    skinAge,
    setCloudEnabled,
    setCadence,
    requestReScore,
  } = useStore();

  const remaining = unitsRemaining(unitsUsed);
  const pct = Math.min(100, Math.round((unitsUsed / TOTAL_UNITS) * 100));
  const glowCost = UNIT_COST['skin-analysis'] ?? 9;
  const toneCost = UNIT_COST['skin-tone-analysis'] ?? 20;

  return (
    <Paper
      elevation={2}
      sx={{
        p: 2,
        borderRadius: 3,
        background: 'rgba(255,255,255,0.06)',
        border: '1px solid rgba(255,255,255,0.1)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="overline" sx={{ color: 'rgba(255,255,255,0.6)', letterSpacing: 1 }}>
          YouCam Cloud
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {apiConfigured ? (
            <Chip
              size="small"
              icon={<CloudIcon fontSize="small" />}
              label={`${remaining} / ${TOTAL_UNITS} units left`}
              color={remaining < 100 ? 'error' : remaining < 300 ? 'warning' : 'success'}
              variant="outlined"
            />
          ) : (
            <Chip
              size="small"
              icon={<CloudOffIcon fontSize="small" />}
              label="API key not configured"
              variant="outlined"
              sx={{ color: 'rgba(255,255,255,0.6)', borderColor: 'rgba(255,255,255,0.25)' }}
            />
          )}
          {glowScore !== null && (
            <Chip size="small" label={`Glow ${glowScore}`} sx={{ background: 'rgba(56,189,248,0.2)', color: '#7dd3fc' }} />
          )}
          {skinAge !== null && (
            <Chip size="small" label={`Skin age ${skinAge}`} sx={{ background: 'rgba(74,222,128,0.15)', color: '#86efac' }} />
          )}
        </Box>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 1, flexWrap: 'wrap' }}>
        <Switch
          checked={cloudEnabled}
          disabled={!apiConfigured || remaining < 29}
          onChange={(e) => setCloudEnabled(e.target.checked)}
          inputProps={{ 'aria-label': 'Enable YouCam cloud scoring' }}
          sx={{ '& .MuiSwitch-switchBase.Mui-checked': { color: '#7c3aed' } }}
        />
        <Typography variant="body2" sx={{ color: apiConfigured ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.45)' }}>
          {!apiConfigured
            ? 'Add YOUCAM_API_KEY on the server (Vercel env or .env) to unlock cloud scoring.'
            : remaining < 29
              ? 'Not enough units left for a cloud score (needs 29).'
              : cloudEnabled
                ? `Cloud scoring on · Glow ${glowCost}u · Tones ${toneCost}u per success (errors are free)`
                : 'Cloud scoring off — on-device scoring is free and always on.'}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 1.5, flexWrap: 'wrap' }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={cloudEnabled ? cadence : undefined}
          disabled={!cloudEnabled}
          onChange={(_, next: 'manual' | '2m' | '10m' | null) => {
            if (next) setCadence(next);
          }}
          aria-label="Cloud scoring cadence"
          sx={{ '& .MuiToggleButton-root': { color: '#fff', borderColor: 'rgba(255,255,255,0.2)' } }}
        >
          <ToggleButton value="manual" aria-label="Manual scoring only">
            Manual
          </ToggleButton>
          <ToggleButton value="2m" aria-label="Score every 2 minutes">
            Every 2 min
          </ToggleButton>
          <ToggleButton value="10m" aria-label="Score every 10 minutes">
            Every 10 min
          </ToggleButton>
        </ToggleButtonGroup>

        <Button
          size="small"
          variant="contained"
          startIcon={<BoltIcon />}
          disabled={!apiConfigured || !cloudEnabled || remaining < glowCost}
          onClick={() => requestReScore()}
          sx={{ borderRadius: 3, background: 'linear-gradient(90deg, #7c3aed, #ec4899)' }}
        >
          Glow score ({glowCost}u)
        </Button>

        <Button
          size="small"
          variant="outlined"
          startIcon={<ColorLensIcon />}
          disabled={!apiConfigured || !cloudEnabled || remaining < toneCost}
          onClick={() => useStore.getState().requestTones()}
          sx={{ borderRadius: 3, borderColor: 'rgba(255,255,255,0.3)', color: '#fff' }}
        >
          Analyze tones ({toneCost}u)
        </Button>

        <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.45)' }}>
          Auto cadence runs Glow only · Tones run once per session · {pct}% of grant used
        </Typography>
      </Box>
    </Paper>
  );
};
