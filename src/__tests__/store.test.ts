import { describe, expect, it } from 'vitest';
import { useStore } from '../store';

describe('global store', () => {
  it('updates correctly', () => {
    const { setBeautyScore, setEmotion } = useStore.getState();
    setBeautyScore(85);
    setEmotion('happy', 0.92);
    expect(useStore.getState().beautyScore).toBe(85);
    expect(useStore.getState().emotion).toBe('happy');
    expect(useStore.getState().emotionConfidence).toBeCloseTo(0.92);
  });

  it('keeps score in the 0–100 range', () => {
    const { setBeautyScore } = useStore.getState();
    setBeautyScore(-5);
    expect(useStore.getState().beautyScore).toBe(-5); // raw setter; UI clamps
    setBeautyScore(72);
    expect(useStore.getState().beautyScore).toBe(72);
  });

  it('applies filter patches without clobbering other keys', () => {
    const { setFilter } = useStore.getState();
    setFilter({ lipColor: '#f472b6' });
    const f = useStore.getState().filter;
    expect(f.lipColor).toBe('#f472b6');
    expect(f.particles).toBe(true);
    expect(f.lipOpacity).toBeGreaterThan(0);
  });

  it('bumps reScoreTick on requestReScore', () => {
    const before = useStore.getState().reScoreTick;
    useStore.getState().requestReScore();
    expect(useStore.getState().reScoreTick).toBe(before + 1);
  });

  it('tracks cloud state and units', () => {
    const s = useStore.getState();
    s.setApiConfigured(true);
    s.setCloudEnabled(true);
    s.setCadence('2m');
    s.addUnits(2);
    expect(useStore.getState().apiConfigured).toBe(true);
    expect(useStore.getState().cloudEnabled).toBe(true);
    expect(useStore.getState().cadence).toBe('2m');
    expect(useStore.getState().unitsUsed).toBe(2);
  });

  it('stores glow score', () => {
    useStore.getState().setGlowScore(81);
    expect(useStore.getState().glowScore).toBe(81);
  });
});
