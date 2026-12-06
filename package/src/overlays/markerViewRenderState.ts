import type {
  NativeMarkerViewCluster,
  NativeMarkerViewRenderState,
} from '../native/specs/MapView.nitro';
import { smallestLongitudeArc, wrapLongitude } from '../region/longitudeArc';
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

/**
 * Past this many degrees of longitude a fit shows the whole world on any
 * screen, so padding stops there. It also keeps the points that describe the
 * arc down to a handful.
 */
const CLUSTER_ZOOM_MAXIMUM_PADDED_LONGITUDE_DELTA = 320;

const STEP_MARGIN = 1e-9;

function clampLatitude(latitude: number): number {
  return Math.min(Math.max(latitude, -90), 90);
}

/**
 * The points a cluster press fits: the members' bounds around the same
 * centre, each axis scaled by 1.6 and at least 0.01 degrees wide. A press on a
 * default cluster badge frames the cluster the same way natively
 * (`ClusterZoomSpan` on iOS, `LatLngBounds+ClusterZoom.kt` on Android).
 *
 * Longitudes are read by the smallest arc through them, here and in the
 * native `fitToCoordinates`, so a cluster on both sides of the antimeridian
 * frames the strip around it. Two corners can only describe an arc under 180
 * degrees that way, so a wider one gets points along it, each step shorter
 * than the gap the arc leaves.
 */
export function clusterZoomCoordinates(
  coordinates: readonly Coordinate[],
): Coordinate[] | null {
  const members = smallestLongitudeArc(
    coordinates.map(({ longitude }) => longitude),
  );
  if (members == null) {
    return null;
  }
  let minLatitude = Infinity;
  let maxLatitude = -Infinity;
  for (const { latitude } of coordinates) {
    minLatitude = Math.min(minLatitude, latitude);
    maxLatitude = Math.max(maxLatitude, latitude);
  }
  const centerLatitude = (minLatitude + maxLatitude) / 2;
  const halfLatitude = clusterZoomDelta(maxLatitude - minLatitude) / 2;
  const longitudeDelta = Math.max(
    members.span,
    Math.min(
      clusterZoomDelta(members.span),
      CLUSTER_ZOOM_MAXIMUM_PADDED_LONGITUDE_DELTA,
    ),
  );
  const west = members.west + members.span / 2 - longitudeDelta / 2;
  // The margin keeps a step clearly shorter than the gap: at a step equal to
  // it within rounding, the two read as a tie and the fit takes the other side.
  const steps =
    Math.floor(longitudeDelta / (360 - longitudeDelta) + STEP_MARGIN) + 1;

  const points: Coordinate[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const latitude =
      step === 0
        ? centerLatitude - halfLatitude
        : step === steps
          ? centerLatitude + halfLatitude
          : centerLatitude;
    points.push({
      latitude: clampLatitude(latitude),
      longitude: wrapLongitude(west + (longitudeDelta * step) / steps),
    });
  }
  return points;
}
