/**
 * Frame math for the map benchmark. The app records raw stamps only; every
 * definition (jank, settle, percentiles) lives here, so changing one needs no
 * new run.
 */

/** One frame: the interval that ended at `end`, and the one the display asked for. */
export interface Frame {
  end: number;
  interval: number;
  expected: number;
}

/** A frame counts as long above this multiple of the display interval. */
export const LONG_FRAME_FACTOR = 1.5;

/** Main-thread frames from display-link timestamps and per-frame expected intervals. */
export function mainFrames(timestamps: number[], expected: number[]): Frame[] {
  const frames: Frame[] = [];
  for (let index = 1; index < timestamps.length; index += 1) {
    frames.push({
      end: timestamps[index],
      interval: timestamps[index] - timestamps[index - 1],
      expected: expected[index - 1] ?? expected[0] ?? 1000 / 60,
    });
  }
  return frames;
}

/** JS-thread frames from `requestAnimationFrame` stamps, judged against `expected`. */
export function jsFrames(stamps: number[], expected: number): Frame[] {
  return mainFrames(
    stamps,
    stamps.map(() => expected),
  );
}

/**
 * Main-thread frames of a window that started at `start`. When the first
 * callback came more than one display interval after `start`, the time before
 * it is a frame of its own: work that held the thread from the start of the
 * window (a mount's first render, for one) would otherwise fall before the
 * first interval. A shorter wait is only where the window fell in the refresh
 * cycle, so it adds no frame.
 */
export function mainFramesFrom(
  start: number,
  timestamps: number[],
  expected: number[],
): Frame[] {
  const interval = expected[0] ?? 1000 / 60;
  if (timestamps.length === 0 || timestamps[0] - start <= interval) {
    return mainFrames(timestamps, expected);
  }
  return mainFrames([start, ...timestamps], [interval, ...expected]);
}

/** `jsFrames` of a window that started at `start`, as `mainFramesFrom`. */
export function jsFramesFrom(
  start: number,
  stamps: number[],
  expected: number,
): Frame[] {
  return jsFrames(
    stamps.length > 0 && stamps[0] - start > expected
      ? [start, ...stamps]
      : stamps,
    expected,
  );
}

export const isLong = (frame: Frame) =>
  frame.interval > frame.expected * LONG_FRAME_FACTOR;

/** Nearest-rank percentile of an ascending sample. */
export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))];
}

export function median(values: number[]): number {
  return percentile(
    [...values].sort((a, b) => a - b),
    50,
  );
}

export interface FrameSummary {
  frames: number;
  /** Display interval the frames were judged against (median). */
  expectedMs: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  /** Frames longer than 1.5× the display interval. */
  longFrames: number;
  longFramePct: number;
  /** Display refreshes that passed without a frame. */
  droppedFrames: number;
  /** Time beyond the display interval, summed: how long the thread was stuck. */
  blockedMs: number;
}

/** Summarizes the frames that ended within [from, to). */
export function summarize(
  frames: Frame[],
  from = -Infinity,
  to = Infinity,
): FrameSummary {
  const window = frames.filter((frame) => frame.end >= from && frame.end < to);
  const intervals = window.map((frame) => frame.interval).sort((a, b) => a - b);
  let longFrames = 0;
  let droppedFrames = 0;
  let blockedMs = 0;
  for (const frame of window) {
    if (isLong(frame)) {
      longFrames += 1;
    }
    droppedFrames += Math.max(
      0,
      Math.round(frame.interval / frame.expected) - 1,
    );
    blockedMs += Math.max(0, frame.interval - frame.expected);
  }
  return {
    frames: window.length,
    expectedMs: median(window.map((frame) => frame.expected)),
    p50: percentile(intervals, 50),
    p95: percentile(intervals, 95),
    p99: percentile(intervals, 99),
    max: intervals[intervals.length - 1] ?? 0,
    longFrames,
    longFramePct: window.length > 0 ? (100 * longFrames) / window.length : 0,
    droppedFrames,
    blockedMs,
  };
}

/**
 * When the threads settle after `from`: the start of the first span of
 * `quietMs` with no long frame on any of the given threads. A long frame that
 * overlaps `from` pushes the start to its end. Returns the time from `from`,
 * or null when no such span fits before the recording ends at `recordedUntil`.
 */
export function settleAfter(
  threads: Frame[][],
  from: number,
  recordedUntil: number,
  quietMs = 1000,
): number | null {
  // By start: long frames of different threads overlap, and one that starts
  // earlier but ends later still breaks the span before the other.
  const long = threads
    .flat()
    .filter((frame) => isLong(frame) && frame.end > from)
    .sort((a, b) => a.end - a.interval - (b.end - b.interval));
  let start = from;
  for (const frame of long) {
    const frameStart = frame.end - frame.interval;
    if (frameStart - start >= quietMs) {
      return start - from;
    }
    start = Math.max(start, frame.end);
  }
  return recordedUntil - start >= quietMs ? start - from : null;
}
