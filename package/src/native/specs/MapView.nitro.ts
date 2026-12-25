import type {
  HybridView,
  HybridViewMethods,
  HybridViewProps,
} from 'react-native-nitro-modules';
import type { Camera } from '../../types/camera';
import type { Coordinate } from '../../types/coordinate';
import type { MapProvider, MapType } from '../../types/map';
import type { Point } from '../../types/point';
import type {
  EdgePadding,
  Region,
  RegionChangeDetails,
  VisibleRegion,
} from '../../types/region';
import type {
  CircleDescriptor,
  ClusterStyleDescriptor,
  MarkerDescriptor,
  OverlayEnteringAnimationDescriptor,
  PolygonDescriptor,
  PolylineDescriptor,
} from './overlays';

export type ApplePoiCategory =
  | 'animalService'
  | 'airport'
  | 'amusementPark'
  | 'aquarium'
  | 'atm'
  | 'automotiveRepair'
  | 'bakery'
  | 'bank'
  | 'baseball'
  | 'basketball'
  | 'beach'
  | 'beauty'
  | 'bowling'
  | 'brewery'
  | 'cafe'
  | 'campground'
  | 'carRental'
  | 'castle'
  | 'conventionCenter'
  | 'distillery'
  | 'evCharger'
  | 'fairground'
  | 'fireStation'
  | 'fishing'
  | 'fitnessCenter'
  | 'foodMarket'
  | 'fortress'
  | 'gasStation'
  | 'golf'
  | 'goKart'
  | 'hiking'
  | 'hospital'
  | 'hotel'
  | 'kayaking'
  | 'landmark'
  | 'laundry'
  | 'library'
  | 'mailbox'
  | 'marina'
  | 'miniGolf'
  | 'movieTheater'
  | 'museum'
  | 'musicVenue'
  | 'nationalMonument'
  | 'nationalPark'
  | 'nightlife'
  | 'park'
  | 'parking'
  | 'pharmacy'
  | 'planetarium'
  | 'playground'
  | 'police'
  | 'postOffice'
  | 'publicTransport'
  | 'religiousSite'
  | 'restaurant'
  | 'restroom'
  | 'rockClimbing'
  | 'rvPark'
  | 'school'
  | 'skatePark'
  | 'skating'
  | 'skiing'
  | 'soccer'
  | 'spa'
  | 'stadium'
  | 'store'
  | 'surfing'
  | 'swimming'
  | 'tennis'
  | 'theater'
  | 'university'
  | 'volleyball'
  | 'winery'
  | 'zoo'
  | 'unknown';

/**
 * How the {@linkcode NativePoiFilter} treats its categories.
 */
export type PoiFilterMode = 'all' | 'none' | 'include' | 'exclude';

/**
 * The `pointsOfInterest` prop as MapKit gets it. `categories` is read only for
 * `include` and `exclude`.
 */
export interface NativePoiFilter {
  mode: PoiFilterMode;
  categories: ApplePoiCategory[];
}

/**
 * Native MapKit presentation for a selected point of interest (iOS 18+).
 *
 * Mirrors the `MKSelectionAccessory.mapItemDetail(_:)` presentation styles.
 */
/**
 * What a press on a marker cluster does after `onClusterPress` fires.
 *
 * - `'zoom'` moves the camera to fit the cluster's markers.
 * - `'none'` leaves the camera where it is.
 */
export type ClusterPressBehavior = 'zoom' | 'none';

export type ApplePoiDetailPresentation =
  'automatic' | 'callout' | 'sheet' | 'openInMaps';

export interface NativePoiPressEvent {
  provider: MapProvider;
  coordinate: Coordinate;
  name?: string;
  category?: ApplePoiCategory;
  rawCategory?: string;
  placeId?: string;
}

/** A cluster that `renderCluster` draws as a live `MarkerView`. */
export interface NativeMarkerViewCluster {
  id: string;
  coordinate: Coordinate;
  markerIds: string[];
}

/**
 * Which live `MarkerView` hosts the native clustering and viewport pipeline
 * currently shows. Sent only when that set changes, never per camera frame.
 */
export interface NativeMarkerViewRenderState {
  markerIds: string[];
  clusters: NativeMarkerViewCluster[];
}

/**
 * Native props for the {@linkcode MapView} Nitro HybridView.
 *
 * @see {@linkcode MapView}
 */
export interface MapViewProps extends HybridViewProps {
  /** Native rendering backend for the map view. */
  provider?: MapProvider;

  /** Google Cloud Map ID for cloud-based Google Maps styling. */
  googleMapId?: string;

  /**
   * The visual style of the map.
   *
   * @see {@linkcode MapType}
   */
  mapType: MapType;

  /** Initial or controlled region. */
  region?: Region;

  /** Initial or controlled camera position. */
  camera?: Camera;

  /** Whether the user can scroll/pan the map. */
  scrollEnabled?: boolean;

  /** Whether the user can zoom the map. */
  zoomEnabled?: boolean;

  /** Whether the user can rotate the map. */
  rotateEnabled?: boolean;

  /** Whether the user can tilt/pitch the map. */
  pitchEnabled?: boolean;

  /** Whether to show the user's current location on the map. */
  showsUserLocation?: boolean;

  /** Whether the map camera should follow the user's location. */
  followsUserLocation?: boolean;

  /** Whether to show the compass control. */
  showsCompass?: boolean;

  /** Whether to show the scale control (iOS only). */
  showsScale?: boolean;

  /** Whether the Google Maps toolbar appears when a marker is selected (Android only). */
  toolbarEnabled?: boolean;

  /**
   * Native MapKit detail presentation for selected points of interest
   * (Apple MapKit only, iOS 18+). Omit to disable.
   */
  applePoiDetailPresentation?: ApplePoiDetailPresentation;

  /**
   * Custom map style as a JSON string (full support on Android; curated subset on iOS 16+).
   * On Google Maps it already holds the rules generated for `pointsOfInterest`.
   */
  customMapStyle?: string;

  /**
   * Points of interest MapKit shows (Apple MapKit only). Beats the POI rules
   * read from `customMapStyle`. Omit to keep them.
   */
  applePoiFilter?: NativePoiFilter;

  /** Whether to cluster nearby markers. */
  clusteringEnabled?: boolean;

  /** Whether clusters are drawn by `renderCluster` instead of the SDK badge. */
  customClusterViews?: boolean;

  /** Receives the displayed live marker set whenever it changes. */
  onMarkerViewRenderState?: (state: NativeMarkerViewRenderState) => void;

  /** What a cluster press does after `onClusterPress` fires. Defaults to `'zoom'`. */
  clusterPressBehavior?: ClusterPressBehavior;

  /** Padding applied to map edges, in density-independent pixels. */
  mapPadding?: EdgePadding;

  /** Default entering animation for marker overlays. */
  markerEnteringAnimation?: OverlayEnteringAnimationDescriptor;

  /** Entering animation for marker clusters. */
  clusterEnteringAnimation?: OverlayEnteringAnimationDescriptor;

  /** How the cluster badge looks. */
  clusterStyle?: ClusterStyleDescriptor;

  /** Called once when a region change begins, whoever started it. */
  onRegionChange?: (region: Region, details: RegionChangeDetails) => void;

  /** Called once when a region change ends, whoever started it. */
  onRegionChangeComplete?: (
    region: Region,
    details: RegionChangeDetails,
  ) => void;

  /** Called when the map is ready to use. */
  onMapReady?: () => void;

  /** Called when the user presses the map. */
  onPress?: (coordinate: Coordinate) => void;

  /** Called when the user presses a provider-owned point of interest. */
  onPoiPress?: (event: NativePoiPressEvent) => void;

  /** Called when the user long-presses the map. */
  onLongPress?: (coordinate: Coordinate) => void;

  /** Marker overlays to render on the map. */
  markers?: MarkerDescriptor[];

  /** Polyline overlays to render on the map. */
  polylines?: PolylineDescriptor[];

  /** Polygon overlays to render on the map. */
  polygons?: PolygonDescriptor[];

  /** Circle overlays to render on the map. */
  circles?: CircleDescriptor[];

  /** Called when a marker is pressed. */
  onMarkerPress?: (id: string) => void;

  /** Called when a marker drag ends. */
  onMarkerDragEnd?: (id: string, coordinate: Coordinate) => void;

  /** Called when a polyline is pressed. */
  onPolylinePress?: (id: string) => void;

  /** Called when a polygon is pressed. */
  onPolygonPress?: (id: string) => void;

  /** Called when a circle is pressed. */
  onCirclePress?: (id: string) => void;

  /** Called when a marker cluster is pressed. */
  onClusterPress?: (markerIds: string[], coordinate: Coordinate) => void;
}

/**
 * Imperative native methods for the {@linkcode MapView} Nitro HybridView,
 * callable through `hybridRef`.
 *
 * @see {@linkcode MapView}
 */
export interface MapViewMethods extends HybridViewMethods {
  /**
   * Returns the current camera position.
   *
   * Named `fetchCamera` in the Nitro spec to avoid colliding with the `camera`
   * prop accessor (`getCamera`/`setCamera`) in generated C++ bindings.
   */
  fetchCamera(): Promise<Camera>;

  /**
   * Sets the camera position immediately. Resolves once the move is done, which
   * for a non-animated move is right away.
   *
   * Named `applyCamera` in the Nitro spec to avoid colliding with the `camera`
   * prop accessor (`getCamera`/`setCamera`) in generated C++ bindings.
   */
  applyCamera(camera: Camera): Promise<void>;

  /**
   * Animates the camera to the given position, over `duration` milliseconds -
   * 250 when omitted, a jump for 0. Resolves once the camera has arrived, or
   * once the animation is cut short.
   */
  animateCamera(camera: Camera, duration?: number): Promise<void>;

  /**
   * Animates the camera to frame the given region, over `duration`
   * milliseconds - 250 when omitted, a jump for 0. Resolves once the camera has
   * arrived, or once the animation is cut short.
   */
  animateToRegion(region: Region, duration?: number): Promise<void>;

  /** Returns the currently visible geographic region. */
  getVisibleRegion(): Promise<VisibleRegion>;

  /**
   * Fits the camera to show all given coordinates with optional edge padding.
   * Resolves once the camera has arrived, or once the animation is cut short.
   */
  fitToCoordinates(
    coordinates: Coordinate[],
    padding?: EdgePadding,
    animated?: boolean,
  ): Promise<void>;

  /**
   * Returns where the map draws a coordinate, in density-independent pixels
   * from the top-left corner of the map view.
   */
  pointForCoordinate(coordinate: Coordinate): Promise<Point>;

  /**
   * Returns the coordinate under a point given in density-independent pixels
   * from the top-left corner of the map view.
   */
  coordinateForPoint(point: Point): Promise<Coordinate>;
}

/**
 * Nitro HybridView for the native map.
 *
 * Backed by `HybridMapView` in Swift (iOS) and Kotlin (Android), and bridged
 * to React via `getHostComponent`.
 *
 * @see {@linkcode MapViewProps}
 * @see {@linkcode MapViewMethods}
 */
export type MapView = HybridView<MapViewProps, MapViewMethods>;
