import type {
  NativeMarkerViewCluster,
  NativeMarkerViewRenderState,
} from '../native/specs/MapView.nitro';
import type { Coordinate } from '../types/coordinate';

function stringListsEqual(left: string[], right: string[]): boolean {
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }
  return true;
}

function clustersEqual(
  left: NativeMarkerViewCluster,
  right: NativeMarkerViewCluster,
): boolean {
  return (
    left.id === right.id &&
    left.coordinate.latitude === right.coordinate.latitude &&
    left.coordinate.longitude === right.coordinate.longitude &&
    stringListsEqual(left.markerIds, right.markerIds)
  );
}

/**
 * Whether two native render states mount the same JSX. Native sorts both lists,
 * so equal states compare element by element. Lets a reinstalled callback that
 * republishes the same state skip a render.
 */
export function markerViewRenderStatesEqual(
  left: NativeMarkerViewRenderState | null,
  right: NativeMarkerViewRenderState | null,
): boolean {
  if (left === right) {
    return true;
  }
  if (left == null || right == null) {
    return false;
  }
  if (
    !stringListsEqual(left.markerIds, right.markerIds) ||
    left.clusters.length !== right.clusters.length
  ) {
    return false;
  }
  for (let index = 0; index < left.clusters.length; index += 1) {
    if (!clustersEqual(left.clusters[index], right.clusters[index])) {
      return false;
    }
  }
  return true;
}

/** Where a cluster's members are now. Members that have since disappeared are left out. */
export function clusterMemberCoordinates(
  markerIds: readonly string[],
  markers: readonly { id: string; coordinate: Coordinate }[],
): Coordinate[] {
  const members = new Set(markerIds);
  const coordinates: Coordinate[] = [];
  for (const marker of markers) {
    if (members.has(marker.id)) {
      coordinates.push(marker.coordinate);
    }
  }
  return coordinates;
}

/** Room around the outermost members, so they don't land on the map's edge. */
const CLUSTER_ZOOM_PADDING_FACTOR = 1.6;

/**
 * The smallest span in degrees, about a kilometre: members stacked on one
 * coordinate spread over nothing, and fitting that would zoom to the maximum.
 */
const CLUSTER_ZOOM_MINIMUM_DELTA = 0.01;

function clusterZoomDelta(spread: number): number {
  return Math.max(
    spread * CLUSTER_ZOOM_PADDING_FACTOR,
    CLUSTER_ZOOM_MINIMUM_DELTA,
  );
}

function clamp(value: number, limit: number): number {
  return Math.min(Math.max(value, -limit), limit);
}

/**
 * The two corners of the area a cluster press fits: the members' bounds around
 * the same centre, each axis scaled by 1.6 and at least 0.01 degrees wide. A
 * press on a default cluster badge frames the cluster the same way natively
 * (`ClusterZoomSpan` on iOS, `LatLngBounds+ClusterZoom.kt` on Android).
 */
export function clusterZoomCorners(
  coordinates: readonly Coordinate[],
): [Coordinate, Coordinate] | null {
  if (coordinates.length === 0) {
    return null;
  }
  let minLatitude = Infinity;
  let maxLatitude = -Infinity;
  let minLongitude = Infinity;
  let maxLongitude = -Infinity;
  for (const { latitude, longitude } of coordinates) {
    minLatitude = Math.min(minLatitude, latitude);
    maxLatitude = Math.max(maxLatitude, latitude);
    minLongitude = Math.min(minLongitude, longitude);
    maxLongitude = Math.max(maxLongitude, longitude);
  }
  const centerLatitude = (minLatitude + maxLatitude) / 2;
  const centerLongitude = (minLongitude + maxLongitude) / 2;
  const halfLatitude = clusterZoomDelta(maxLatitude - minLatitude) / 2;
  const halfLongitude = clusterZoomDelta(maxLongitude - minLongitude) / 2;
  return [
    {
      latitude: clamp(centerLatitude - halfLatitude, 90),
      longitude: clamp(centerLongitude - halfLongitude, 180),
    },
    {
      latitude: clamp(centerLatitude + halfLatitude, 90),
      longitude: clamp(centerLongitude + halfLongitude, 180),
    },
  ];
}
