import { StyleSheet } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { BENCH_REGION, type BenchCoordinate } from './dataset';

// No `provider` prop: Apple Maps on iOS, the same backend as BetterMapsBench.
export function RnMapsBench({
  coordinates,
  onMapReady,
}: {
  coordinates: readonly BenchCoordinate[];
  onMapReady: () => void;
}) {
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      initialRegion={BENCH_REGION}
      onMapReady={onMapReady}
    >
      {coordinates.map((coordinate, index) => (
        <Marker key={index} coordinate={coordinate} />
      ))}
    </MapView>
  );
}
