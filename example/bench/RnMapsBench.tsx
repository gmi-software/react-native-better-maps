import { useImperativeHandle, useRef, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import {
  useMarkerCommitStamp,
  type BenchMapHandle,
  type BenchMapProps,
} from './BenchMap';
import type { BenchCoordinate } from './dataset';

/** The camera calls both react-native-maps components share. */
export function useRnMapsHandle(ref: Ref<BenchMapHandle>) {
  const mapRef = useRef<MapView>(null);
  useImperativeHandle(
    ref,
    () => ({
      // react-native-maps 1.29.11 on iOS (new architecture) drops `duration`:
      // RNMapsMapView calls `setCamera:animated:YES`, so MapKit picks the
      // duration. It is passed anyway, as an app would.
      animateCamera: (camera, durationMs) =>
        mapRef.current?.animateCamera(camera, { duration: durationMs }),
      getCamera: async () => {
        const camera = await mapRef.current!.getCamera();
        return { center: camera.center, altitude: camera.altitude ?? 0 };
      },
    }),
    [],
  );
  return mapRef;
}

// No `provider` prop: Apple Maps on iOS, the same backend as BetterMapsBench.
export function RnMapsBench({
  ref,
  coordinates,
  region,
  onMapReady,
  onRegionChangeComplete,
  onMarkersCommitted,
}: BenchMapProps) {
  const mapRef = useRnMapsHandle(ref);
  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      initialRegion={region}
      onMapReady={onMapReady}
      onRegionChangeComplete={onRegionChangeComplete}
    >
      <MarkerList
        coordinates={coordinates}
        onMarkersCommitted={onMarkersCommitted}
      />
    </MapView>
  );
}

/**
 * The markers, in a component of their own only to time their commit:
 * react-native-maps renders its children once the map is ready.
 */
function MarkerList({
  coordinates,
  onMarkersCommitted,
}: {
  coordinates: readonly BenchCoordinate[];
  onMarkersCommitted: (renderStartedAt: number) => void;
}) {
  useMarkerCommitStamp(coordinates, onMarkersCommitted);
  return coordinates.map((coordinate, index) => (
    // Marker i is the same point in every update and the list never
    // reorders: the index is its id (the `markers` variant uses it too).
    // react-doctor-disable-next-line react-doctor/no-array-index-as-key
    <Marker key={index} coordinate={coordinate} />
  ));
}
