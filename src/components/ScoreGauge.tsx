import { Box, Typography } from '@mui/material';
import { useSpring } from '../utils/spring';

interface Props {
  value: number;
  label?: string;
  color?: string;
  size?: number;
}

function colorFor(value: number): string {
  if (value >= 80) return '#5db872'; // Claude success
  if (value >= 65) return '#d4a017'; // Claude warning
  return '#c64545'; // Claude error
}

/**
 * Apple-watch-style spring ring gauge:
 *  - the arc follows the value through a spring (interruptible, velocity-aware)
 *  - the numeral animates on the same spring so they never desync
 *  - color-coded like iOS labels
 */
export const ScoreGauge: React.FC<Props> = ({ value, label = 'Beauty Score', color, size = 78 }) => {
  const animated = useSpring(value, { stiffness: 200, damping: 26 });
  const display = Math.round(animated);
  const arc = color ?? colorFor(display);

  const R = 34;
  const C = 2 * Math.PI * R;
  const offset = C * (1 - Math.max(0, Math.min(1, animated / 100)));

  return (
    <Box
      role="meter"
      aria-valuenow={display}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${label} ${display} out of 100`}
      sx={{ position: 'relative', display: 'inline-flex', flexShrink: 0, width: size, height: size }}
    >
      <svg viewBox="0 0 76 76" width={size} height={size} style={{ position: 'absolute', inset: 0 }}>
        {/* track */}
        <circle cx="38" cy="38" r={R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="7" />
        {/* value arc — spring-driven */}
        <circle
          cx="38"
          cy="38"
          r={R}
          fill="none"
          stroke={arc}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={offset}
          transform="rotate(-90 38 38)"
          style={{ transition: 'stroke 300ms ease' }}
        />
      </svg>
      <Box
        sx={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          lineHeight: 1,
        }}
      >
        <Typography
          sx={{
            fontSize: 21,
            fontWeight: 700,
            letterSpacing: '-0.03em',
            fontVariantNumeric: 'tabular-nums',
            color: '#fff',
          }}
        >
          {display}
        </Typography>
        <Typography
          sx={{
            mt: 0.4,
            fontSize: 8,
            fontWeight: 650,
            letterSpacing: '0.07em',
            textTransform: 'uppercase',
            color: 'rgba(235,235,245,0.5)',
          }}
        >
          {label}
        </Typography>
      </Box>
    </Box>
  );
};
