/** Deterministic marker positions shared by both libraries. */

export interface BenchCoordinate {
  latitude: number;
  longitude: number;
}

export const WARSAW = { latitude: 52.23, longitude: 21.01 } as const;

const LATITUDE_SPREAD = 0.08;
const LONGITUDE_SPREAD = 0.13;

/** Frames every marker of {@link benchCoordinates}. */
export const BENCH_REGION = {
  latitude: WARSAW.latitude,
  longitude: WARSAW.longitude,
  latitudeDelta: LATITUDE_SPREAD * 2.5,
  longitudeDelta: LONGITUDE_SPREAD * 2.5,
} as const;

// mulberry32: small, seedable, same sequence on every JS engine.
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function benchCoordinates(count: number, seed = 1): BenchCoordinate[] {
  const random = mulberry32(seed);
  const coordinates: BenchCoordinate[] = [];
  for (let index = 0; index < count; index += 1) {
    coordinates.push({
      latitude: WARSAW.latitude + (random() * 2 - 1) * LATITUDE_SPREAD,
      longitude: WARSAW.longitude + (random() * 2 - 1) * LONGITUDE_SPREAD,
    });
  }
  return coordinates;
}
