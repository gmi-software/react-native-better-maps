import {
  cloneElement,
  useCallback,
  useImperativeHandle,
  useMemo,
  useState,
  type ReactElement,
  type Ref,
} from 'react';
import { runWithValidCamera } from '../camera/runWithValidCamera';
import { useCollectedOverlays } from '../hooks/useCollectedOverlays';
import { useMapViewCommands } from '../hooks/useMapViewCommands';
import { useNitroCallback } from '../hooks/useNitroCallback';
import { useStableCameraProps } from '../hooks/useStableCameraProps';
import { useStableValue } from '../hooks/useStableValue';
import {
  pointsOfInterestEqual,
  resolveGoogleMapStyle,
  toApplePoiFilter,
} from '../mapStyle/pointsOfInterest';
import { NativeMapView } from '../native/MapViewNative';
import type {
  MapView as NativeMapViewHybrid,
  NativeMarkerViewCluster,
  NativeMarkerViewRenderState,
  NativePoiPressEvent,
} from '../native/specs/MapView.nitro';
import type { MarkerDescriptor } from '../native/specs/overlays';
import {
  isMarkerViewElement,
  markerViewPropsProblem,
} from '../overlays/collectMarkerView';
import {
  circleListsEqual,
  clusterStylesEqual,
  enteringAnimationsEqual,
  markerListsEqual,
  polygonListsEqual,
  polylineListsEqual,
} from '../overlays/descriptorEquality';
import { OverlayType, overlayCallbackKey } from '../overlays/overlayType';
import {
  clusterMemberCoordinates,
  clusterZoomCoordinates,
  markerViewRenderStatesEqual,
} from '../overlays/markerViewRenderState';
import { normalizeClusterStyle } from '../overlays/normalizeClusterStyle';
import { normalizeMarkerDescriptors } from '../overlays/normalizeMarkerDescriptors';
import type { CollectedMarkerView } from '../overlays/overlayCollect';
import { warnOverlay } from '../overlays/warnOverlay';
import {
  normalizeCircleDescriptors,
  normalizePolygonDescriptors,
  normalizePolylineDescriptors,
} from '../overlays/normalizeShapeDescriptors';
import {
  runWithValidCoordinate,
  runWithValidPoint,
} from '../projection/runWithValidInput';
import { resolveMapProvider } from '../providers';
import { resolveFitCoordinates } from '../region/resolveFitCoordinates';
import { runWithValidRegion } from '../region/runWithValidRegion';
import type { Coordinate } from '../types/coordinate';
import type { MapViewProps, PoiPressEvent } from '../types/map';
import type { MapViewRef } from '../types/ref';
import { normalizeEnteringAnimation } from '../utils/enteringAnimation';
import { MarkerViewHostContext } from './MarkerViewHostContext';

/** What a default cluster badge press keeps clear around its fit, per provider. */
const CLUSTER_FIT_PADDING = {
  apple: { top: 0, right: 0, bottom: 0, left: 0 },
  google: { top: 72, right: 72, bottom: 72, left: 72 },
} as const;

/** The live render state of one native map view; another view starts from none. */
interface RenderStateOfView {
  viewKey: string;
  state: NativeMarkerViewRenderState;
}

/**
 * The SDK markers and the live ones, which the native pipeline clusters and
 * filters as one list. A live marker whose id a bulk `markers` entry already
 * has is left out: the collector keeps the ids of children unique, not those
 * of the bulk prop.
 */
function withLiveMarkers(
  markers: MarkerDescriptor[],
  markerViews: CollectedMarkerView[],
  isBulk: boolean,
): MarkerDescriptor[] {
  if (markerViews.length === 0) {
    return markers;
  }
  const bulkIds = isBulk ? new Set(markers.map((marker) => marker.id)) : null;
  const combined = markers.slice();
  for (const markerView of markerViews) {
    if (bulkIds?.has(markerView.id) === true) {
      warnOverlay(
        `MarkerView "${markerView.id}" skipped: a marker in the markers prop has the same id.`,
      );
      continue;
    }
    combined.push(markerView.descriptor);
  }
  return combined;
}

export function MapView({
  ref,
  style,
  children,
  provider,
  googleMapId,
  region,
  camera,
  mapType = 'standard',
  scrollEnabled,
  zoomEnabled,
  rotateEnabled,
  pitchEnabled,
  showsUserLocation,
  followsUserLocation,
  showsCompass,
  showsScale,
  toolbarEnabled,
  applePoiDetailPresentation,
  customMapStyle,
  pointsOfInterest: pointsOfInterestProp,
  clusteringEnabled,
  renderCluster,
  clusterPressBehavior,
  mapPadding,
  markerEnteringAnimation,
  clusterEnteringAnimation,
  clusterStyle: clusterStyleProp,
  markers: markersProp,
  polylines: polylinesProp,
  polygons: polygonsProp,
  circles: circlesProp,
  onRegionChange,
  onRegionChangeComplete,
  onMapReady,
  onPress,
  onPoiPress,
  onLongPress,
  onClusterPress,
  onMarkerPress: onMarkerPressProp,
  onMarkerDragEnd: onMarkerDragEndProp,
  onPolylinePress: onPolylinePressProp,
  onPolygonPress: onPolygonPressProp,
  onCirclePress: onCirclePressProp,
}: MapViewProps & { ref?: Ref<MapViewRef> }) {
  const resolvedProvider = resolveMapProvider(provider);
  // Both are creation-time SDK configuration, so changing either remounts the
  // native view.
  const nativeViewKey = `${resolvedProvider}:${googleMapId ?? ''}`;
  const commands = useMapViewCommands(nativeViewKey);
  const {
    markers: collectedMarkers,
    markerViews: collectedMarkerViews,
    polylines: collectedPolylines,
    polygons: collectedPolygons,
    circles: collectedCircles,
    callbackRegistry,
    hasMarkerPress: hasCollectedMarkerPress,
    hasMarkerDragEnd: hasCollectedMarkerDragEnd,
    hasPolylinePress,
    hasPolygonPress,
    hasCirclePress,
  } = useCollectedOverlays(children);
  const normalizedBulkMarkers = useMemo(
    () =>
      markersProp != null ? normalizeMarkerDescriptors(markersProp) : null,
    [markersProp],
  );
  const normalizedBulkPolylines = useMemo(
    () =>
      polylinesProp != null
        ? normalizePolylineDescriptors(polylinesProp)
        : null,
    [polylinesProp],
  );
  const normalizedBulkPolygons = useMemo(
    () =>
      polygonsProp != null ? normalizePolygonDescriptors(polygonsProp) : null,
    [polygonsProp],
  );
  const normalizedBulkCircles = useMemo(
    () =>
      circlesProp != null ? normalizeCircleDescriptors(circlesProp) : null,
    [circlesProp],
  );

  // Everything below is rebuilt whenever `children`, a bulk prop or an animation
  // prop changes identity - which for inline JSX is every render. Nitro would
  // re-serialize each one across JSI, so hand back the previous value when
  // nothing actually changed.
  const markers = useStableValue(
    withLiveMarkers(
      normalizedBulkMarkers ?? collectedMarkers,
      collectedMarkerViews,
      normalizedBulkMarkers != null,
    ),
    markerListsEqual,
  );
  const polylines = useStableValue(
    normalizedBulkPolylines ?? collectedPolylines,
    polylineListsEqual,
  );
  const polygons = useStableValue(
    normalizedBulkPolygons ?? collectedPolygons,
    polygonListsEqual,
  );
  const circles = useStableValue(
    normalizedBulkCircles ?? collectedCircles,
    circleListsEqual,
  );
  const markerEntering = useStableValue(
    normalizeEnteringAnimation(markerEnteringAnimation),
    enteringAnimationsEqual,
  );
  const clusterEntering = useStableValue(
    normalizeEnteringAnimation(clusterEnteringAnimation),
    enteringAnimationsEqual,
  );
  const clusterStyle = useStableValue(
    normalizeClusterStyle(clusterStyleProp),
    clusterStylesEqual,
  );
  const cameraProps = useStableCameraProps({ region, camera, mapPadding });
  // MapKit filters POIs natively; Google Maps reads them from its style JSON.
  const pointsOfInterest = useStableValue(
    pointsOfInterestProp,
    pointsOfInterestEqual,
  );
  const applePoiFilter = useMemo(
    () =>
      resolvedProvider === 'apple'
        ? toApplePoiFilter(pointsOfInterest)
        : undefined,
    [resolvedProvider, pointsOfInterest],
  );
  const mapStyle = useMemo(
    () =>
      resolvedProvider === 'google'
        ? resolveGoogleMapStyle(pointsOfInterest, customMapStyle, googleMapId)
        : customMapStyle,
    [resolvedProvider, pointsOfInterest, customMapStyle, googleMapId],
  );

  const hasMarkerPress =
    onMarkerPressProp != null || hasCollectedMarkerPress;
  const hasMarkerDragEnd =
    onMarkerDragEndProp != null || hasCollectedMarkerDragEnd;
  const hasPolylinePressHandler =
    onPolylinePressProp != null || hasPolylinePress;
  const hasPolygonPressHandler =
    onPolygonPressProp != null || hasPolygonPress;
  const hasCirclePressHandler =
    onCirclePressProp != null || hasCirclePress;
  const onPoiPressCallback = onPoiPress as
    | ((event: PoiPressEvent) => void)
    | undefined;

  // Which live markers and JSX clusters native shows. It changes as markers
  // cluster, uncluster or leave the viewport, never per camera frame: the
  // native side moves mounted markers on its own.
  const [renderStateOfView, setRenderStateOfView] =
    useState<RenderStateOfView | null>(null);
  // A new native view starts from nothing, also when the map returns to a
  // provider it showed before: the state that view published left with it.
  if (
    renderStateOfView != null &&
    renderStateOfView.viewKey !== nativeViewKey
  ) {
    setRenderStateOfView(null);
  }
  const renderState =
    renderStateOfView?.viewKey === nativeViewKey
      ? renderStateOfView.state
      : null;
  const usesMarkerViews =
    collectedMarkerViews.length > 0 ||
    (renderCluster != null && clusteringEnabled === true);
  const handleMarkerViewRenderState = useCallback(
    (state: NativeMarkerViewRenderState) => {
      setRenderStateOfView((previous) =>
        previous?.viewKey === nativeViewKey &&
        markerViewRenderStatesEqual(previous.state, state)
          ? previous
          : { viewKey: nativeViewKey, state },
      );
    },
    [nativeViewKey],
  );

  // Does what a press on a default cluster badge does natively.
  const pressCluster = useCallback(
    (cluster: NativeMarkerViewCluster) => {
      onClusterPress?.(cluster.markerIds, cluster.coordinate);
      if (clusterPressBehavior === 'none') {
        return Promise.resolve();
      }
      const points = clusterZoomCoordinates(
        clusterMemberCoordinates(cluster.markerIds, markers),
      );
      if (points == null) {
        return Promise.resolve();
      }
      const padding =
        resolvedProvider === 'google'
          ? CLUSTER_FIT_PADDING.google
          : CLUSTER_FIT_PADDING.apple;
      return commands.run((hybrid) =>
        hybrid.fitToCoordinates(points, padding, true),
      );
    },
    [
      clusterPressBehavior,
      commands,
      markers,
      onClusterPress,
      resolvedProvider,
    ],
  );

  const mountedMarkerViews = useMemo(() => {
    if (renderState == null || renderState.markerIds.length === 0) {
      return null;
    }
    const shown = new Set(renderState.markerIds);
    const elements: ReactElement[] = [];
    // In children order, which is also the order they are drawn in.
    for (const markerView of collectedMarkerViews) {
      if (!shown.has(markerView.id)) {
        continue;
      }
      // Keyed by marker id, so React keeps each subtree as others come and go.
      elements.push(
        markerView.element.key === markerView.id
          ? markerView.element
          : cloneElement(markerView.element, { key: markerView.id }),
      );
    }
    return elements;
  }, [collectedMarkerViews, renderState]);

  const clusterViews = useMemo(() => {
    if (
      renderCluster == null ||
      clusteringEnabled !== true ||
      renderState == null ||
      renderState.clusters.length === 0
    ) {
      return null;
    }
    const elements: ReactElement[] = [];
    for (const cluster of renderState.clusters) {
      const element = renderCluster({
        id: cluster.id,
        coordinate: cluster.coordinate,
        count: cluster.markerIds.length,
        markerIds: cluster.markerIds,
        onPress: () => pressCluster(cluster),
      });
      if (element == null) {
        continue;
      }
      if (!isMarkerViewElement(element)) {
        warnOverlay('renderCluster must return a MarkerView or null.');
        continue;
      }
      const props = { ...element.props, coordinate: cluster.coordinate };
      const problem = markerViewPropsProblem(props);
      if (problem != null) {
        warnOverlay(`cluster "${cluster.id}" skipped: ${problem}`);
        continue;
      }
      // Kept under one key while its count and members change.
      elements.push(
        cloneElement(element, {
          key: `cluster:${cluster.id}`,
          coordinate: cluster.coordinate,
        }),
      );
    }
    return elements;
  }, [clusteringEnabled, pressCluster, renderCluster, renderState]);

  const handleHybridRef = useCallback(
    (nativeRef: NativeMapViewHybrid) => {
      commands.attach(nativeRef);
    },
    [commands],
  );

  const handleMarkerPress = useCallback(
    (id: string) => {
      callbackRegistry.current.get(overlayCallbackKey(OverlayType.Marker, id))?.onPress?.();
      onMarkerPressProp?.(id);
    },
    [callbackRegistry, onMarkerPressProp],
  );

  const handleMarkerDragEnd = useCallback(
    (id: string, coordinate: Coordinate) => {
      callbackRegistry.current.get(overlayCallbackKey(OverlayType.Marker, id))?.onDragEnd?.(coordinate);
      onMarkerDragEndProp?.(id, coordinate);
    },
    [callbackRegistry, onMarkerDragEndProp],
  );

  const handlePolylinePress = useCallback(
    (id: string) => {
      callbackRegistry.current.get(overlayCallbackKey(OverlayType.Polyline, id))?.onPress?.();
      onPolylinePressProp?.(id);
    },
    [callbackRegistry, onPolylinePressProp],
  );

  const handlePolygonPress = useCallback(
    (id: string) => {
      callbackRegistry.current.get(overlayCallbackKey(OverlayType.Polygon, id))?.onPress?.();
      onPolygonPressProp?.(id);
    },
    [callbackRegistry, onPolygonPressProp],
  );

  const handleCirclePress = useCallback(
    (id: string) => {
      callbackRegistry.current.get(overlayCallbackKey(OverlayType.Circle, id))?.onPress?.();
      onCirclePressProp?.(id);
    },
    [callbackRegistry, onCirclePressProp],
  );

  const handlePoiPress = useCallback(
    (event: NativePoiPressEvent) => {
      if (event.provider === 'apple') {
        const poiEvent: PoiPressEvent = {
          provider: 'apple',
          coordinate: event.coordinate,
          name: event.name,
          category: event.category ?? 'unknown',
          rawCategory: event.rawCategory,
        };
        onPoiPressCallback?.(poiEvent);
        return;
      }

      if (event.provider === 'google' && event.name != null && event.placeId != null) {
        const poiEvent: PoiPressEvent = {
          provider: 'google',
          coordinate: event.coordinate,
          name: event.name,
          placeId: event.placeId,
        };
        onPoiPressCallback?.(poiEvent);
      }
    },
    [onPoiPressCallback],
  );

  // Nitro's `callback(...)` envelope is a fresh object per call, so each of
  // these is memoized on the handler it wraps. An inline arrow passed by the
  // caller still changes identity every render - that part is theirs to hoist.
  const hybridRefCallback = useNitroCallback(handleHybridRef);
  const onRegionChangeCallback = useNitroCallback(onRegionChange);
  const onRegionChangeCompleteCallback = useNitroCallback(
    onRegionChangeComplete,
  );
  const onMapReadyCallback = useNitroCallback(onMapReady);
  const onPressCallback = useNitroCallback(onPress);
  const onPoiPressNativeCallback = useNitroCallback(
    onPoiPress == null ? undefined : handlePoiPress,
  );
  const onLongPressCallback = useNitroCallback(onLongPress);
  const onClusterPressCallback = useNitroCallback(onClusterPress);
  const onMarkerViewRenderStateCallback = useNitroCallback(
    usesMarkerViews ? handleMarkerViewRenderState : undefined,
  );
  const onMarkerPressCallback = useNitroCallback(
    hasMarkerPress ? handleMarkerPress : undefined,
  );
  const onMarkerDragEndCallback = useNitroCallback(
    hasMarkerDragEnd ? handleMarkerDragEnd : undefined,
  );
  const onPolylinePressCallback = useNitroCallback(
    hasPolylinePressHandler ? handlePolylinePress : undefined,
  );
  const onPolygonPressCallback = useNitroCallback(
    hasPolygonPressHandler ? handlePolygonPress : undefined,
  );
  const onCirclePressCallback = useNitroCallback(
    hasCirclePressHandler ? handleCirclePress : undefined,
  );

  useImperativeHandle(
    ref,
    () => ({
      getCamera: () => commands.run((hybrid) => hybrid.fetchCamera()),
      setCamera: (nextCamera) =>
        runWithValidCamera(nextCamera, () =>
          commands.run((hybrid) => hybrid.applyCamera(nextCamera)),
        ),
      animateCamera: (nextCamera, duration) =>
        runWithValidCamera(nextCamera, () =>
          commands.run((hybrid) => hybrid.animateCamera(nextCamera, duration)),
        ),
      animateToRegion: (nextRegion, duration) =>
        runWithValidRegion(nextRegion, () =>
          commands.run((hybrid) =>
            hybrid.animateToRegion(nextRegion, duration),
          ),
        ),
      getVisibleRegion: () =>
        commands.run((hybrid) => hybrid.getVisibleRegion()),
      fitToCoordinates: (coordinates, padding, animated) =>
        commands.run((hybrid) =>
          hybrid.fitToCoordinates(
            resolveFitCoordinates(coordinates),
            padding,
            animated,
          ),
        ),
      pointForCoordinate: (coordinate) =>
        runWithValidCoordinate(coordinate, () =>
          commands.run((hybrid) => hybrid.pointForCoordinate(coordinate)),
        ),
      coordinateForPoint: (point) =>
        runWithValidPoint(point, () =>
          commands.run((hybrid) => hybrid.coordinateForPoint(point)),
        ),
    }),
    [commands],
  );

  return (
    <NativeMapView
      key={nativeViewKey}
      style={style}
      hybridRef={hybridRefCallback}
      provider={resolvedProvider}
      googleMapId={googleMapId}
      mapType={mapType}
      region={cameraProps.region}
      camera={cameraProps.camera}
      scrollEnabled={scrollEnabled}
      zoomEnabled={zoomEnabled}
      rotateEnabled={rotateEnabled}
      pitchEnabled={pitchEnabled}
      showsUserLocation={showsUserLocation}
      followsUserLocation={followsUserLocation}
      showsCompass={showsCompass}
      showsScale={showsScale}
      toolbarEnabled={toolbarEnabled}
      applePoiDetailPresentation={applePoiDetailPresentation}
      customMapStyle={mapStyle}
      applePoiFilter={applePoiFilter}
      clusteringEnabled={clusteringEnabled}
      customClusterViews={renderCluster != null}
      onMarkerViewRenderState={onMarkerViewRenderStateCallback}
      clusterPressBehavior={clusterPressBehavior}
      mapPadding={cameraProps.mapPadding}
      markerEnteringAnimation={markerEntering}
      clusterEnteringAnimation={clusterEntering}
      clusterStyle={clusterStyle}
      markers={markers}
      polylines={polylines}
      polygons={polygons}
      circles={circles}
      onRegionChange={onRegionChangeCallback}
      onRegionChangeComplete={onRegionChangeCompleteCallback}
      onMapReady={onMapReadyCallback}
      onPress={onPressCallback}
      onPoiPress={onPoiPressNativeCallback}
      onLongPress={onLongPressCallback}
      onClusterPress={onClusterPressCallback}
      onMarkerPress={onMarkerPressCallback}
      onMarkerDragEnd={onMarkerDragEndCallback}
      onPolylinePress={onPolylinePressCallback}
      onPolygonPress={onPolygonPressCallback}
      onCirclePress={onCirclePressCallback}
    >
      {mountedMarkerViews != null || clusterViews != null ? (
        <MarkerViewHostContext.Provider value={true}>
          {mountedMarkerViews}
          {clusterViews}
        </MarkerViewHostContext.Provider>
      ) : null}
    </NativeMapView>
  );
}
