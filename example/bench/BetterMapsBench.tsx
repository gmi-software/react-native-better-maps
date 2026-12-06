import { useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet } from 'react-native';
import {
  MapView,
  Marker,
  type MapViewRef,
  type MarkerDescriptor,
} from 'react-native-better-maps';
import { useMarkerCommitStamp, type BenchMapProps } from './BenchMap';

/**
 * - `children`: one `<Marker>` per coordinate, as react-native-maps code does
 * - `bulk`: the `markers` prop
 * - `cluster`: the `markers` prop with `clusteringEnabled`
 */
export type BetterMapsMode = 'children' | 'bulk' | 'cluster';

export function BetterMapsBench({
  ref,
  coordinates,
  region,
  mode,
  onMapReady,
  onRegionChangeComplete,
  onMarkersCommitted,
}: BenchMapProps & { mode: BetterMapsMode }) {
  const mapRef = useRef<MapViewRef>(null);
  // The markers render inside this component's MapView in the same commit.
  useMarkerCommitStamp(coordinates, onMarkersCommitted);

  useImperativeHandle(
    ref,
    () => ({
      animateCamera: (camera, durationMs) =>
        mapRef.current?.animateCamera(camera, durationMs),
      getCamera: async () => {
        const camera = await mapRef.current!.getCamera();
        return { center: camera.center, altitude: camera.altitude ?? 0 };
      },
    }),
    [],
  );

  const descriptors = useMemo<MarkerDescriptor[] | undefined>(
    () =>
      mode === 'children'
        ? undefined
        : coordinates.map((coordinate, index) => ({
            id: String(index),
            coordinate,
          })),
    [coordinates, mode],
  );

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      provider="apple"
      region={region}
      markers={descriptors}
      clusteringEnabled={mode === 'cluster'}
      onMapReady={onMapReady}
      onRegionChangeComplete={onRegionChangeComplete}
    >
      {mode === 'children'
        ? coordinates.map((coordinate, index) => (
            // Marker i is the same point in every update and the list never
            // reorders: the index is its id (the `markers` variant uses it too).
            // react-doctor-disable-next-line react-doctor/no-array-index-as-key
            <Marker key={index} coordinate={coordinate} />
          ))
        : null}
    </MapView>
  );
}
