import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { isClusterFeature, useClusterer } from 'react-native-clusterer';
import { useMarkerCommitStamp, type BenchMapProps } from './BenchMap';
import { useRnMapsHandle } from './RnMapsBench';

interface PointProperties {
  id: number;
}

/**
 * react-native-maps with react-native-clusterer, as its README sets it up:
 * `useClusterer` over the region from `onRegionChangeComplete`, one
 * `<Marker>` per point or cluster in view, a React view as the cluster badge.
 * Default Supercluster options (radius 40, max zoom 16).
 */
export function RnMapsClusterBench({
  ref,
  coordinates,
  region: initialRegion,
  onMapReady,
  onRegionChangeComplete,
  onMarkersCommitted,
}: BenchMapProps) {
  const mapRef = useRnMapsHandle(ref);
  const { width, height } = useWindowDimensions();
  const mapDimensions = useMemo(() => ({ width, height }), [width, height]);
  const [region, setRegion] = useState<Region>(initialRegion);

  const features = useMemo(
    () =>
      coordinates.map((coordinate, index) => ({
        type: 'Feature' as const,
        geometry: {
          type: 'Point' as const,
          coordinates: [coordinate.longitude, coordinate.latitude],
        },
        properties: { id: index } as PointProperties,
      })),
    [coordinates],
  );

  const [points] = useClusterer(features, mapDimensions, region);

  const onRegionChange = useCallback(
    (next: Region) => {
      setRegion(next);
      onRegionChangeComplete();
    },
    [onRegionChangeComplete],
  );

  return (
    <MapView
      ref={mapRef}
      style={StyleSheet.absoluteFill}
      initialRegion={initialRegion}
      onMapReady={onMapReady}
      onRegionChangeComplete={onRegionChange}
    >
      <ClusterMarkers points={points} onMarkersCommitted={onMarkersCommitted} />
    </MapView>
  );
}

type Points = ReturnType<typeof useClusterer<PointProperties>>[0];

/** The points and clusters in view; times each commit of a new set. */
function ClusterMarkers({
  points,
  onMarkersCommitted,
}: {
  points: Points;
  onMarkersCommitted: (renderStartedAt: number) => void;
}) {
  useMarkerCommitStamp(points, onMarkersCommitted);
  return points.map((point) => {
    const [longitude, latitude] = point.geometry.coordinates;
    if (isClusterFeature(point)) {
      return (
        <Marker
          key={`cluster-${point.properties.cluster_id}`}
          coordinate={{ latitude, longitude }}
        >
          <View style={styles.badge}>
            <Text style={styles.count}>
              {point.properties.point_count_abbreviated}
            </Text>
          </View>
        </Marker>
      );
    }
    return (
      <Marker
        key={`point-${point.properties.id}`}
        coordinate={{ latitude, longitude }}
      />
    );
  });
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 6,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: 'white',
    backgroundColor: '#1f6fe5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: { color: 'white', fontWeight: '600', fontSize: 13 },
});
