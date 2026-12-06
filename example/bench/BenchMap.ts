import { useLayoutEffect, type Ref } from 'react';
import { nativeNow } from '../modules/frame-stats';
import type { BenchCamera, BenchCoordinate, BenchRegion } from './dataset';

/** What the scenario drives, the same for every library. */
export interface BenchMapHandle {
  /**
   * Starts an animated camera move. better-maps resolves when the move ends;
   * react-native-maps returns nothing.
   */
  animateCamera(camera: BenchCamera, durationMs: number): Promise<void> | void;
  getCamera(): Promise<BenchCamera>;
}

export interface BenchMapProps {
  ref: Ref<BenchMapHandle>;
  coordinates: readonly BenchCoordinate[];
  region: BenchRegion;
  onMapReady: () => void;
  onRegionChangeComplete: () => void;
  /** Called after each commit that hands the map new markers. */
  onMarkersCommitted: (renderStartedAt: number) => void;
}

/**
 * Reports how long React took to render and commit the markers: from the
 * start of the render of the component that renders them to its layout
 * effect, which runs once the whole subtree, Fabric layout included, has
 * committed. Called by the component that renders the markers, so that
 * react-native-maps, which renders its children only once the map is ready,
 * is timed when its markers commit and not when the empty map does.
 */
export function useMarkerCommitStamp(
  markers: unknown,
  onMarkersCommitted: (renderStartedAt: number) => void,
) {
  const renderStartedAt = nativeNow();
  useLayoutEffect(() => {
    onMarkersCommitted(renderStartedAt);
    // Only commits that change the markers count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers]);
}
