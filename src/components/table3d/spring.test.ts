import { describe, expect, it } from 'vitest';
import { createSpring, stepSpring } from './spring';

describe('stepSpring', () => {
  it('converges accurately to the target', () => {
    const s = createSpring(0);
    for (let i = 0; i < 120; i++) {
      stepSpring(s, 1, 220, 22, 1 / 60);
    }
    expect(s.value).toBe(1);
    expect(s.velocity).toBe(0);
  });

  it('overshoots target when underdamped', () => {
    const s = createSpring(0);
    let maxVal = 0;
    for (let i = 0; i < 80; i++) {
      maxVal = Math.max(maxVal, stepSpring(s, 1, 240, 14, 1 / 60));
    }
    expect(maxVal).toBeGreaterThan(1.05);
    expect(Math.abs(s.value - 1)).toBeLessThan(0.05);
  });

  it('clamps huge delta spikes safely (e.g. backgrounded browser tab)', () => {
    const s = createSpring(0);
    const val = stepSpring(s, 1, 240, 18, 10);
    expect(Number.isFinite(val)).toBe(true);
    expect(Math.abs(val)).toBeLessThan(2);
    expect(stepSpring(s, 1, 240, 18, -1)).toBe(val);
  });
});
