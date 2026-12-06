import { describe, expect, test } from 'bun:test';
import type { NativeMarkerViewRenderState } from '../../native/specs/MapView.nitro';
import { smallestLongitudeArc, wrapLongitude } from '../../region/longitudeArc';
import type { Coordinate } from '../../types/coordinate';
import {
  clusterMemberCoordinates,
  clusterZoomCoordinates,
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

describe('clusterZoomCoordinates', () => {
  const longitudes = (coordinates: Coordinate[] | null) =>
    (coordinates ?? []).map(({ longitude }) => longitude);

  test("pads the members' spread by 1.6 on each axis around their centre", () => {
    const fit = clusterZoomCoordinates([
      { latitude: 52, longitude: 21 },
      { latitude: 52.1, longitude: 21.2 },
    ]);
    expect(fit).toHaveLength(2);
    expect(fit?.[0]?.latitude).toBeCloseTo(51.97, 10);
    expect(fit?.[1]?.latitude).toBeCloseTo(52.13, 10);
    expect(fit?.[0]?.longitude).toBeCloseTo(20.94, 10);
    expect(fit?.[1]?.longitude).toBeCloseTo(21.26, 10);
  });

  test('members stacked on one coordinate still frame about a kilometre', () => {
    const fit = clusterZoomCoordinates([
      { latitude: 52, longitude: 21 },
      { latitude: 52, longitude: 21 },
    ]);
    expect(fit?.[0]?.latitude).toBeCloseTo(51.995, 10);
    expect(fit?.[1]?.latitude).toBeCloseTo(52.005, 10);
    expect(fit?.[0]?.longitude).toBeCloseTo(20.995, 10);
    expect(fit?.[1]?.longitude).toBeCloseTo(21.005, 10);
  });

  test('frames the 0.3 degrees around members on both sides of the antimeridian', () => {
    const fit = clusterZoomCoordinates([
      { latitude: -17, longitude: 179.9 },
      { latitude: -17.1, longitude: -179.9 },
    ]);
    const arc = smallestLongitudeArc(longitudes(fit));
    expect(arc?.west).toBeCloseTo(179.84, 10);
    expect(arc?.span).toBeCloseTo(0.32, 10);
  });

  test('stays inside the world, which fitToCoordinates requires', () => {
    const fit = clusterZoomCoordinates([
      { latitude: 89.99, longitude: 179.99 },
      { latitude: 89.999, longitude: 179.999 },
    ]);
    for (const { latitude, longitude } of fit ?? []) {
      expect(Math.abs(latitude)).toBeLessThanOrEqual(90);
      expect(Math.abs(longitude)).toBeLessThanOrEqual(180);
    }
    expect(fit?.at(-1)?.latitude).toBe(90);
  });

  // The native fit reads its points by the smallest arc through them, so the
  // points have to sit close enough together to leave the padded arc the
  // smallest one.
  test.each([
    ['0.2 degrees', [0, 0.2], 0.32],
    ['120 degrees', [-60, 60], 192],
    ['120 degrees across the antimeridian', [120, -120], 192],
    ['200 degrees', [-100, 0, 100], 320],
    [
      '340 degrees',
      Array.from({ length: 18 }, (_, index) => -170 + 20 * index),
      340,
    ],
  ])('fits members spread over %s as one arc', (_, members, span) => {
    const fit = clusterZoomCoordinates(
      members.map((longitude) => ({ latitude: 0, longitude })),
    );
    const membersArc = smallestLongitudeArc(members);
    const arc = smallestLongitudeArc(longitudes(fit));
    expect(arc?.span).toBeCloseTo(span, 10);
    const centre = (arc: { west: number; span: number }) =>
      wrapLongitude(arc.west + arc.span / 2);
    expect(centre(arc!)).toBeCloseTo(centre(membersArc!), 10);
  });

  test('keeps a padded arc that rounds to just under 180 degrees on its side', () => {
    const members = [123.75, -123.75000000000003];
    const arc = smallestLongitudeArc(
      longitudes(
        clusterZoomCoordinates(
          members.map((longitude) => ({ latitude: 0, longitude })),
        ),
      ),
    );
    for (const longitude of members) {
      const offset = (((longitude - arc!.west) % 360) + 360) % 360;
      expect(offset).toBeLessThanOrEqual(arc!.span);
    }
  });

  test('a cluster whose members are gone fits nothing', () => {
    expect(clusterZoomCoordinates([])).toBeNull();
  });
});
