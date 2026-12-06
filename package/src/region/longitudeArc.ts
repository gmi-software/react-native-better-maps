/** A stretch of longitude, read eastward from `west` for `span` degrees. */
export interface LongitudeArc {
  west: number;
  span: number;
}

/** The same meridian in [-180, 180). */
export function wrapLongitude(longitude: number): number {
  if (longitude >= -180 && longitude < 180) {
    return longitude;
  }
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

/**
 * The shortest stretch of longitude that holds all of {@linkcode longitudes}:
 * the whole circle less the widest gap between neighbours. It crosses the
 * antimeridian when that is the short way. When the gap across the
 * antimeridian ties for the widest, the plain bounds win.
 *
 * The native fits use the same rule (`LongitudeArc.swift`,
 * `LongitudeArc.kt`).
 */
export function smallestLongitudeArc(
  longitudes: readonly number[],
): LongitudeArc | null {
  if (longitudes.length === 0) {
    return null;
  }
  const sorted = longitudes.map(wrapLongitude).sort((a, b) => a - b);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  let widestGap = first + 360 - last;
  let arc: LongitudeArc = { west: first, span: last - first };
  for (let index = 1; index < sorted.length; index += 1) {
    const gap = sorted[index]! - sorted[index - 1]!;
    if (gap > widestGap) {
      widestGap = gap;
      arc = { west: sorted[index]!, span: 360 - gap };
    }
  }
  return arc;
}
