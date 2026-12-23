import { describe, expect, it } from 'vitest';
import { countAt } from './count';
import { project } from './globe';

describe('countAt', () => {
  it('counts the number inside a formatted value and keeps its shape', () => {
    expect(countAt('$1,234.50', 0.5)).toBe('$617.25');
    expect(countAt('1.2K SOL', 0.5)).toBe('0.6K SOL');
    expect(countAt('12 of 30', 0.5)).toBe('6 of 30');
    expect(countAt('488,000,000', 1)).toBe('488,000,000');
    expect(countAt('—', 0.5)).toBe('—');
    expect(countAt('$1,200', 0.5, 1000)).toBe('$1,100');
  });
});

describe('project', () => {
  it('puts the facing point in the middle and hides the far side', () => {
    expect(project(0, 0, 0, 0)).toEqual({ x: 0, y: -0, z: 1 });
    expect(project(90, 0, 0, 0).x).toBeCloseTo(1);
    expect(project(180, 0, 0, 0).z).toBeLessThan(0);
    expect(project(-30, 0, 30, 0).x).toBeCloseTo(0);
  });
});
