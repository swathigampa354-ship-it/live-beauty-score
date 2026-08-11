import { useEffect, useRef, useState } from 'react';
import { Box, Typography } from '@mui/material';

interface Props {
  value: number;
  label?: string;
  color?: string;
}

function colorFor(value: number): string {
  if (value >= 80) return '#4ade80';
  if (value >= 65) return '#fbbf24';
  return '#fb7185';
}

/** Animated circular score gauge with color coding. */
export const ScoreGauge: React.FC<Props> = ({ value, label = 'Beauty Score', color }) => {
  const [display, setDisplay] = useState(0);
  const prevRef = useRef(0);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = to;
    if (from === to) return;
    const start = performance.now();
    const dur = 700;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(from + (to - from) * eased));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const arcColor = color ?? colorFor(display);

  return (
    <Box
      role="meter"
      aria-valuenow={display}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${label} ${display} out of 100`}
      sx={{ position: 'relative', display: 'inline-flex', flexShrink: 0 }}
    >
      <Box
        sx={{
          position: 'relative',
          width: 86,
          height: 86,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* track */}
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            background: 'rgba(255,255,255,0.12)',
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px))',
            WebkitMask:
              'radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px))',
          }}
        />
        {/* value arc */}
        <Box
          sx={{
            position: 'absolute',
            inset: 0,
            borderRadius: '50%',
            background: `conic-gradient(${arcColor} ${display * 3.6}deg, rgba(255,255,255,0.12) 0deg)`,
            mask: 'radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px))',
            WebkitMask:
              'radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px))',
            transition: 'background 0.3s',
          }}
        />
        <Box sx={{ textAlign: 'center', lineHeight: 1 }}>
          <Typography variant="h5" sx={{ fontWeight: 800, color: '#fff' }}>
            {display}
          </Typography>
          <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.75)', display: 'block' }}>
            {label}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
};
