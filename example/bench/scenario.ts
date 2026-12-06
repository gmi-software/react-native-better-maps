import { Platform } from 'react-native';
import {
  annotationCensus,
  frameStatsAvailable,
  memoryFootprintBytes,
  nativeNow,
  startFrameRecording,
  stopFrameRecording,
  writeResultFile,
  type FrameRecording,
  visibleAnnotationViews,
  type MapCensus,
} from '../modules/frame-stats';
import type { BenchMapHandle } from './BenchMap';
import { benchLog, type BenchConfig } from './config';
import {
  BENCH_REGION,
  benchCoordinates,
  CLUSTER_CAMERA_PATH,
  CLUSTER_REGION,
  clusterCoordinates,
  coordinateSquareSum,
  coordinateSum,
  movedCoordinates,
  PLAIN_CAMERA_PATH,
  WIDE_REGION,
  WIDE_SPREAD,
  type BenchCoordinate,
  type CameraLeg,
  type BenchRegion,
} from './dataset';
import { JsFrameMonitor } from './JsFrameMonitor';

/** The fixed window each camera leg gets, the same for every library. */
export const CAMERA_LEG_WINDOW_MS = 2000;
export const UPDATE_TICKS = 30;
export const UPDATE_INTERVAL_MS = 100;
const UPDATE_TAIL_MS = 1000;
const IDLE_BEFORE_MOUNT_MS = 1500;
const AFTER_UNMOUNT_MS = 2000;
const CENSUS_POLL_MS = 200;
/** Every run polls the visible annotation count this often while mounting. */
const DRAW_POLL_MS = 100;

export interface MountRequest {
  coordinates: BenchCoordinate[];
  region: BenchRegion;
}

/** Native-clock stamps of what the map reported. */
export interface MapEvents {
  mapReady: number[];
  regionChangeComplete: number[];
  /** Commits that handed the map new markers (see useMarkerCommitStamp). */
  markerCommits: { renderStartedAt: number; committedAt: number }[];
}

/** What `BenchApp` gives the scenario. */
export interface Stage {
  mount(request: MountRequest): Promise<void>;
  update(coordinates: BenchCoordinate[]): void;
  unmount(): Promise<void>;
  map(): BenchMapHandle | null;
  events: MapEvents;
  status(text: string): void;
}

interface Window {
  /** Main-thread display-link callbacks (null without the native module). */
  frames: FrameRecording | null;
  /** JS-thread `requestAnimationFrame` stamps. */
  js: number[];
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));
const sleepUntil = (at: number) => sleep(at - nativeNow());

async function firstMap(): Promise<MapCensus | null> {
  return (await annotationCensus())?.[0] ?? null;
}

async function recordWindow<T>(
  work: () => Promise<T>,
): Promise<{ window: Window; startedAt: number; value: T }> {
  const monitor = new JsFrameMonitor();
  await startFrameRecording();
  monitor.begin();
  try {
    const startedAt = nativeNow();
    const value = await work();
    const frames = await stopFrameRecording();
    return { window: { frames, js: monitor.end() }, startedAt, value };
  } catch (error) {
    // Both samplers would otherwise run on into every later window. The
    // work's error is the one to report; a failed stop on top of it is not.
    monitor.end();
    await stopFrameRecording().catch(() => null);
    throw error;
  }
}

/** Whether MapKit holds the marker state `expected`. */
function holds(census: MapCensus | null, expected: readonly BenchCoordinate[]) {
  return (
    census != null &&
    Math.abs(census.coordinateSum - coordinateSum(expected)) < 1e-6 &&
    // Squared coordinates near (52°, 21°) over up to 2,000 markers: rounding
    // stays far below this, one moved group of 10 markers (about 2) far above.
    Math.abs(census.coordinateSquareSum - coordinateSquareSum(expected)) < 1e-3
  );
}

function resetEvents(events: MapEvents) {
  events.mapReady.length = 0;
  events.regionChangeComplete.length = 0;
  events.markerCommits.length = 0;
}

function datasetFor(config: BenchConfig, count: number): MountRequest {
  switch (config.suite) {
    case 'cluster':
      return { coordinates: clusterCoordinates(count), region: CLUSTER_REGION };
    case 'census':
      return {
        coordinates: benchCoordinates(count, WIDE_SPREAD),
        region: WIDE_REGION,
      };
    default:
      return { coordinates: benchCoordinates(count), region: BENCH_REGION };
  }
}

async function runCamera(
  stage: Stage,
  path: readonly CameraLeg[],
  validation: boolean,
) {
  const legs: {
    startedAt: number;
    resolvedAt: number | null;
    census: MapCensus | null;
  }[] = [];
  const recorded = await recordWindow(async () => {
    for (const { camera, durationMs } of path) {
      const startedAt = nativeNow();
      const leg = {
        startedAt,
        resolvedAt: null as number | null,
        census: null as MapCensus | null,
      };
      legs.push(leg);
      const result = stage.map()?.animateCamera(camera, durationMs);
      if (result instanceof Promise) {
        result.then(
          () => {
            leg.resolvedAt = nativeNow();
          },
          () => {},
        );
      }
      // Validation runs take the census in the last part of the leg window.
      if (validation) {
        await sleepUntil(startedAt + CAMERA_LEG_WINDOW_MS - 300);
        leg.census = await firstMap();
      }
      await sleepUntil(startedAt + CAMERA_LEG_WINDOW_MS);
    }
  });
  return {
    ...recorded.window,
    startedAt: recorded.startedAt,
    legs,
    legDurationsMs: path.map((leg) => leg.durationMs),
    markerCommits: stage.events.markerCommits.filter(
      (commit) => commit.committedAt >= recorded.startedAt,
    ),
    regionChangeComplete: stage.events.regionChangeComplete.filter(
      (at) => at >= recorded.startedAt,
    ),
    census: await firstMap(),
    camera: await stage.map()?.getCamera(),
  };
}

async function runUpdates(
  stage: Stage,
  initial: BenchCoordinate[],
  validation: boolean,
) {
  let current = initial;
  const ticks: {
    setAt: number;
    coordinates: BenchCoordinate[];
    /** Validation runs: whether MapKit held this state when the next tick came. */
    appliedBeforeNext: boolean | null;
  }[] = [];
  stage.events.markerCommits.length = 0;
  const recorded = await recordWindow(async () => {
    const startedAt = nativeNow();
    for (let tick = 0; tick < UPDATE_TICKS; tick += 1) {
      await sleepUntil(startedAt + tick * UPDATE_INTERVAL_MS);
      const previous = ticks[ticks.length - 1];
      if (validation && previous != null) {
        previous.appliedBeforeNext = holds(
          await firstMap(),
          previous.coordinates,
        );
      }
      current = movedCoordinates(current, tick);
      ticks.push({
        setAt: nativeNow(),
        coordinates: current,
        appliedBeforeNext: null,
      });
      stage.update(current);
    }
    await sleep(UPDATE_TAIL_MS);
  });
  const census = await firstMap();
  return {
    ...recorded.window,
    startedAt: recorded.startedAt,
    ticks: ticks.map(({ setAt, appliedBeforeNext }) => ({
      setAt,
      appliedBeforeNext,
    })),
    markerCommits: [...stage.events.markerCommits],
    census,
    finalStateApplied: holds(census, current),
  };
}

async function runOnce(
  config: BenchConfig,
  stage: Stage,
  markers: number,
  runIndex: number,
) {
  const validation = runIndex < config.warmups;
  const request = datasetFor(config, markers);
  stage.status(
    `${config.library} · ${config.suite} · ${markers} · ${
      validation ? 'validation' : `run ${runIndex - config.warmups + 1}`
    }`,
  );
  benchLog('RUN', { markers, runIndex, validation });

  await sleep(IDLE_BEFORE_MOUNT_MS);
  const memoryBeforeMount = memoryFootprintBytes();
  resetEvents(stage.events);

  // Mount: frames from just before the state change until the window ends.
  const censusPolls: { at: number; onScreen: number; annotations: number }[] =
    [];
  const drawPolls: { at: number; visible: number }[] = [];
  let mountCommitAt = 0;
  let mountJsMs = 0;
  const mount = await recordWindow(async () => {
    const startedAt = nativeNow();
    const perfStart = performance.now();
    await stage.mount(request);
    mountJsMs = performance.now() - perfStart;
    mountCommitAt = nativeNow();
    const end = startedAt + config.mountWindowMs;
    // Every run: when the markers (or clusters) are on screen. A count only,
    // with none of the full census's frame conversions or class names (its
    // cost was not measured separately). Validation runs also take the full
    // census, which costs much more.
    let nextCensus = nativeNow() + CENSUS_POLL_MS;
    while (nativeNow() < end - DRAW_POLL_MS) {
      await sleep(DRAW_POLL_MS);
      // Stamped when the main thread counted, not when JS asked: a busy
      // main thread takes the count late.
      drawPolls.push(await visibleAnnotationViews());
      if (validation && nativeNow() >= nextCensus) {
        nextCensus = nativeNow() + CENSUS_POLL_MS;
        const census = await firstMap();
        censusPolls.push({
          at: nativeNow(),
          onScreen: census?.onScreen ?? -1,
          annotations: census?.annotations ?? -1,
        });
      }
    }
    await sleepUntil(end);
    return startedAt;
  });
  const mountStartedAt = mount.value;
  const memoryAfterMount = memoryFootprintBytes();
  const censusAfterMount = await firstMap();
  const cameraAfterMount = await stage.map()?.getCamera();
  const mapReady = [...stage.events.mapReady];
  const markerCommits = [...stage.events.markerCommits];
  const regionChangesAfterMount = [...stage.events.regionChangeComplete];

  const camera = config.phases.includes('camera')
    ? await runCamera(
        stage,
        config.suite === 'cluster' ? CLUSTER_CAMERA_PATH : PLAIN_CAMERA_PATH,
        validation,
      )
    : null;
  const updates =
    config.phases.includes('updates') && config.suite !== 'cluster'
      ? await runUpdates(stage, request.coordinates, validation)
      : null;
  const memoryAfterPhases = memoryFootprintBytes();

  await stage.unmount();
  await sleep(AFTER_UNMOUNT_MS);
  const memoryAfterUnmount = memoryFootprintBytes();

  return {
    markers,
    runIndex,
    validation,
    mount: {
      startedAt: mountStartedAt,
      commitAt: mountCommitAt,
      jsMs: mountJsMs,
      windowMs: config.mountWindowMs,
      mapReady,
      regionChangeComplete: regionChangesAfterMount,
      markerCommits,
      censusPolls,
      drawPolls,
      ...mount.window,
    },
    censusAfterMount,
    cameraAfterMount,
    camera,
    updates,
    memory: {
      beforeMount: memoryBeforeMount,
      afterMount: memoryAfterMount,
      afterPhases: memoryAfterPhases,
      afterUnmount: memoryAfterUnmount,
    },
  };
}

/** Noise floor: frames with no map, then with a static map nobody drives. */
async function runIdle(config: BenchConfig, stage: Stage) {
  const markers = config.markers[0] ?? 2000;
  stage.status(`${config.library} · idle`);
  await sleep(2000);
  const noMap = await recordWindow(() => sleep(5000));
  await stage.mount(datasetFor({ ...config, suite: 'plain' }, markers));
  await sleep(config.mountWindowMs);
  const staticMap = await recordWindow(() => sleep(10000));
  const census = await firstMap();
  await stage.unmount();
  return { markers, noMap: noMap.window, staticMap: staticMap.window, census };
}

export async function runSuite(config: BenchConfig, stage: Stage) {
  const file = `${config.session}.json`;
  benchLog('START', {
    session: config.session,
    library: config.library,
    suite: config.suite,
  });
  if (Platform.OS === 'ios' && !frameStatsAvailable) {
    benchLog('FATAL', { message: 'FrameStats native module missing' });
    stage.status('FrameStats native module missing');
    return;
  }

  const result: {
    /** 2: draw polls are stamped when the main thread took the count. */
    schema: 2;
    config: BenchConfig;
    platform: { os: string; version: string | number };
    idle: Awaited<ReturnType<typeof runIdle>> | null;
    runs: Awaited<ReturnType<typeof runOnce>>[];
    error: string | null;
  } = {
    schema: 2,
    config,
    platform: { os: Platform.OS, version: Platform.Version },
    idle: null,
    runs: [],
    error: null,
  };
  const save = () => writeResultFile(file, JSON.stringify(result));

  try {
    if (config.suite === 'idle') {
      result.idle = await runIdle(config, stage);
      await save();
    } else {
      for (const markers of config.markers) {
        for (let run = 0; run < config.warmups + config.runs; run += 1) {
          result.runs.push(await runOnce(config, stage, markers, run));
          await save();
        }
      }
    }
  } catch (error) {
    result.error = String(error);
    benchLog('ERROR', { message: String(error) });
    try {
      await save();
    } catch (saveError) {
      // The host waits for DONE or FATAL: without this it would wait for its
      // timeout when the result cannot be written at all.
      benchLog('FATAL', {
        message: `${String(error)}; result not saved: ${String(saveError)}`,
      });
      stage.status('Failed');
      return;
    }
  }
  stage.status('Done');
  benchLog('DONE', { session: config.session, file });
}
