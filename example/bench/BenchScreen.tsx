import { useCallback, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { BetterMapsBench } from './BetterMapsBench';
import { benchLog, type BenchConfig } from './config';
import { benchCoordinates } from './dataset';
import { RnMapsBench } from './RnMapsBench';

/** Mounts one library's map with the bench markers and logs mount → onMapReady. */
export function BenchScreen({ config }: { config: BenchConfig }) {
  const [coordinates] = useState(() => benchCoordinates(config.markers));
  // Taken after the dataset exists and before either map renders.
  const [mountedAt] = useState(() => performance.now());
  const reported = useRef(false);
  const [readyMs, setReadyMs] = useState<number | null>(null);

  const onMapReady = useCallback(() => {
    if (reported.current) {
      return;
    }
    reported.current = true;
    const mountToMapReadyMs =
      Math.round((performance.now() - mountedAt) * 10) / 10;
    benchLog('MAP_READY', {
      library: config.library,
      markers: config.markers,
      platform: Platform.OS,
      mountToMapReadyMs,
    });
    setReadyMs(mountToMapReadyMs);
  }, [config, mountedAt]);

  const Map = config.library === 'better' ? BetterMapsBench : RnMapsBench;
  return (
    <View style={styles.container}>
      <Map coordinates={coordinates} onMapReady={onMapReady} />
      <Text style={styles.status} testID="bench-status">
        {config.library} · {config.markers} markers · onMapReady{' '}
        {readyMs == null ? '…' : `${readyMs} ms`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  status: {
    position: 'absolute',
    top: 64,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.7)',
    color: 'white',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
});
