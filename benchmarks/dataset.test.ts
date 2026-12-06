import { describe, expect, test } from 'bun:test';
import {
  benchCoordinates,
  movedCoordinates,
  sameCoordinates,
  type BenchCoordinate,
} from '../example/bench/dataset';

const flatten = (coordinates: readonly BenchCoordinate[]) =>
  coordinates.flatMap((coordinate) => [
    coordinate.latitude,
    coordinate.longitude,
  ]);

/** The marker state after update tick `last`, as the scenario builds it. */
function stateAfter(count: number, last: number) {
  let state = benchCoordinates(count);
  for (let tick = 0; tick <= last; tick += 1) {
    state = movedCoordinates(state, tick);
  }
  return state;
}

describe('sameCoordinates', () => {
  test('accepts the same state in any marker order', () => {
    const state = stateAfter(100, 10);
    expect(sameCoordinates(flatten([...state].reverse()), state)).toBe(true);
  });

  test('rejects state 8 where state 10 is expected', () => {
    // Groups 0-8 moved north against groups 1-9: the same coordinate sum.
    for (const count of [100, 1000, 2000]) {
      expect(
        sameCoordinates(flatten(stateAfter(count, 8)), stateAfter(count, 10)),
      ).toBe(false);
    }
  });

  test('rejects a missing marker or no map', () => {
    const state = stateAfter(100, 3);
    expect(sameCoordinates(flatten(state.slice(1)), state)).toBe(false);
    expect(sameCoordinates(null, state)).toBe(false);
  });
});
