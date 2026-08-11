import { Box, Chip, Paper, Slider, Typography } from '@mui/material';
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

type ToggleKey = (typeof TOGGLES)[number]['key'];

/** AR filter controls — Apple-style: swatches with spring selection,
 * an iOS segmented control, a frosted glass card. */
export const FilterPicker: React.FC = () => {
  const { filter, showMesh, setFilter, toggleMesh } = useStore();

  const toggle = (key: ToggleKey) => {
    setFilter({ [key]: !filter[key] } as Partial<typeof filter>);
  };

  return (
    <Paper elevation={0} className="glass" sx={{ p: 2.2, borderRadius: 22, background: 'transparent' }}>
      <Typography variant="overline" sx={{ color: 'rgba(235,235,245,0.5)', letterSpacing: '0.09em', fontSize: 10.5 }}>
        AR Filters
      </Typography>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.4, mt: 1.2, flexWrap: 'wrap' }}>
        {/* lip color swatches */}
        <Box sx={{ display: 'flex', gap: 0.9, alignItems: 'center' }} role="radiogroup" aria-label="Lip color">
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
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: s.hex,
                  cursor: 'pointer',
                  border: active ? '2.5px solid #fff' : '2.5px solid rgba(255,255,255,0.25)',
                  outline: active ? '3px solid rgba(255,255,255,0.22)' : 'none',
                  transform: active ? 'scale(1.08)' : 'scale(1)',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.35)',
                  transition:
                    'transform 220ms cubic-bezier(0.34,1.56,0.64,1), border-color 150ms ease, outline-color 150ms ease',
                }}
              />
            );
          })}
        </Box>

        {/* lip opacity */}
        <Box sx={{ width: 130, mx: 1 }}>
          <Slider size="small" min={0.15} max={1} step={0.05} value={filter.lipOpacity} onChange={(_, v) => setFilter({ lipOpacity: v as number })} aria-label="Lip tint opacity" />
        </Box>

        <Chip
          label="Face mesh"
          onClick={toggleMesh}
          color={showMesh ? 'secondary' : 'default'}
          variant={showMesh ? 'filled' : 'outlined'}
          sx={
            showMesh
              ? { background: 'rgba(236,72,153,0.85)', color: '#fff', fontWeight: 600, border: 'none' }
              : { color: 'rgba(235,235,245,0.7)', borderColor: 'rgba(255,255,255,0.22)' }
          }
        />
      </Box>

      {/* segmented control (iOS style) */}
      <Box
        role="group"
        aria-label="Makeup effects"
        sx={{
          display: 'inline-flex',
          mt: 1.6,
          p: 0.4,
          borderRadius: 999,
          background: 'rgba(255,255,255,0.08)',
          border: '1px solid rgba(255,255,255,0.1)',
          gap: 0.2,
        }}
      >
        {TOGGLES.map((t) => {
          const on = filter[t.key];
          return (
            <Box
              key={t.key}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              onClick={() => toggle(t.key)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggle(t.key);
                }
              }}
              sx={{
                px: 1.7,
                py: 0.75,
                borderRadius: 999,
                cursor: 'pointer',
                userSelect: 'none',
                fontSize: 12.5,
                fontWeight: 650,
                letterSpacing: '-0.005em',
                color: on ? '#0a0a0c' : 'rgba(235,235,245,0.65)',
                background: on ? '#fff' : 'transparent',
                boxShadow: on ? '0 1px 4px rgba(0,0,0,0.35)' : 'none',
                transition: 'background 220ms cubic-bezier(0.21,1.02,0.73,1), color 180ms ease',
              }}
            >
              {t.label}
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
};
