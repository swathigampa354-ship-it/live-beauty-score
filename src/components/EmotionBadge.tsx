import React from 'react';
import { Box, LinearProgress, Typography } from '@mui/material';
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
    <Box
      sx={{ minWidth: 96, textAlign: 'left', color: '#fff' }}
      aria-label={`Current emotion: ${LABEL[emotion]}`}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
        <Typography variant="h5" component="span" aria-hidden="true">
          {EMOJI[emotion]}
        </Typography>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.1 }}>
          {LABEL[emotion]}
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, mt: 0.4 }}>
        <LinearProgress
          variant="determinate"
          value={Math.round(confidence * 100)}
          sx={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            background: 'rgba(255,255,255,0.18)',
            '& .MuiLinearProgress-bar': {
              borderRadius: 2,
              background: 'linear-gradient(90deg, #a855f7, #ec4899)',
            },
          }}
          aria-label={`Emotion confidence ${Math.round(confidence * 100)} percent`}
        />
        <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.7)' }}>
          {Math.round(confidence * 100)}%
        </Typography>
      </Box>
    </Box>
  );
};
