import React from 'react';
import {
  Box,
  Chip,
  Paper,
  Slider,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { useStore } from '../store';

const LIP_SWATCHES = [
  { name: 'Rouge', hex: '#e11d48' },
  { name: 'Rose', hex: '#f472b6' },
  { name: 'Coral', hex: '#fb7185' },
  { name: 'Berry', hex: '#9d174d' },
  { name: 'Nude', hex: '#b45309' },
];

const TOGGLES = [
  { key: 'eyeshadow', label: 'Eyeshadow' },
  { key: 'blush', label: 'Blush' },
  { key: 'glow', label: 'Glow' },
  { key: 'particles', label: 'Particles' },
] as const;

/** AR filter controls: lip color, makeup toggles, lip opacity, mesh view. */
export const FilterPicker: React.FC = () => {
  const { filter, showMesh, setFilter, toggleMesh } = useStore();

  const activeToggles = TOGGLES.filter((t) => filter[t.key]).map((t) => t.key);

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
      <Typography variant="overline" sx={{ color: 'rgba(255,255,255,0.6)', letterSpacing: 1 }}>
        AR Filters
      </Typography>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.2, alignItems: 'center', mt: 0.8 }}>
        {/* lip color swatches */}
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }} role="radiogroup" aria-label="Lip color">
          {LIP_SWATCHES.map((s) => {
            const active = filter.lipColor.toUpperCase() === s.hex.toUpperCase();
            return (
              <Box
                key={s.name}
                role="radio"
                aria-checked={active}
                aria-label={`Lip color ${s.name}`}
                tabIndex={0}
                onClick={() => setFilter({ lipColor: s.hex })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setFilter({ lipColor: s.hex });
                  }
                }}
                sx={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  background: s.hex,
                  cursor: 'pointer',
                  border: active ? '3px solid #fff' : '3px solid transparent',
                  outline: active ? '2px solid rgba(255,255,255,0.4)' : 'none',
                  '&:hover': { transform: 'scale(1.1)' },
                  transition: 'transform 0.15s',
                }}
              />
            );
          })}
        </Box>

        <Box sx={{ width: 140 }}>
          <Slider
            size="small"
            min={0.15}
            max={1}
            step={0.05}
            value={filter.lipOpacity}
            onChange={(_, v) => setFilter({ lipOpacity: v as number })}
            aria-label="Lip tint opacity"
            sx={{ color: '#ec4899' }}
          />
        </Box>

        <ToggleButtonGroup
          size="small"
          value={activeToggles}
          onChange={(_, next: string[]) => {
            if (!next || next.length === 0) return;
            const patch: Record<string, boolean> = {};
            for (const t of TOGGLES) patch[t.key] = next.includes(t.key);
            setFilter(patch);
          }}
          aria-label="Makeup effects"
          sx={{ '& .MuiToggleButton-root': { color: '#fff', borderColor: 'rgba(255,255,255,0.2)' } }}
        >
          {TOGGLES.map((t) => (
            <ToggleButton key={t.key} value={t.key} aria-pressed={filter[t.key]}>
              {t.label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>

        <Chip
          label="Face mesh"
          onClick={toggleMesh}
          color={showMesh ? 'secondary' : 'default'}
          variant={showMesh ? 'filled' : 'outlined'}
          sx={showMesh ? {} : { color: '#fff', borderColor: 'rgba(255,255,255,0.3)' }}
        />
      </Box>
    </Paper>
  );
};
