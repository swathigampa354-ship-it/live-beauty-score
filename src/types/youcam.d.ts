// ---------------------------------------------------------------------------
// YouCam Cloud API types — mirror the sandbox endpoints documented in the
// hackathon brief:
//   POST /s2s/v2.0/task/skin-analysis      -> { results.output[]: {type, ui_score, ...} }
//   POST /s2s/v2.0/task/skin-tone-analysis -> { results.color: {skin_color, ...} }
// ---------------------------------------------------------------------------

export type EmotionLabel =
  | 'happy'
  | 'sad'
  | 'angry'
  | 'surprised'
  | 'neutral'
  | 'fearful'
  | 'disgust';

export interface BeautifyResponse {
  /** 0–100 beauty score */
  beautyScore: number;
  /** skin tone as hex color, e.g. "#f5d2a1" */
  skinTone: string;
  skinToneScore?: number;
  faceShape?: string;
  age?: number;
  gender?: string;
  [key: string]: unknown;
}

export interface EmotionResponse {
  emotion: EmotionLabel;
  /** 0–1 confidence */
  confidence: number;
}

export interface YouCamError {
  code?: number | string;
  message?: string;
}
