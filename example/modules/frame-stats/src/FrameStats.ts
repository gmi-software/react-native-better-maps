import { requireOptionalNativeModule } from 'expo';

/**
 * One main-thread recording. `timestampsMs[i]` is the time of display refresh
 * callback i and `expectedMs[i]` the refresh interval the display was running
 * at then, both on the `now()` clock.
 */
export interface FrameRecording {
  startedAtMs: number;
  stoppedAtMs: number;
  timestampsMs: number[];
  expectedMs: number[];
  refreshRateHz: number;
}

/** What each `MKMapView` on screen holds and draws. */
export interface MapCensus {
  annotations: number;
  /** Non-cluster annotations, and the sum of their latitudes and longitudes. */
  pointAnnotations: number;
  coordinateSum: number;
  annotationViews: number;
  /** Annotation views that are visible and inside the map's bounds. */
  onScreen: number;
  clusterViewsOnScreen: number;
  byClass: Record<string, number>;
  latitudeDelta: number;
  longitudeDelta: number;
  width: number;
  height: number;
}

interface NativeFrameStats {
  now(): number;
  start(): Promise<number>;
  stop(): Promise<FrameRecording>;
  memoryFootprint(): number | null;
  annotationCensus(): Promise<{ maps: MapCensus[] }>;
  annotationCoordinates(): Promise<number[] | null>;
  visibleAnnotationViews(): Promise<{ visible: number; atMs: number }>;
  writeResult(name: string, contents: string): Promise<string>;
}

// iOS only for now; elsewhere the benchmark runs without native stats.
const native = requireOptionalNativeModule<NativeFrameStats>('FrameStats');

export const frameStatsAvailable = native != null;

/** Native monotonic clock in ms (`CACurrentMediaTime`), the recordings' clock. */
export function nativeNow(): number {
  return native?.now() ?? performance.now();
}

/** Starts recording main-thread frames; resolves with the start time. */
export function startFrameRecording(): Promise<number> {
  return native?.start() ?? Promise.resolve(nativeNow());
}

export function stopFrameRecording(): Promise<FrameRecording | null> {
  return native?.stop() ?? Promise.resolve(null);
}

/** `phys_footprint` of the app process in bytes, or null where unavailable. */
export function memoryFootprintBytes(): number | null {
  return native?.memoryFootprint() ?? null;
}

/** Writes `Documents/bench-results/<name>`; resolves with its path, or null. */
export function writeResultFile(
  name: string,
  contents: string,
): Promise<string | null> {
  return native?.writeResult(name, contents) ?? Promise.resolve(null);
}

/** A count of visible annotation views and when it was taken. */
export interface VisibleSample {
  /** -1 where unavailable. */
  visible: number;
  /**
   * `now()` when the main thread counted, which can be well after JS asked
   * for it while the main thread is busy.
   */
  at: number;
}

/**
 * Visible annotation views over every map, a count light enough to poll
 * inside a measured window.
 */
export async function visibleAnnotationViews(): Promise<VisibleSample> {
  if (native == null) {
    return { visible: -1, at: nativeNow() };
  }
  const sample = await native.visibleAnnotationViews();
  return { visible: sample.visible, at: sample.atMs };
}

/**
 * Latitude, longitude, latitude, … of every non-cluster annotation on the
 * first map, in MapKit's order; null without a map or the native module.
 */
export async function annotationCoordinates(): Promise<number[] | null> {
  return (await native?.annotationCoordinates()) ?? null;
}

export async function annotationCensus(): Promise<MapCensus[] | null> {
  if (native == null) {
    return null;
  }
  return (await native.annotationCensus()).maps;
}
