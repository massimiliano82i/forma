import { describe, expect, it } from 'vitest';
import { TOUCH } from 'three';
import { ORTHO_TOUCH, PERSPECTIVE_TOUCH } from './orbit';
import { formatMeasure, nextSnap, parseMeasure, parseNumber } from './units';

describe('units', () => {
  it('parses Italian and plain decimals', () => {
    expect(parseNumber('1,5')).toBe(1.5);
    expect(parseNumber('1.5')).toBe(1.5);
    expect(parseNumber('1.500')).toBe(1500);
    expect(parseNumber('1.234,5')).toBe(1234.5);
    expect(parseNumber('')).toBeNull();
  });

  it('converts between millimeters and the active unit', () => {
    expect(parseMeasure('80', 'cm')).toBe(800);
    expect(parseMeasure('1,2', 'm')).toBe(1200);
    expect(formatMeasure(800, 'cm')).toBe('80');
    expect(formatMeasure(1200, 'm')).toBe('1,2');
  });

  it('keeps a nanometer', () => {
    expect(parseMeasure('1', 'nm')).toBeCloseTo(1e-6, 12);
    expect(parseMeasure('400,000001', 'mm')).toBeCloseTo(400.000001, 9);
    expect(parseMeasure('-400.000.000', 'nm')).toBeCloseTo(-400, 6);
    expect(formatMeasure(400.000001, 'mm')).toBe('400,000001');
    expect(formatMeasure(1e-6, 'nm')).toBe('1');
  });

  it('cycles snap steps down to one nanometer', () => {
    expect(nextSnap(10)).toBe(50);
    expect(nextSnap(1000)).toBe(1e-6);
    expect(nextSnap(1e-6)).toBe(1e-5);
  });
});

describe('orbit gestures', () => {
  it('orbits with one finger and pans with two in perspective', () => {
    expect(PERSPECTIVE_TOUCH.ONE).toBe(TOUCH.ROTATE);
    expect(PERSPECTIVE_TOUCH.TWO).toBe(TOUCH.DOLLY_PAN);
    expect(TOUCH.DOLLY_PAN).toBe(2);
  });

  it('pans orthographic drawings with one finger', () => {
    expect(ORTHO_TOUCH.ONE).toBe(TOUCH.PAN);
    expect(ORTHO_TOUCH.TWO).toBe(TOUCH.DOLLY_PAN);
  });
});
