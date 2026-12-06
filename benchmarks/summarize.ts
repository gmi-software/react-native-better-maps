#!/usr/bin/env bun
/**
 * Turns raw results from run-ios-sim.ts into Markdown tables: the median of
 * the measured runs per scenario and library, with min–max.
 *
 *   bun benchmarks/summarize.ts benchmarks/results/plain-*.json …
 *   bun benchmarks/summarize.ts --json …   # per-run metrics as JSON
 *
 * Validation runs (the first of each marker count) are left out of every
 * number; they only feed the checks printed under each table.
 */
import { readFileSync } from 'node:fs';
import {
  isLong,
  jsFramesFrom,
  mainFramesFrom,
  median,
  settleAfter,
  summarize,
  type Frame,
} from './frames';

interface Recording {
  startedAtMs: number;
  stoppedAtMs: number;
  timestampsMs: number[];
  expectedMs: number[];
}
interface Census {
  onScreen: number;
  annotations: number;
  clusterViewsOnScreen: number;
  latitudeDelta: number;
}
interface MarkerCommit {
  renderStartedAt: number;
  committedAt: number;
}
interface Run {
  markers: number;
  runIndex: number;
  validation: boolean;
  mount: {
    startedAt: number;
    commitAt: number;
    windowMs: number;
    mapReady: number[];
    markerCommits: MarkerCommit[];
    censusPolls: { at: number; onScreen: number }[];
    drawPolls?: { at: number; visible: number }[];
    jsMs: number;
    frames: Recording | null;
    js: number[];
  };
  censusAfterMount: Census | null;
  camera: {
    startedAt: number;
    frames: Recording;
    js: number[];
    legs: {
      startedAt: number;
      resolvedAt: number | null;
      census: Census | null;
    }[];
    legDurationsMs: number[];
    regionChangeComplete: number[];
    census: Census | null;
  } | null;
  updates: {
    startedAt: number;
    frames: Recording;
    js: number[];
    ticks: { setAt: number; appliedBeforeNext: boolean | null }[];
    markerCommits: MarkerCommit[];
    finalStateApplied: boolean;
  } | null;
  /** Null where the app could not read its footprint. */
  memory: {
    beforeMount: number | null;
    afterMount: number | null;
    afterPhases: number | null;
    afterUnmount: number | null;
  };
}
interface Result {
  /**
   * 1: draw polls carry the time JS asked for the count; 2: the time the
   * main thread took it.
   */
  schema?: number;
  config: { library: string; suite: string; phases: string[] };
  host?: { simulator: string; runtime: string; commit: string };
  runs: Run[];
  error: string | null;
}

const MB = 1024 * 1024;
/** Frames this long after the start of a camera leg count as its animation. */
const LEG_TAIL_MS = 250;

const framesOf = (recording: Recording) =>
  mainFramesFrom(
    recording.startedAtMs,
    recording.timestampsMs,
    recording.expectedMs,
  );
const displayInterval = (frames: Frame[]) =>
  median(frames.map((frame) => frame.expected)) || 1000 / 60;
const megabytes = (bytes: number | null) => (bytes == null ? null : bytes / MB);

/**
 * The first poll from which the visible annotation count stayed at the last
 * poll's count: the markers (or clusters) are all drawn. JS polls 100 ms
 * after each count returns, so it is at least that coarse; a last count of
 * zero gives no time.
 *
 * The count is taken on the main thread. Schema 1 results stamped a poll when
 * JS asked for it and did not record when the count ran. When the request
 * fell in a long main-thread frame (the thread was stuck) that frame's end is
 * the poll's time, else the request: a reconstruction, with no bound on its
 * error.
 */
function drawnAt(
  run: Run,
  main: Frame[],
  schema: number,
): { at: number; count: number } | null {
  const polls = run.mount.drawPolls ?? [];
  if (polls.length === 0) return null;
  const final = polls[polls.length - 1].visible;
  // Nothing on screen (or no count at all): there is no time it was drawn by.
  if (final <= 0) return null;
  let index = polls.length - 1;
  while (index > 0 && polls[index - 1].visible === final) index -= 1;
  const asked = polls[index].at;
  const stuck =
    schema < 2
      ? main.find(
          (frame) =>
            isLong(frame) &&
            frame.end - frame.interval <= asked &&
            asked < frame.end,
        )
      : undefined;
  return { at: (stuck?.end ?? asked) - run.mount.startedAt, count: final };
}

/** Metrics of one measured run; null where the phase did not run. */
function runMetrics(run: Run, frames: Recording, schema: number) {
  const mount = run.mount;
  const main = framesOf(frames);
  const js = jsFramesFrom(mount.startedAt, mount.js, displayInterval(main));
  const firstMarkers = mount.markerCommits[0];
  // The settle search starts once the markers are committed: react-native-maps
  // commits them only after its map reports ready.
  const from = Math.max(mount.commitAt, firstMarkers?.committedAt ?? 0);
  const settle = (threads: Frame[][]) => {
    const after = settleAfter(threads, from, frames.stoppedAtMs);
    return after == null ? null : after + from - mount.startedAt;
  };
  const drawn = drawnAt(run, main, schema);
  const settleMain = settle([main]);
  const mountMain = summarize(main, mount.startedAt);
  const mountJs = summarize(js, mount.startedAt);

  let camera = null;
  if (run.camera != null) {
    const cameraMain = framesOf(run.camera.frames);
    const cameraJs = jsFramesFrom(
      run.camera.startedAt,
      run.camera.js,
      displayInterval(cameraMain),
    );
    const active = (frames: Frame[]) =>
      run.camera!.legs.flatMap((leg, index) =>
        frames.filter(
          (frame) =>
            frame.end > leg.startedAt &&
            frame.end <=
              leg.startedAt + run.camera!.legDurationsMs[index] + LEG_TAIL_MS,
        ),
      );
    const whole = summarize(cameraMain);
    const animating = summarize(active(cameraMain));
    const legEnds = run.camera.legs.map((leg) => {
      const end =
        leg.resolvedAt ??
        run.camera!.regionChangeComplete.find((at) => at > leg.startedAt) ??
        null;
      return end == null ? null : end - leg.startedAt;
    });
    camera = {
      p50: animating.p50,
      p95: animating.p95,
      p99: animating.p99,
      max: whole.max,
      longFrames: whole.longFrames,
      longFramePct: animating.longFramePct,
      droppedFrames: whole.droppedFrames,
      blockedMs: whole.blockedMs,
      jsLongFrames: summarize(cameraJs).longFrames,
      legMs: legEnds,
      onScreenEnd: run.camera.census?.onScreen ?? null,
      legCensus: run.camera.legs.map((leg) => leg.census?.onScreen ?? null),
    };
  }

  let updates = null;
  if (run.updates != null) {
    const updatesMain = framesOf(run.updates.frames);
    const updatesJs = jsFramesFrom(
      run.updates.startedAt,
      run.updates.js,
      displayInterval(updatesMain),
    );
    const renderCommit = run.updates.markerCommits.map(
      (commit) => commit.committedAt - commit.renderStartedAt,
    );
    const whole = summarize(updatesMain);
    updates = {
      commits: run.updates.markerCommits.length,
      ticks: run.updates.ticks.length,
      jsRenderCommitP50: median(renderCommit),
      jsRenderCommitMax: Math.max(...renderCommit),
      mainFrames: whole.frames,
      p95: whole.p95,
      max: whole.max,
      longFrames: whole.longFrames,
      droppedFrames: whole.droppedFrames,
      blockedMs: whole.blockedMs,
      jsLongFrames: summarize(updatesJs).longFrames,
      finalStateApplied: run.updates.finalStateApplied,
    };
  }

  return {
    markers: run.markers,
    mount: {
      firstCommitJsMs: mount.jsMs,
      markersRenderCommitMs: firstMarkers
        ? firstMarkers.committedAt - firstMarkers.renderStartedAt
        : null,
      markersCommittedAtMs: firstMarkers
        ? firstMarkers.committedAt - mount.startedAt
        : null,
      mapReadyMs:
        mount.mapReady[0] != null ? mount.mapReady[0] - mount.startedAt : null,
      settleMainMs: settleMain,
      drawnAtMs: drawn?.at ?? null,
      // Schema 1: when JS asked for the count, not when the main thread took
      // it (see drawnAt); `settledMs` can rest on it.
      drawnAtReconstructed: schema < 2,
      // The comparable end point: everything drawn and the main thread quiet.
      // A map with markers that drew none has not settled.
      settledMs:
        settleMain == null || (run.markers > 0 && drawn == null)
          ? null
          : Math.max(settleMain, drawn?.at ?? 0),
      settleBothMs: settle([main, js]),
      worstFrameMs: mountMain.max,
      longFrames: mountMain.longFrames,
      blockedMs: mountMain.blockedMs,
      jsLongFrames: mountJs.longFrames,
      jsBlockedMs: mountJs.blockedMs,
      jsWorstFrameMs: mountJs.max,
      onScreen: run.censusAfterMount?.onScreen ?? null,
      clusterViews: run.censusAfterMount?.clusterViewsOnScreen ?? null,
      latitudeDelta: run.censusAfterMount?.latitudeDelta ?? null,
    },
    camera,
    updates,
    memory: {
      beforeMountMb: megabytes(run.memory.beforeMount),
      afterMountMb: megabytes(run.memory.afterMount),
      mountDeltaMb:
        run.memory.afterMount == null || run.memory.beforeMount == null
          ? null
          : megabytes(run.memory.afterMount - run.memory.beforeMount),
      afterPhasesMb: megabytes(run.memory.afterPhases),
      afterUnmountMb: megabytes(run.memory.afterUnmount),
    },
  };
}

type Metrics = ReturnType<typeof runMetrics>;

/** Time until a validation run's census first reached its final count. */
function timeToFinalCount(run: Run): number | null {
  const polls = run.mount.censusPolls;
  if (polls.length === 0) return null;
  const final = polls[polls.length - 1].onScreen;
  if (final <= 0) return null;
  let index = polls.length - 1;
  while (index > 0 && polls[index - 1].onScreen === final) index -= 1;
  return polls[index].at - run.mount.startedAt;
}

const files = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const asJson = process.argv.includes('--json');
const results = files.map(
  (file) => [file, JSON.parse(readFileSync(file, 'utf8')) as Result] as const,
);

interface Cell {
  suite: string;
  library: string;
  markers: number;
  memoryOnly: boolean;
  runs: Metrics[];
  validationCountMs: (number | null)[];
  /** What the validation runs drew at the end of the mount window. */
  validationDrawn: number[];
  problems: string[];
}
const cells = new Map<string, Cell>();
for (const [file, result] of results) {
  if (result.error != null) {
    console.error(`${file}: ${result.error}`);
  }
  const memoryOnly = result.config.phases.length === 0;
  for (const run of result.runs) {
    const key = [
      result.config.suite,
      memoryOnly,
      run.markers,
      result.config.library,
    ].join('|');
    const cell =
      cells.get(key) ??
      ({
        suite: result.config.suite,
        library: result.config.library,
        markers: run.markers,
        memoryOnly,
        runs: [],
        validationCountMs: [],
        validationDrawn: [],
        problems: [],
      } satisfies Cell);
    cells.set(key, cell);
    const name = `${file} ${run.validation ? 'validation run' : `run ${run.runIndex}`}`;
    if (run.updates != null) {
      // Only validation runs check each state (appliedBeforeNext is null in
      // measured runs); every run checks the last one.
      const stale = run.updates.ticks.filter(
        (tick) => tick.appliedBeforeNext === false,
      ).length;
      if (stale > 0) {
        cell.problems.push(
          `${name}: ${stale} update(s) not on the map by the next`,
        );
      }
      if (!run.updates.finalStateApplied) {
        cell.problems.push(`${name}: last update not on the map`);
      }
    }
    if (run.validation) {
      cell.validationCountMs.push(timeToFinalCount(run));
      if (run.censusAfterMount != null) {
        cell.validationDrawn.push(run.censusAfterMount.onScreen);
      }
      // Every validation run, not only the last one the measured runs are
      // compared with, must draw all of its plain markers.
      if (
        result.config.suite === 'plain' &&
        run.censusAfterMount?.onScreen !== run.markers
      ) {
        cell.problems.push(
          `${name}: ${run.censusAfterMount?.onScreen ?? 'no census'} of ${run.markers} drawn`,
        );
      }
      continue;
    }
    const frames = run.mount.frames;
    if (frames == null || frames.timestampsMs.length < 2) {
      cell.problems.push(`${name}: no main-thread frames, left out`);
      continue;
    }
    const metrics = runMetrics(run, frames, result.schema ?? 1);
    cell.runs.push(metrics);
    if (
      result.config.suite === 'plain' &&
      metrics.mount.onScreen !== run.markers
    ) {
      cell.problems.push(
        `${file} run ${run.runIndex}: ${metrics.mount.onScreen} of ${run.markers} drawn`,
      );
    }
    if (run.markers > 0 && metrics.mount.drawnAtMs == null) {
      cell.problems.push(
        `${file} run ${run.runIndex}: no marker drawn in the mount window`,
      );
    }
    if (metrics.mount.settleMainMs == null) {
      cell.problems.push(
        `${file} run ${run.runIndex}: main thread did not settle`,
      );
    }
  }
}

for (const cell of cells.values()) {
  // Measured runs must draw what the validation run drew: the plain check
  // above does not cover clusters.
  const expected = cell.validationDrawn[cell.validationDrawn.length - 1];
  const differing = cell.runs.filter(
    (metrics) => expected != null && metrics.mount.onScreen !== expected,
  );
  if (differing.length > 0) {
    cell.problems.push(
      `measured runs drew ${differing
        .map((metrics) => metrics.mount.onScreen)
        .join(', ')}, the validation run ${expected}`,
    );
  }
}

if (asJson) {
  console.log(JSON.stringify([...cells.values()], null, 2));
  process.exit(0);
}

/** "median (min–max)" of a metric over a cell's runs. */
function stat(
  cell: Cell,
  pick: (metrics: Metrics) => number | null | undefined,
  digits = 0,
) {
  const values = cell.runs
    .map(pick)
    .filter(
      (value): value is number => value != null && Number.isFinite(value),
    );
  if (values.length === 0) return '–';
  const format = (value: number) => value.toFixed(digits);
  const sorted = [...values].sort((a, b) => a - b);
  // Median of an even count: the mean of the middle two.
  const middle = sorted.length / 2;
  const mid =
    sorted.length % 2 === 1
      ? sorted[Math.floor(middle)]
      : (sorted[middle - 1] + sorted[middle]) / 2;
  return sorted.length === 1
    ? format(mid)
    : `${format(mid)} (${format(sorted[0])}–${format(sorted[sorted.length - 1])})`;
}

function table(
  title: string,
  columns: [string, (cell: Cell) => string][],
  rows: Cell[],
) {
  if (rows.length === 0) return;
  console.log(`\n### ${title}\n`);
  console.log(
    `| Markers | Library | ${columns.map(([name]) => name).join(' | ')} |`,
  );
  console.log(`| ---: | --- | ${columns.map(() => '---:').join(' | ')} |`);
  for (const cell of rows) {
    console.log(
      `| ${cell.markers.toLocaleString('en-US')} | ${cell.library} | ${columns
        .map(([, value]) => value(cell))
        .join(' | ')} |`,
    );
  }
}

// Memory-only launches show no "all drawn by".
if (
  results.some(
    ([, result]) => (result.schema ?? 1) < 2 && result.config.phases.length > 0,
  )
) {
  console.log(
    '\nSchema 1 results: "all drawn by" is reconstructed. A poll was stamped when JS asked for it, not when the main thread counted; it is dated to the end of the long main-thread frame the request fell in, if any, else to the request.',
  );
}

const order = ['better', 'better-bulk', 'rnmaps'];
const sorted = [...cells.values()].sort(
  (a, b) =>
    a.markers - b.markers ||
    order.indexOf(a.library) - order.indexOf(b.library),
);

for (const suite of ['plain', 'cluster']) {
  const rows = sorted.filter(
    (cell) => cell.suite === suite && !cell.memoryOnly,
  );
  if (rows.length === 0) continue;
  console.log(`\n## ${suite}`);
  table(
    'Mount',
    [
      ['runs', (cell) => String(cell.runs.length)],
      [
        'JS, first commit (ms)',
        (cell) => stat(cell, (m) => m.mount.firstCommitJsMs, 1),
      ],
      [
        'JS render+commit of markers (ms)',
        (cell) => stat(cell, (m) => m.mount.markersRenderCommitMs, 1),
      ],
      [
        'markers committed at (ms)',
        (cell) => stat(cell, (m) => m.mount.markersCommittedAtMs),
      ],
      ['all drawn by (ms)', (cell) => stat(cell, (m) => m.mount.drawnAtMs)],
      [
        'main thread quiet from (ms)',
        (cell) => stat(cell, (m) => m.mount.settleMainMs),
      ],
      ['settled (ms)', (cell) => stat(cell, (m) => m.mount.settledMs)],
      [
        'both threads quiet from (ms)',
        (cell) => stat(cell, (m) => m.mount.settleBothMs),
      ],
      [
        'worst main frame (ms)',
        (cell) => stat(cell, (m) => m.mount.worstFrameMs),
      ],
      ['long main frames', (cell) => stat(cell, (m) => m.mount.longFrames)],
      ['main blocked (ms)', (cell) => stat(cell, (m) => m.mount.blockedMs)],
      ['JS blocked (ms)', (cell) => stat(cell, (m) => m.mount.jsBlockedMs)],
      ['onMapReady at (ms)', (cell) => stat(cell, (m) => m.mount.mapReadyMs)],
      ['drawn', (cell) => stat(cell, (m) => m.mount.onScreen)],
    ],
    rows,
  );
  table(
    'Camera path',
    [
      [
        'p50 / p95 / p99 while animating (ms)',
        (cell) =>
          `${stat(cell, (m) => m.camera?.p50, 1)} / ${stat(cell, (m) => m.camera?.p95, 1)} / ${stat(cell, (m) => m.camera?.p99, 1)}`,
      ],
      ['long frames', (cell) => stat(cell, (m) => m.camera?.longFrames)],
      [
        'long % while animating',
        (cell) => stat(cell, (m) => m.camera?.longFramePct, 1),
      ],
      ['dropped frames', (cell) => stat(cell, (m) => m.camera?.droppedFrames)],
      ['worst frame (ms)', (cell) => stat(cell, (m) => m.camera?.max)],
      ['main blocked (ms)', (cell) => stat(cell, (m) => m.camera?.blockedMs)],
      ['JS long frames', (cell) => stat(cell, (m) => m.camera?.jsLongFrames)],
      [
        'leg 1/2/3 took (ms)',
        (cell) =>
          [0, 1, 2]
            .map((leg) => stat(cell, (m) => m.camera?.legMs[leg]))
            .join(' / '),
      ],
      [
        'drawn at leg ends',
        (cell) => {
          const legs = cell.runs[0]?.camera?.legCensus ?? [];
          return legs.some((value) => value != null)
            ? legs.join(' / ')
            : stat(cell, (m) => m.camera?.onScreenEnd);
        },
      ],
    ],
    rows.filter((cell) => cell.runs.some((m) => m.camera != null)),
  );
  table(
    'Updates (10% of markers every 100 ms for 3 s)',
    [
      ['commits', (cell) => stat(cell, (m) => m.updates?.commits)],
      [
        'JS render+commit p50 (ms)',
        (cell) => stat(cell, (m) => m.updates?.jsRenderCommitP50, 1),
      ],
      [
        'JS render+commit max (ms)',
        (cell) => stat(cell, (m) => m.updates?.jsRenderCommitMax, 1),
      ],
      [
        'main frames in 4 s',
        (cell) => stat(cell, (m) => m.updates?.mainFrames),
      ],
      ['long frames', (cell) => stat(cell, (m) => m.updates?.longFrames)],
      ['dropped frames', (cell) => stat(cell, (m) => m.updates?.droppedFrames)],
      ['worst frame (ms)', (cell) => stat(cell, (m) => m.updates?.max)],
      ['main blocked (ms)', (cell) => stat(cell, (m) => m.updates?.blockedMs)],
      ['JS long frames', (cell) => stat(cell, (m) => m.updates?.jsLongFrames)],
    ],
    rows.filter((cell) => cell.runs.some((m) => m.updates != null)),
  );
  console.log('\nChecks:');
  for (const cell of rows) {
    // Validation runs are the first mount of a marker count in the process,
    // and their census costs main-thread time: they draw later than measured
    // runs. The check is that they end with the same count.
    const counts = cell.validationCountMs.filter((v): v is number => v != null);
    const drawn = cell.runs.map((m) => m.mount.onScreen);
    console.log(
      `- ${cell.markers} ${cell.library}: validation run reached its final census count at ${
        counts.map((v) => v.toFixed(0)).join(', ') || '–'
      } ms; measured runs drew ${drawn.join(', ')} and settled at ${stat(cell, (m) => m.mount.settledMs)} ms${
        cell.problems.length ? `; ${cell.problems.join('; ')}` : ''
      }`,
    );
  }
}

const memoryRows = sorted.filter((cell) => cell.memoryOnly);
if (memoryRows.length > 0) {
  console.log('\n## memory (one mount per launch)');
  table(
    'phys_footprint',
    [
      ['launches', (cell) => String(cell.runs.length)],
      [
        'before mount (MB)',
        (cell) => stat(cell, (m) => m.memory.beforeMountMb, 1),
      ],
      [
        'after mount + settle (MB)',
        (cell) => stat(cell, (m) => m.memory.afterMountMb, 1),
      ],
      ['growth (MB)', (cell) => stat(cell, (m) => m.memory.mountDeltaMb, 1)],
      [
        '2 s after unmount (MB)',
        (cell) => stat(cell, (m) => m.memory.afterUnmountMb, 1),
      ],
      ['drawn', (cell) => stat(cell, (m) => m.mount.onScreen)],
    ],
    memoryRows,
  );
  // Runs left out of the table (no main-thread frames, say) are reported here.
  const problems = memoryRows.flatMap((cell) =>
    cell.problems.map(
      (problem) => `- ${cell.markers} ${cell.library}: ${problem}`,
    ),
  );
  if (problems.length > 0) {
    console.log(`\nChecks:\n${problems.join('\n')}`);
  }
}
