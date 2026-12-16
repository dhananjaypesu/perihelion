import { describe, expect, it } from 'vitest';
import { TAU, angleBetween, approach, clamp, signedAngle, wrapAngle } from '../src/core/math';
import { createRng, int, range } from '../src/core/rng';

describe('angles', () => {
  it('wraps into [0, TAU)', () => {
    expect(wrapAngle(-0.5)).toBeCloseTo(TAU - 0.5);
    expect(wrapAngle(TAU + 1)).toBeCloseTo(1);
    expect(wrapAngle(0)).toBe(0);
  });

  it('measures the short way round', () => {
    expect(angleBetween(0.1, TAU - 0.1)).toBeCloseTo(0.2);
    expect(angleBetween(0, Math.PI)).toBeCloseTo(Math.PI);
  });

  it('gives a signed difference', () => {
    expect(signedAngle(0, 0.3)).toBeCloseTo(0.3);
    expect(signedAngle(0.3, 0)).toBeCloseTo(-0.3);
    expect(signedAngle(TAU - 0.1, 0.1)).toBeCloseTo(0.2);
  });
});

describe('helpers', () => {
  it('approach never overshoots', () => {
    expect(approach(0, 10, 3)).toBe(3);
    expect(approach(9, 10, 3)).toBe(10);
    expect(approach(10, 0, 4)).toBe(6);
  });

  it('clamps', () => {
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(2, 0, 3)).toBe(2);
  });
});

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });

  it('stays in range', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const v = range(rng, 2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThan(5);
      const n = int(rng, 0, 3);
      expect(Number.isInteger(n) && n >= 0 && n <= 3).toBe(true);
    }
  });
});
