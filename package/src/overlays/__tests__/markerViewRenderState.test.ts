import { describe, expect, test } from 'bun:test';
import type { NativeMarkerViewRenderState } from '../../native/specs/MapView.nitro';
import {
  clusterMemberCoordinates,
  clusterZoomCorners,
  markerViewRenderStatesEqual,
} from '../markerViewRenderState';

const state: NativeMarkerViewRenderState = {
  markerIds: ['a', 'b'],
  clusters: [
    {
      id: 'c:grid',
      coordinate: { latitude: 52, longitude: 21 },
      markerIds: ['c', 'd'],
    },
  ],
};

describe('markerViewRenderStatesEqual', () => {
  test('an equivalent state republished by native renders nothing', () => {
    expect(markerViewRenderStatesEqual(state, structuredClone(state))).toBe(
      true,
    );
    expect(markerViewRenderStatesEqual(null, null)).toBe(true);
    expect(markerViewRenderStatesEqual(null, state)).toBe(false);
  });

  test('a marker mounted or unmounted is a change', () => {
    expect(
      markerViewRenderStatesEqual(state, { ...state, markerIds: ['a'] }),
    ).toBe(false);
  });

  test('a cluster that moved or changed members is a change, also at the same count', () => {
    const moved = structuredClone(state);
    moved.clusters[0].coordinate.longitude = 21.5;
    expect(markerViewRenderStatesEqual(state, moved)).toBe(false);

    const swapped = structuredClone(state);
    swapped.clusters[0].markerIds = ['c', 'e'];
    expect(markerViewRenderStatesEqual(state, swapped)).toBe(false);
  });
});

describe('clusterMemberCoordinates', () => {
  test('fits only the members, live and SDK markers alike', () => {
    const first = { latitude: 52.2297, longitude: 21.0122 };
    const second = { latitude: 52.2302, longitude: 21.01285 };

    expect(
      clusterMemberCoordinates(
        ['live', 'sdk'],
        [
          { id: 'outside', coordinate: { latitude: 50, longitude: 20 } },
          { id: 'live', coordinate: first },
          { id: 'sdk', coordinate: second },
        ],
      ),
    ).toEqual([first, second]);
  });

  test('a stale cluster whose members are gone fits nothing', () => {
    expect(
      clusterMemberCoordinates(
        ['removed'],
        [{ id: 'new', coordinate: { latitude: 52, longitude: 21 } }],
      ),
    ).toEqual([]);
  });
});

describe('clusterZoomCorners', () => {
  test("pads the members' spread by 1.6 on each axis around their centre", () => {
    const corners = clusterZoomCorners([
      { latitude: 52, longitude: 21 },
      { latitude: 52.1, longitude: 21.2 },
    ]);
    expect(corners?.[0].latitude).toBeCloseTo(51.97, 10);
    expect(corners?.[1].latitude).toBeCloseTo(52.13, 10);
    expect(corners?.[0].longitude).toBeCloseTo(20.94, 10);
    expect(corners?.[1].longitude).toBeCloseTo(21.26, 10);
  });

  test('members stacked on one coordinate still frame about a kilometre', () => {
    const corners = clusterZoomCorners([
      { latitude: 52, longitude: 21 },
      { latitude: 52, longitude: 21 },
    ]);
    expect(corners?.[0].latitude).toBeCloseTo(51.995, 10);
    expect(corners?.[1].latitude).toBeCloseTo(52.005, 10);
    expect(corners?.[0].longitude).toBeCloseTo(20.995, 10);
    expect(corners?.[1].longitude).toBeCloseTo(21.005, 10);
  });

  test('stays inside the world, which fitToCoordinates requires', () => {
    const corners = clusterZoomCorners([
      { latitude: 89.99, longitude: 179.99 },
      { latitude: 89.999, longitude: 179.999 },
    ]);
    expect(corners?.[1]).toEqual({ latitude: 90, longitude: 180 });
  });

  test('a cluster whose members are gone fits nothing', () => {
    expect(clusterZoomCorners([])).toBeNull();
  });
});
