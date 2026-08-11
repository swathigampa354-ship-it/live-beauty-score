import { Box, Typography } from '@mui/material';
import type { EmotionLabel } from '../types/youcam';

const EMOJI: Record<EmotionLabel, string> = {
  happy: '😄',
  sad: '😢',
  angry: '😠',
  surprised: '😲',
  neutral: '😌',
  fearful: '😨',
  disgust: '🤢',
};

const LABEL: Record<EmotionLabel, string> = {
  happy: 'Happy',
  sad: 'Sad',
  angry: 'Angry',
  surprised: 'Surprised',
  neutral: 'Chill',
  fearful: 'Fearful',
  disgust: 'Disgust',
};

interface Props {
  emotion: EmotionLabel;
  confidence?: number;
}

export const EmotionBadge: React.FC<Props> = ({ emotion, confidence = 0 }) => {
  return (
    <Box sx={{ minWidth: 92, textAlign: 'left', color: '#fff' }} aria-label={`Current emotion: ${LABEL[emotion]}`}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.9 }}>
        {/* key={emotion} replays the spring pop on every emotion change */}
        <Typography
          key={emotion}
          component="span"
          className="animate-pop"
          sx={{ fontSize: 28, lineHeight: 1 }}
          aria-hidden="true"
        >
          {EMOJI[emotion]}
        </Typography>
        <Typography sx={{ fontSize: 15, fontWeight: 650, letterSpacing: '-0.01em', lineHeight: 1.15 }}>
          {LABEL[emotion]}
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.7, mt: 0.7 }}>
        <Box
          sx={{
            flex: 1,
            height: 3,
            borderRadius: 2,
            background: 'rgba(255,255,255,0.16)',
            overflow: 'hidden',
          }}
        >
          <Box
            sx={{
              height: '100%',
              width: `${Math.round(confidence * 100)}%`,
              borderRadius: 2,
              background: 'linear-gradient(90deg, #a855f7, #ec4899)',
              transition: 'width 500ms cubic-bezier(0.21,1.02,0.73,1)',
            }}
          />
        </Box>
        <Typography sx={{ fontSize: 9.5, fontWeight: 600, color: 'rgba(235,235,245,0.5)', fontVariantNumeric: 'tabular-nums' }}>
          {Math.round(confidence * 100)}%
        </Typography>
      </Box>
    </Box>
  );
};
