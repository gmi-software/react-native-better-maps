import { Platform, Settings } from 'react-native';

export type BenchLibrary = 'better' | 'rnmaps';

export interface BenchConfig {
  library: BenchLibrary;
  markers: number;
}

/** Prefix the host scripts look for in the device log. */
export const LOG_PREFIX = 'BETTERMAPS_BENCH';

const DEFAULT_MARKERS = 1000;

/**
 * Reads the run from iOS launch arguments, which land in `NSUserDefaults`:
 * `-benchLibrary better|rnmaps -benchMarkers 1000`. Returns null when no
 * library was asked for, so the regular example app starts.
 */
export function readBenchConfig(): BenchConfig | null {
  if (Platform.OS !== 'ios') {
    return null;
  }
  const library = Settings.get('benchLibrary');
  if (library !== 'better' && library !== 'rnmaps') {
    return null;
  }
  const markers = Number(Settings.get('benchMarkers') ?? DEFAULT_MARKERS);
  return {
    library,
    markers:
      Number.isInteger(markers) && markers >= 0 ? markers : DEFAULT_MARKERS,
  };
}

// iOS Release logs console.log at os_log info level, which `log show` and a
// default `log stream` leave out; console.error is always kept.
const write = Platform.OS === 'ios' && !__DEV__ ? console.error : console.log;

export function benchLog(event: string, payload: object): void {
  write(`${LOG_PREFIX}_${event} ${JSON.stringify(payload)}`);
}
