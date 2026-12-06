import { describe, expect, test } from 'bun:test';
import { smallestLongitudeArc, wrapLongitude } from '../longitudeArc';

describe('wrapLongitude', () => {
  test('brings a longitude past the antimeridian back into the world', () => {
    expect(wrapLongitude(180.1)).toBeCloseTo(-179.9, 10);
    expect(wrapLongitude(-180.1)).toBeCloseTo(179.9, 10);
    expect(wrapLongitude(540)).toBe(-180);
    expect(wrapLongitude(21)).toBe(21);
  });
});

describe('smallestLongitudeArc', () => {
  test('crosses the antimeridian when that is the short way', () => {
    const arc = smallestLongitudeArc([179.9, -179.9]);
    expect(arc?.west).toBeCloseTo(179.9, 10);
    expect(arc?.span).toBeCloseTo(0.2, 10);
  });

  test('keeps plain bounds when they are the short way', () => {
    const arc = smallestLongitudeArc([21.2, 21, 20.9]);
    expect(arc?.west).toBe(20.9);
    expect(arc?.span).toBeCloseTo(0.3, 10);
  });

  test('leaves out the widest gap, whatever order the points come in', () => {
    // A greedy union in this order would cover 260 degrees from 0 eastward.
    const arc = smallestLongitudeArc([0, 170, -100]);
    expect(arc).toEqual({ west: 170, span: 190 });
  });

  test('keeps plain bounds when the gap across the antimeridian ties', () => {
    expect(smallestLongitudeArc([-90, 90])).toEqual({ west: -90, span: 180 });
  });

  test('reads 180 and -180 as one meridian', () => {
    expect(smallestLongitudeArc([180, -180])).toEqual({ west: -180, span: 0 });
  });

  test('a single point spans nothing', () => {
    expect(smallestLongitudeArc([21])).toEqual({ west: 21, span: 0 });
  });

  test('no points give no arc', () => {
    expect(smallestLongitudeArc([])).toBeNull();
  });
});
