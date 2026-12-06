import { StyleSheet } from 'react-native';
import { MapView, Marker } from 'react-native-better-maps';
import { BENCH_REGION, type BenchCoordinate } from './dataset';

export function BetterMapsBench({
  coordinates,
  onMapReady,
}: {
  coordinates: readonly BenchCoordinate[];
  onMapReady: () => void;
}) {
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      provider="apple"
      region={BENCH_REGION}
      onMapReady={onMapReady}
    >
      {coordinates.map((coordinate, index) => (
        <Marker key={index} coordinate={coordinate} />
      ))}
    </MapView>
  );
}
