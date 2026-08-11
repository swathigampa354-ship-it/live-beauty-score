import { Box, Chip, Paper, Switch, Typography } from '@mui/material';
import CloudIcon from '@mui/icons-material/Cloud';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import BoltIcon from '@mui/icons-material/Bolt';
import ColorLensIcon from '@mui/icons-material/ColorLens';
import { useStore } from '../store';
import { TOTAL_UNITS, UNIT_COST, unitsRemaining } from '../utils/youcam';
import type { CloudCadence } from '../store';

const CADENCE: Array<{ value: CloudCadence; label: string }> = [
  { value: 'manual', label: 'Manual' },
  { value: '2m', label: 'Every 2 min' },
  { value: '10m', label: 'Every 10 min' },
];

/**
 * YouCam Cloud controls — unit-conserving (real costs verified):
 *   Glow 9u · Tones 20u · errors free.
 * Apple-style: iOS switch, segmented cadence, frosted glass card.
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
    requestTones,
  } = useStore();

  const remaining = unitsRemaining(unitsUsed);
  const pct = Math.min(100, Math.round((unitsUsed / TOTAL_UNITS) * 100));
  const glowCost = UNIT_COST['skin-analysis'] ?? 9;
  const toneCost = UNIT_COST['skin-tone-analysis'] ?? 20;

  return (
    <Paper elevation={0} className="glass" sx={{ p: 2.2, borderRadius: 22, background: 'transparent' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="overline" sx={{ color: 'rgba(235,235,245,0.5)', letterSpacing: '0.09em', fontSize: 10.5 }}>
          YouCam Cloud
        </Typography>

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
          {apiConfigured ? (
            <Chip
              size="small"
              icon={<CloudIcon fontSize="small" />}
              label={`${remaining} / ${TOTAL_UNITS} units left`}
              color={remaining < 100 ? 'error' : remaining < 300 ? 'warning' : 'success'}
              variant="outlined"
              sx={{ fontWeight: 600, borderColor: 'rgba(255,255,255,0.2)' }}
            />
          ) : (
            <Chip
              size="small"
              icon={<CloudOffIcon fontSize="small" />}
              label="API key not configured"
              variant="outlined"
              sx={{ color: 'rgba(235,235,245,0.6)', borderColor: 'rgba(255,255,255,0.2)' }}
            />
          )}
          {glowScore !== null && (
            <Chip size="small" label={`Glow ${glowScore}`} sx={{ background: 'rgba(100,210,255,0.16)', color: '#81d8ff', fontWeight: 650, border: '1px solid rgba(100,210,255,0.25)' }} />
          )}
          {skinAge !== null && (
            <Chip size="small" label={`Skin age ${skinAge}`} sx={{ background: 'rgba(48,209,88,0.14)', color: '#7deea0', fontWeight: 650, border: '1px solid rgba(48,209,88,0.25)' }} />
          )}
        </Box>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 1.2, flexWrap: 'wrap' }}>
        <Switch
          checked={cloudEnabled}
          disabled={!apiConfigured || remaining < 29}
          onChange={(e) => setCloudEnabled(e.target.checked)}
          inputProps={{ 'aria-label': 'Enable YouCam cloud scoring' }}
        />
        <Typography sx={{ fontSize: 13, color: apiConfigured ? 'rgba(235,235,245,0.82)' : 'rgba(235,235,245,0.45)' }}>
          {!apiConfigured
            ? 'Add YOUCAM_API_KEY on the server (Vercel env or .env) to unlock cloud scoring.'
            : remaining < 29
              ? 'Not enough units left for a cloud score (needs 29).'
              : cloudEnabled
                ? `Cloud scoring on · Glow ${glowCost}u · Tones ${toneCost}u per success (errors are free)`
                : 'Cloud scoring off — on-device scoring is free and always on.'}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.3, mt: 1.6, flexWrap: 'wrap' }}>
        {/* segmented cadence */}
        <Box
          role="group"
          aria-label="Cloud scoring cadence"
          sx={{ display: 'inline-flex', p: 0.4, borderRadius: 999, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.1)', gap: 0.2 }}
        >
          {CADENCE.map((c) => {
            const on = cloudEnabled && cadence === c.value;
            return (
              <Box
                key={c.value}
                role="button"
                tabIndex={0}
                aria-pressed={on}
                onClick={() => cloudEnabled && setCadence(c.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    cloudEnabled && setCadence(c.value);
                  }
                }}
                sx={{
                  px: 1.5,
                  py: 0.7,
                  borderRadius: 999,
                  cursor: cloudEnabled ? 'pointer' : 'default',
                  userSelect: 'none',
                  fontSize: 12,
                  fontWeight: 650,
                  letterSpacing: '-0.005em',
                  color: on ? '#0a0a0c' : cloudEnabled ? 'rgba(235,235,245,0.65)' : 'rgba(235,235,245,0.3)',
                  background: on ? '#fff' : 'transparent',
                  boxShadow: on ? '0 1px 4px rgba(0,0,0,0.35)' : 'none',
                  transition: 'background 220ms cubic-bezier(0.21,1.02,0.73,1), color 180ms ease',
                }}
              >
                {c.label}
              </Box>
            );
          })}
        </Box>

        <button
          type="button"
          className="btn-primary pressable"
          style={{ padding: '9px 18px', fontSize: 13 }}
          disabled={!apiConfigured || !cloudEnabled || remaining < glowCost}
          onClick={() => requestReScore()}
        >
          <BoltIcon sx={{ fontSize: 15 }} /> Glow score ({glowCost}u)
        </button>

        <button
          type="button"
          className="btn-glass pressable"
          style={{ padding: '9px 18px', fontSize: 13 }}
          disabled={!apiConfigured || !cloudEnabled || remaining < toneCost}
          onClick={() => requestTones()}
        >
          <ColorLensIcon sx={{ fontSize: 15 }} /> Analyze tones ({toneCost}u)
        </button>

        <Typography variant="caption" sx={{ color: 'rgba(235,235,245,0.4)' }}>
          Auto cadence runs Glow only · Tones once per session · {pct}% of grant used
        </Typography>
      </Box>
    </Paper>
  );
};
