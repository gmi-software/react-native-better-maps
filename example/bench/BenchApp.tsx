import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type Ref,
} from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { nativeNow } from '../modules/frame-stats';
import type { BenchMapHandle } from './BenchMap';
import { BetterMapsBench } from './BetterMapsBench';
import type { BenchConfig } from './config';
import type { BenchCoordinate, BenchRegion } from './dataset';
import { RnMapsBench } from './RnMapsBench';
import { RnMapsClusterBench } from './RnMapsClusterBench';
import { runSuite, type MapEvents, type Stage } from './scenario';

interface Mounted {
  key: number;
  coordinates: BenchCoordinate[];
  region: BenchRegion;
}

/** Runs the whole suite named by `config` once, then shows "Done". */
export function BenchApp({ config }: { config: BenchConfig }) {
  const [mounted, setMounted] = useState<Mounted | null>(null);
  const [status, setStatus] = useState('Starting');
  const mapRef = useRef<BenchMapHandle>(null);
  // One mutable log for the whole suite; the scenario reads it.
  const [events] = useState<MapEvents>(() => ({
    mapReady: [],
    regionChangeComplete: [],
    markerCommits: [],
  }));
  const commitWaiter = useRef<(() => void) | null>(null);

  useEffect(() => {
    let key = 0;
    const stage: Stage = {
      mount: (request) =>
        new Promise<void>((resolve) => {
          commitWaiter.current = resolve;
          key += 1;
          setMounted({ key, ...request });
        }),
      update: (coordinates) =>
        setMounted((previous) =>
          previous == null ? previous : { ...previous, coordinates },
        ),
      unmount: async () => {
        setMounted(null);
      },
      map: () => mapRef.current,
      events,
      status: setStatus,
    };
    void runSuite(config, stage);
  }, [config, events]);

  const onCommit = () => {
    const resolve = commitWaiter.current;
    commitWaiter.current = null;
    resolve?.();
  };

  return (
    <View style={styles.container}>
      {mounted != null ? (
        <MapHost
          key={mounted.key}
          config={config}
          mounted={mounted}
          mapRef={mapRef}
          events={events}
          onCommit={onCommit}
        />
      ) : null}
      <Text style={styles.status} testID="bench-status">
        {status}
      </Text>
    </View>
  );
}

function MapHost({
  config,
  mounted,
  mapRef,
  events,
  onCommit,
}: {
  config: BenchConfig;
  mounted: Mounted;
  mapRef: Ref<BenchMapHandle>;
  events: MapEvents;
  onCommit: () => void;
}) {
  // Resolves the mount once the map host has committed.
  useLayoutEffect(() => {
    onCommit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Stable callbacks, so a marker update changes no other prop.
  const callbacks = useMemo(
    () => ({
      onMapReady: () => {
        events.mapReady.push(nativeNow());
      },
      onRegionChangeComplete: () => {
        events.regionChangeComplete.push(nativeNow());
      },
      onMarkersCommitted: (renderStartedAt: number) => {
        events.markerCommits.push({
          renderStartedAt,
          committedAt: nativeNow(),
        });
      },
    }),
    [events],
  );
  const props = {
    ref: mapRef,
    coordinates: mounted.coordinates,
    region: mounted.region,
    ...callbacks,
  };
  const cluster = config.suite === 'cluster';

  switch (config.library) {
    case 'rnmaps':
      return cluster ? (
        <RnMapsClusterBench {...props} />
      ) : (
        <RnMapsBench {...props} />
      );
    case 'better-bulk':
      return <BetterMapsBench {...props} mode={cluster ? 'cluster' : 'bulk'} />;
    case 'better':
      return (
        <BetterMapsBench {...props} mode={cluster ? 'cluster' : 'children'} />
      );
  }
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
