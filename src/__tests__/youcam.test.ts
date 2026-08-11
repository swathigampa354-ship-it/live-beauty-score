import { describe, expect, it } from 'vitest';
import {
  cadenceToMs,
  glowFromSkinAnalysis,
  parseSkinAnalysisResult,
  parseSkinToneResult,
} from '../utils/youcamParsers';

// Fixtures captured from REAL live API responses (Aug 2026, hackathon key)
const REAL_TONE = {
  status: 200,
  data: {
    error: null,
    results: {
      color: {
        eye_color: '#241711',
        eye_color_name: 'Brown',
        lip_color: '#cc7f71',
        eyebrow_color: '#805d47',
        skin_color: '#997152',
      },
      face_quality: { has_face: true, area: 'good', frontal: 'good', lighting: 'good', faceangle: 'good' },
    },
    task_status: 'success',
  },
};

const REAL_SKIN = {
  status: 200,
  data: {
    error: null,
    results: {
      output: [
        { ui_score: 62, mask_urls: ['https://…pore.png'], raw_score: 37.997, type: 'pore', url: null },
        { ui_score: 81, mask_urls: ['https://…radiance.png'], raw_score: 81.067, type: 'radiance', url: null },
        { ui_score: 84, mask_urls: ['https://…texture.png'], raw_score: 87.875, type: 'texture', url: null },
        { ui_score: 78, mask_urls: ['https://…firmness.png'], raw_score: 74.776, type: 'firmness', url: null },
        { score: 76.25, type: 'all', url: null },
        { score: 38, type: 'skin_age', url: null },
        { mask_urls: ['https://…resize.jpg'], type: 'resize_image', url: null },
      ],
    },
    task_status: 'success',
  },
};

describe('parseSkinToneResult (real response)', () => {
  it('extracts skin_color hex', () => {
    const r = parseSkinToneResult(REAL_TONE);
    expect(r.skinToneHex).toBe('#997152');
  });

  it('collects all color hexes keyed by field name', () => {
    const r = parseSkinToneResult(REAL_TONE);
    expect(r.colors.skin_color).toBe('#997152');
    expect(r.colors.eye_color).toBe('#241711');
    expect(r.colors.lip_color).toBe('#CC7F71');
  });

  it('keeps human-readable names', () => {
    const r = parseSkinToneResult(REAL_TONE);
    expect(r.names.eye_color_name).toBe('Brown');
  });

  it('returns null tone when nothing matches', () => {
    expect(parseSkinToneResult({ foo: 42 }).skinToneHex).toBeNull();
  });
});

describe('parseSkinAnalysisResult (real response)', () => {
  it('maps output[] type → ui_score', () => {
    const r = parseSkinAnalysisResult(REAL_SKIN);
    expect(r.scores.pore).toBe(62);
    expect(r.scores.texture).toBe(84);
    expect(r.scores.firmness).toBe(78);
    expect(r.scores.radiance).toBe(81);
  });

  it('keeps items with mask URLs', () => {
    const r = parseSkinAnalysisResult(REAL_SKIN);
    expect(r.items).toHaveLength(4);
    expect(r.items[0].type).toBe('pore');
    expect(r.items[0].maskUrls[0]).toContain('https://');
    expect(r.items[0].rawScore).toBeCloseTo(37.997);
  });

  it('extracts the overall "all" score and skin age', () => {
    const r = parseSkinAnalysisResult(REAL_SKIN);
    expect(r.all).toBeCloseTo(76.25);
    expect(r.skinAge).toBe(38);
    // resize_image is not a concern
    expect(r.scores.resize_image).toBeUndefined();
  });

  it('computes glow from the overall "all" score when present', () => {
    const glow = glowFromSkinAnalysis(parseSkinAnalysisResult(REAL_SKIN));
    expect(glow).toBe(76);
  });

  it('handles error responses gracefully', () => {
    const r = parseSkinAnalysisResult({ status: 200, data: { error: 'error_src_face_too_small', results: null, task_status: 'error' } });
    expect(r.scores).toEqual({});
    expect(r.all).toBeNull();
    expect(glowFromSkinAnalysis(r)).toBeNull();
  });

  it('handles garbage gracefully', () => {
    const r = parseSkinAnalysisResult(null);
    expect(r.all).toBeNull();
    expect(Object.keys(r.scores)).toHaveLength(0);
  });
});

describe('cadenceToMs', () => {
  it('maps cadences', () => {
    expect(cadenceToMs('2m')).toBe(120_000);
    expect(cadenceToMs('10m')).toBe(600_000);
    expect(cadenceToMs('manual')).toBeNull();
  });
});
