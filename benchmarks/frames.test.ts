import { describe, expect, test } from 'bun:test';
import {
  jsFrames,
  mainFrames,
  percentile,
  settleAfter,
  summarize,
} from './frames';

/** Display-link stamps every `step` ms from `start`, with gaps inserted. */
function stamps(
  start: number,
  count: number,
  step: number,
  gaps: Record<number, number> = {},
) {
  const result: number[] = [];
  let at = start;
  for (let index = 0; index < count; index += 1) {
    at += gaps[index] ?? 0;
    result.push(at);
    at += step;
  }
  return result;
}

describe('summarize', () => {
  test('counts long frames, dropped refreshes and blocked time', () => {
    // 60 Hz, one 100 ms stall before the 11th callback.
    const timestamps = stamps(0, 21, 1000 / 60, { 10: 100 - 1000 / 60 });
    const frames = mainFrames(
      timestamps,
      timestamps.map(() => 1000 / 60),
    );
    const summary = summarize(frames);
    expect(summary.frames).toBe(20);
    expect(summary.longFrames).toBe(1);
    expect(summary.max).toBeCloseTo(100);
    expect(summary.droppedFrames).toBe(5);
    expect(summary.blockedMs).toBeCloseTo(100 - 1000 / 60);
    expect(summary.p50).toBeCloseTo(1000 / 60);
  });

  test('limits the summary to frames that ended in the window', () => {
    const timestamps = stamps(0, 61, 1000 / 60);
    const frames = mainFrames(
      timestamps,
      timestamps.map(() => 1000 / 60),
    );
    // Callbacks every 16.7 ms: those ending at 516.7 … 1000 ms.
    expect(summarize(frames, 508, 1008).frames).toBe(30);
  });
});

describe('percentile', () => {
  test('uses the nearest rank', () => {
    expect(percentile([1, 2, 3, 4], 50)).toBe(2);
    expect(percentile([1, 2, 3, 4], 95)).toBe(4);
    expect(percentile([], 50)).toBe(0);
  });
});

describe('settleAfter', () => {
  const frameMs = 1000 / 60;
  const main = (gaps: Record<number, number>) => {
    const timestamps = stamps(0, 400, frameMs, gaps);
    return mainFrames(
      timestamps,
      timestamps.map(() => frameMs),
    );
  };

  test('is zero when nothing is long', () => {
    expect(settleAfter([main({})], 0, 400 * frameMs)).toBe(0);
  });

  test('starts the quiet span at the end of the last long frame', () => {
    // A 300 ms stall ending at callback 30, a 50 ms stall at callback 60.
    const frames = main({ 30: 300, 60: 50 });
    const settled = settleAfter([frames], 0, frames[frames.length - 1].end);
    const lastLong = frames.findLast((frame) => frame.interval > 60)!;
    expect(lastLong.interval).toBeCloseTo(50 + frameMs);
    expect(settled).toBeCloseTo(lastLong.end);
  });

  test('ignores a long frame after a quiet span', () => {
    // Stall at 10, quiet for > 1 s, stall at 150.
    const frames = main({ 10: 200, 150: 200 });
    const settled = settleAfter([frames], 0, frames[frames.length - 1].end);
    const firstLong = frames.find((frame) => frame.interval > 100)!;
    expect(settled).toBeCloseTo(firstLong.end);
  });

  test('takes long frames from every thread', () => {
    const quietMain = main({});
    const js = jsFrames(stamps(0, 200, frameMs, { 100: 500 }), frameMs);
    const settled = settleAfter([quietMain, js], 1000, 6000)!;
    const jsLong = js.find((frame) => frame.interval > 100)!;
    expect(settled).toBeCloseTo(jsLong.end - 1000);
  });

  test('is null when no quiet span fits in the recording', () => {
    // A stall every 50 callbacks (0.93 s apart) up to the last 0.83 s.
    const frames = main({
      50: 100,
      100: 100,
      150: 100,
      200: 100,
      250: 100,
      300: 100,
      350: 100,
    });
    expect(
      settleAfter([frames], 0, frames[frames.length - 1].end, 1000),
    ).toBeNull();
  });
});
