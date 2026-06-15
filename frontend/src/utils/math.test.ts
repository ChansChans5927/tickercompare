import { describe, it, expect } from 'vitest';
import { calculateCorrelation } from './math';

describe('calculateCorrelation', () => {
  it('should return 1 for perfect positive correlation', () => {
    const X = [1, 2, 3, 4, 5];
    const Y = [2, 4, 6, 8, 10];
    expect(calculateCorrelation(X, Y)).toBeCloseTo(1.0, 5);
  });

  it('should return -1 for perfect negative correlation', () => {
    const X = [1, 2, 3, 4, 5];
    const Y = [-2, -4, -6, -8, -10];
    expect(calculateCorrelation(X, Y)).toBeCloseTo(-1.0, 5);
  });

  it('should return 0 for empty arrays', () => {
    expect(calculateCorrelation([], [])).toBe(0);
  });

  it('should handle zero variance gracefully (return 0)', () => {
    const X = [1, 1, 1, 1];
    const Y = [2, 3, 4, 5];
    expect(calculateCorrelation(X, Y)).toBe(0);
  });
});
