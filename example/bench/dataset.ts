/** Deterministic marker positions and camera paths shared by both libraries. */

export interface BenchCoordinate {
  latitude: number;
  longitude: number;
}

export interface BenchRegion extends BenchCoordinate {
  latitudeDelta: number;
  longitudeDelta: number;
}

/** A camera both libraries take: Apple Maps altitude in meters, north up, flat. */
export interface BenchCamera {
  center: BenchCoordinate;
  altitude: number;
}

/** One leg of a camera path, with the duration asked of `animateCamera`. */
export interface CameraLeg {
  camera: BenchCamera;
  durationMs: number;
}

export const WARSAW = { latitude: 52.23, longitude: 21.01 } as const;

const PLAIN_SPREAD = { latitude: 0.025, longitude: 0.02 } as const;

/**
 * Frames every marker of {@link benchCoordinates}. On a portrait phone the
 * visible latitude span stays under 0.08°, below which better-maps on iOS
 * shows every marker in view (up to 2,000); a wider view thins them out.
 */
export const BENCH_REGION: BenchRegion = {
  latitude: WARSAW.latitude,
  longitude: WARSAW.longitude,
  latitudeDelta: 0.06,
  longitudeDelta: 0.05,
};

/**
 * The spike's first dataset and framing (markers within ±0.08° latitude and
 * ±0.13° longitude, a visible latitude span of about 0.45°), where better-maps
 * drew 195 of 1,000 markers: above 500 it shows at most 800 per view at that
 * zoom, one per grid cell. Only the census check uses it, to confirm the
 * census sees that thinning.
 */
export const WIDE_SPREAD = { latitude: 0.08, longitude: 0.13 } as const;
export const WIDE_REGION: BenchRegion = {
  latitude: WARSAW.latitude,
  longitude: WARSAW.longitude,
  latitudeDelta: 0.2,
  longitudeDelta: 0.325,
};

/**
 * Three legs that keep the view under 0.08° of latitude: zoom in to the
 * north-east, pan south-west, zoom back out to the mount framing (after
 * mounting {@link BENCH_REGION}, `getCamera()` reads 13,824 m on better-maps
 * and 13,995 m on react-native-maps on the iPhone 18 Pro simulator).
 *
 * The durations are the ones MapKit picks for these legs when
 * react-native-maps 1.29.11 animates them: it drops the `duration` it is given
 * on iOS and calls `setCamera:animated:`, which ran 550, 300 and 550 ms
 * (`onRegionChangeComplete` after the call). better-maps honours a duration,
 * so it gets the same ones and both maps move alike.
 */
export const PLAIN_CAMERA_PATH: readonly CameraLeg[] = [
  {
    camera: { center: { latitude: 52.236, longitude: 21.016 }, altitude: 5000 },
    durationMs: 550,
  },
  {
    camera: { center: { latitude: 52.224, longitude: 21.004 }, altitude: 5000 },
    durationMs: 300,
  },
  {
    camera: {
      center: { latitude: WARSAW.latitude, longitude: WARSAW.longitude },
      altitude: 13900,
    },
    durationMs: 550,
  },
];

/** Clustered datasets spread over the Warsaw area, denser in the middle. */
export const CLUSTER_REGION: BenchRegion = {
  latitude: WARSAW.latitude,
  longitude: WARSAW.longitude,
  latitudeDelta: 0.6,
  longitudeDelta: 1.0,
};

/**
 * Zooms in twice towards the centre, then back out to the mount framing
 * (`getCamera()` reads 276,481 m on both libraries after mounting
 * {@link CLUSTER_REGION}). Durations as for {@link PLAIN_CAMERA_PATH}: what
 * MapKit picked for react-native-maps, 790 ms for each of the first two legs.
 * The last one's 1,070 ms was measured with an earlier end altitude of
 * 160 km; to 276 km MapKit takes about 1,300 ms, so better-maps runs that leg
 * about 200 ms faster than react-native-maps.
 */
export const CLUSTER_CAMERA_PATH: readonly CameraLeg[] = [
  {
    camera: { center: { latitude: 52.24, longitude: 21.02 }, altitude: 40000 },
    durationMs: 790,
  },
  {
    camera: { center: { latitude: 52.232, longitude: 21.0 }, altitude: 10000 },
    durationMs: 790,
  },
  {
    camera: {
      center: { latitude: WARSAW.latitude, longitude: WARSAW.longitude },
      altitude: 276000,
    },
    durationMs: 1070,
  },
];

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

export function benchCoordinates(
  count: number,
  spread: { latitude: number; longitude: number } = PLAIN_SPREAD,
  seed = 1,
): BenchCoordinate[] {
  const random = mulberry32(seed);
  const coordinates: BenchCoordinate[] = [];
  for (let index = 0; index < count; index += 1) {
    coordinates.push({
      latitude: WARSAW.latitude + (random() * 2 - 1) * spread.latitude,
      longitude: WARSAW.longitude + (random() * 2 - 1) * spread.longitude,
    });
  }
  return coordinates;
}

/**
 * Points for the cluster suite: the mean of three uniforms on each axis, a
 * bell shape that leaves dense clusters in the centre and sparse ones out.
 */
export function clusterCoordinates(count: number, seed = 2): BenchCoordinate[] {
  const random = mulberry32(seed);
  const bell = () => (random() + random() + random()) / 3 - 0.5;
  const coordinates: BenchCoordinate[] = [];
  for (let index = 0; index < count; index += 1) {
    coordinates.push({
      latitude: WARSAW.latitude + bell() * 0.5,
      longitude: WARSAW.longitude + bell() * 0.8,
    });
  }
  return coordinates;
}

/** Update tick `tick` moves every tenth marker, starting at `tick % 10`. */
export const UPDATE_SHARE = 10;

/**
 * Positions after update tick `tick`: the markers with `index % 10 ===
 * tick % 10` move 0.002° north on ticks 0-9 and 20-29 and back south on
 * 10-19, so every state stays inside the view.
 */
export function movedCoordinates(
  previous: readonly BenchCoordinate[],
  tick: number,
): BenchCoordinate[] {
  const step = Math.floor(tick / UPDATE_SHARE) % 2 === 0 ? 0.002 : -0.002;
  return previous.map((coordinate, index) =>
    index % UPDATE_SHARE === tick % UPDATE_SHARE
      ? {
          latitude: coordinate.latitude + step,
          longitude: coordinate.longitude,
        }
      : coordinate,
  );
}

export function coordinateSum(coordinates: readonly BenchCoordinate[]): number {
  let sum = 0;
  for (const coordinate of coordinates) {
    sum += coordinate.latitude + coordinate.longitude;
  }
  return sum;
}

/**
 * Whether `flat` (latitude, longitude, latitude, … in any marker order, as
 * the native census returns them) holds exactly the coordinates of
 * `expected`. A sum is not enough: after update tick 8 groups 0-8 have moved
 * north, after tick 10 groups 1-9, and the two states share their sums.
 */
export function sameCoordinates(
  flat: readonly number[] | null,
  expected: readonly BenchCoordinate[],
  tolerance = 1e-9,
): boolean {
  if (flat == null || flat.length !== expected.length * 2) {
    return false;
  }
  const actual: [number, number][] = [];
  for (let index = 0; index < flat.length; index += 2) {
    actual.push([flat[index], flat[index + 1]]);
  }
  const wanted = expected.map((coordinate): [number, number] => [
    coordinate.latitude,
    coordinate.longitude,
  ]);
  const order = (a: [number, number], b: [number, number]) =>
    a[0] - b[0] || a[1] - b[1];
  actual.sort(order);
  wanted.sort(order);
  return actual.every(
    ([latitude, longitude], index) =>
      Math.abs(latitude - wanted[index][0]) <= tolerance &&
      Math.abs(longitude - wanted[index][1]) <= tolerance,
  );
}
