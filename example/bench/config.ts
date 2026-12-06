import { Platform, Settings } from 'react-native';

/**
 * - `better`: react-native-better-maps with `<Marker>` children
 * - `better-bulk`: react-native-better-maps with the `markers` prop, which its
 *   docs recommend for thousands of markers
 * - `rnmaps`: react-native-maps with `<Marker>` children (react-native-clusterer
 *   in the cluster suite)
 */
export type BenchLibrary = 'better' | 'better-bulk' | 'rnmaps';

/**
 * - `plain`: unclustered markers, every one of them in view and drawn
 * - `cluster`: clustered markers (better-maps `clusteringEnabled`,
 *   react-native-maps + react-native-clusterer)
 * - `idle`: the noise floor: main-thread and JS frames with no map, then with
 *   a static map, nothing driven
 * - `census`: the plain dataset in a wide view, to check the annotation count
 */
export type BenchSuite = 'plain' | 'cluster' | 'idle' | 'census';

export type BenchPhase = 'camera' | 'updates';

export interface BenchConfig {
  library: BenchLibrary;
  suite: BenchSuite;
  /** Marker counts, run in this order. */
  markers: number[];
  /** Measured runs per marker count. */
  runs: number;
  /**
   * Validation runs before the measured ones. They poll the annotation census
   * inside the measured windows, which costs main-thread time, so the host
   * leaves them out of the statistics.
   */
  warmups: number;
  /** Phases after the mount; none for a memory-only launch. */
  phases: BenchPhase[];
  /** How long frames are recorded after the mount, the settle search window. */
  mountWindowMs: number;
  /** Names this launch's result file; the host runner passes a fresh one. */
  session: string;
}

/** Prefix the host runner looks for in the device log. */
export const LOG_PREFIX = 'BETTERMAPS_BENCH';

const LIBRARIES: readonly BenchLibrary[] = ['better', 'better-bulk', 'rnmaps'];
const SUITES: readonly BenchSuite[] = ['plain', 'cluster', 'idle', 'census'];

const DEFAULT_MARKERS: Record<BenchSuite, number[]> = {
  plain: [100, 1000, 2000],
  cluster: [5000, 20000],
  idle: [2000],
  census: [1000],
};

const DEFAULT_MOUNT_WINDOW_MS: Record<BenchSuite, number> = {
  plain: 6000,
  cluster: 10000,
  idle: 3000,
  census: 4000,
};

type RawValue = string | number | boolean | null | undefined;

function parseList(value: RawValue): number[] | null {
  if (value == null || value === '') {
    return null;
  }
  const items = String(value)
    .split(',')
    .map((item) => Number(item.trim()));
  return items.every((item) => Number.isInteger(item) && item >= 0)
    ? items
    : null;
}

function parseCount(value: RawValue, fallback: number): number {
  const parsed = Number(value);
  return value != null &&
    value !== '' &&
    Number.isInteger(parsed) &&
    parsed >= 0
    ? parsed
    : fallback;
}

/**
 * A session names the result file in `Documents/bench-results`, so it is one
 * plain file name: no separators, and not `.` or `..`.
 */
const SESSION = /^(?!\.{1,2}$)[\w.-]+$/;

/**
 * Builds a config from raw key-value pairs, or null when no library is named
 * or the session is not a plain file name.
 */
export function parseBenchConfig(
  read: (key: string) => RawValue,
): BenchConfig | null {
  const library = read('library');
  if (!LIBRARIES.includes(library as BenchLibrary)) {
    return null;
  }
  const session = String(read('session') ?? `manual-${Date.now()}`);
  if (!SESSION.test(session)) {
    return null;
  }
  const suiteValue = read('suite') ?? 'plain';
  const suite: BenchSuite = SUITES.includes(suiteValue as BenchSuite)
    ? (suiteValue as BenchSuite)
    : 'plain';
  const phasesValue = read('phases');
  const defaultPhases: BenchPhase[] =
    suite === 'plain'
      ? ['camera', 'updates']
      : suite === 'cluster'
        ? ['camera']
        : [];
  const phases =
    phasesValue == null || phasesValue === ''
      ? defaultPhases
      : (String(phasesValue)
          .split(',')
          .filter(
            (phase) => phase === 'camera' || phase === 'updates',
          ) as BenchPhase[]);
  return {
    library: library as BenchLibrary,
    suite,
    markers: parseList(read('markers')) ?? DEFAULT_MARKERS[suite],
    runs: parseCount(read('runs'), 3),
    warmups: parseCount(read('warmups'), 1),
    phases,
    mountWindowMs: parseCount(
      read('mountWindowMs'),
      DEFAULT_MOUNT_WINDOW_MS[suite],
    ),
    session,
  };
}

/**
 * iOS launch arguments land in `NSUserDefaults`:
 * `-benchLibrary better -benchSuite plain -benchMarkers 100,1000 -benchRuns 3`.
 */
export function readLaunchArgumentConfig(): BenchConfig | null {
  if (Platform.OS !== 'ios') {
    return null;
  }
  return parseBenchConfig((key) => {
    const value: unknown = Settings.get(
      `bench${key[0].toUpperCase()}${key.slice(1)}`,
    );
    return typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
      ? value
      : undefined;
  });
}

/**
 * The same settings from a deep link, for platforms without launch arguments:
 * `com.nitromaps.example://bench?library=rnmaps&suite=plain&markers=1000`.
 */
export function readUrlConfig(url: string | null): BenchConfig | null {
  if (url == null) {
    return null;
  }
  const match = /^[^:]+:\/\/bench\/?\?(.*)$/.exec(url);
  if (match == null) {
    return null;
  }
  const params = new Map<string, string>();
  try {
    for (const pair of match[1].split('&')) {
      const [key, value = ''] = pair.split('=');
      params.set(decodeURIComponent(key), decodeURIComponent(value));
    }
  } catch {
    // A malformed escape (a lone `%`) throws URIError: not a bench link.
    return null;
  }
  return parseBenchConfig((key) => params.get(key));
}

// iOS Release logs console.log at os_log info level, which `log show` and a
// default `log stream` leave out; console.error is always kept.
const write = Platform.OS === 'ios' && !__DEV__ ? console.error : console.log;

/** Short progress lines only: long os_log lines can be cut off. */
export function benchLog(event: string, payload: object): void {
  write(`${LOG_PREFIX}_${event} ${JSON.stringify(payload)}`);
}
