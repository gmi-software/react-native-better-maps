import type {
  MarkerAnchor,
  MarkerImage,
  MarkerImageSource,
  MarkerPoint,
} from '../native/specs/overlays';
import type { Coordinate } from './coordinate';

export type { MarkerAnchor, MarkerImage, MarkerImageSource, MarkerPoint };

export type OverlayEnteringAnimationPreset = 'fade' | 'fade-scale';

export type OverlayEnteringAnimationReduceMotion = 'system' | 'never';

export interface OverlayEnteringAnimationConfig {
  /** Cross-provider entering animation preset. */
  preset: OverlayEnteringAnimationPreset;

  /** Animation duration in milliseconds. */
  duration?: number;

  /** Delay before starting the animation, in milliseconds. */
  delay?: number;

  /** Whether system Reduced Motion settings should disable the animation. */
  reduceMotion?: OverlayEnteringAnimationReduceMotion;
}

export type OverlayEnteringAnimation =
  | false
  | 'system'
  | OverlayEnteringAnimationConfig;

/**
 * How the library's cluster badge looks. Every field is optional, and a field left out keeps
 * the default badge's look: a blue gradient circle with a white 2 dp border and a white count.
 */
export interface ClusterStyle {
  /**
   * A flat fill for the circle, as a hex string (`#RGB`, `#RGBA`, `#RRGGBB` or `#RRGGBBAA`).
   * Left out, the circle keeps its blue gradient.
   */
  backgroundColor?: string;

  /** Color of the count, as a hex string. */
  textColor?: string;

  /** Color of the ring along the circle's edge, as a hex string. */
  borderColor?: string;

  /** Width of the ring in dp; `0` draws no ring. */
  borderWidth?: number;

  /**
   * Drawn in place of the circle, its border and its shadow, scaled to fit the badge (34 to
   * 56 dp across, growing with the count), with the count centered on top in `textColor`.
   * The colored badge shows until the image has loaded, and if it fails to.
   */
  image?: MarkerImageSource;
}

/**
 * Descriptor for bulk marker rendering.
 */
export interface MarkerDescriptor {
  /** Unique identifier for the marker. */
  id: string;

  /** Geographic position of the marker. */
  coordinate: Coordinate;

  /** Title displayed in the callout. */
  title?: string;

  /** Subtitle displayed in the callout. */
  subtitle?: string;

  /** Whether the marker is draggable. */
  draggable?: boolean;

  /** Whether the marker participates in clustering when enabled on the map. */
  clusterable?: boolean;

  /** Custom marker image. */
  image?: MarkerImageSource;

  /** Color applied to the default marker when no custom image is set. */
  markerColor?: string;

  /** Anchor point on the image relative to the coordinate (default bottom-center). */
  anchor?: MarkerAnchor;

  /** Additional center offset in dp (iOS-style). */
  centerOffset?: MarkerPoint;

  /** Clockwise rotation in degrees. */
  rotation?: number;

  /** When true, rotate with the map plane instead of staying screen-aligned. */
  flat?: boolean;

  /** Opacity from 0 to 1. */
  opacity?: number;

  /** Drawing order relative to other map overlays. */
  zIndex?: number;

  /** Entering animation override for this marker. */
  enteringAnimation?: OverlayEnteringAnimation;
}

/**
 * Props for a map marker overlay.
 */
export interface MarkerProps {
  /**
   * Identifies the marker across renders, and is what `onMarkerPress`,
   * `onMarkerDragEnd` and `onClusterPress` on `MapView` report. Defaults to
   * the element's React `key`, then to its position among the markers that
   * have neither. Must be unique among the map's markers.
   */
  id?: string;

  /** Geographic position of the marker. Invalid coordinates skip the marker with a development warning. */
  coordinate: Coordinate;

  /** Title displayed in the callout. */
  title?: string;

  /** Subtitle displayed in the callout. */
  subtitle?: string;

  /** Whether the marker is draggable. */
  draggable?: boolean;

  /** Whether the marker participates in clustering when enabled on the map. */
  clusterable?: boolean;

  /** Custom marker image. */
  image?: MarkerImageSource;

  /** Color applied to the default marker when no custom image is set. */
  markerColor?: string;

  /** Drawing order relative to other map overlays. */
  zIndex?: number;

  /** Anchor point on the image relative to the coordinate (default bottom-center). */
  anchor?: MarkerAnchor;

  /** Additional center offset in dp (iOS-style). */
  centerOffset?: MarkerPoint;

  /** Clockwise rotation in degrees. */
  rotation?: number;

  /** When true, rotate with the map plane instead of staying screen-aligned. */
  flat?: boolean;

  /** Opacity from 0 to 1. */
  opacity?: number;

  /** Entering animation override for this marker. */
  enteringAnimation?: OverlayEnteringAnimation;

  /** Called when the marker is pressed. */
  onPress?: () => void;

  /** Called when the marker drag ends. */
  onDragEnd?: (coordinate: Coordinate) => void;
}

/**
 * Props for a polyline overlay.
 */
export interface PolylineProps {
  /**
   * Identifies the polyline across renders, and is what `onPolylinePress` on
   * `MapView` reports. Defaults to the element's React `key`, then to its
   * position among the polylines that have neither. Must be unique among the
   * map's polylines.
   */
  id?: string;

  /** Ordered list of coordinates forming the polyline. Invalid coordinates or fewer than 2 points skip the polyline with a development warning. */
  coordinates: Coordinate[];

  /** Stroke color in hex format (e.g. '#FF0000'). */
  strokeColor?: string;

  /** Stroke width in density-independent pixels. */
  strokeWidth?: number;

  /** Drawing order relative to other map overlays. Google providers only; Apple MapKit does not expose shape overlay z-ordering. */
  zIndex?: number;

  /**
   * Whether taps on the polyline fire its `onPress` and `MapView`'s
   * `onPolylinePress`. Taps on a polyline that is not tappable pass through to
   * `MapView`'s `onPress`. Defaults to `true` when `onPress` is set, `false`
   * otherwise.
   */
  tappable?: boolean;

  /** Called when the polyline is pressed. */
  onPress?: () => void;
}

/**
 * Props for a polygon overlay.
 */
export interface PolygonProps {
  /**
   * Identifies the polygon across renders, and is what `onPolygonPress` on
   * `MapView` reports. Defaults to the element's React `key`, then to its
   * position among the polygons that have neither. Must be unique among the
   * map's polygons.
   */
  id?: string;

  /** Ordered list of coordinates forming the polygon boundary. Invalid coordinates or fewer than 3 points skip the polygon with a development warning. */
  coordinates: Coordinate[];

  /** Interior polygon boundaries that remain unfilled. */
  holes?: Coordinate[][];

  /** Fill color in hex format (e.g. '#FF000080'). */
  fillColor?: string;

  /** Stroke color in hex format. */
  strokeColor?: string;

  /** Stroke width in density-independent pixels. */
  strokeWidth?: number;

  /** Drawing order relative to other map overlays. Google providers only; Apple MapKit does not expose shape overlay z-ordering. */
  zIndex?: number;

  /**
   * Whether taps on the polygon fire its `onPress` and `MapView`'s
   * `onPolygonPress`. Taps on a polygon that is not tappable pass through to
   * `MapView`'s `onPress`. Defaults to `true` when `onPress` is set, `false`
   * otherwise.
   */
  tappable?: boolean;

  /** Called when the polygon is pressed. */
  onPress?: () => void;
}

/**
 * Props for a circle overlay.
 */
export interface CircleProps {
  /**
   * Identifies the circle across renders, and is what `onCirclePress` on
   * `MapView` reports. Defaults to the element's React `key`, then to its
   * position among the circles that have neither. Must be unique among the
   * map's circles.
   */
  id?: string;

  /** Center coordinate of the circle. An invalid center skips the circle with a development warning. */
  center: Coordinate;

  /** Radius in meters. A non-finite or negative radius skips the circle with a development warning. */
  radius: number;

  /** Fill color in hex format. */
  fillColor?: string;

  /** Stroke color in hex format. */
  strokeColor?: string;

  /** Stroke width in density-independent pixels. */
  strokeWidth?: number;

  /**
   * Drawing order relative to other polyline, polygon, and circle overlays.
   * Apple MapKit does not support z-ordering for shape overlays, so this has
   * no effect on Apple Maps. Google Maps on iOS stores the value as a 32-bit
   * integer, so fractional values are truncated there, and values that
   * truncate to the same integer have no defined relative order. Google Maps
   * on Android stores it as a 32-bit float.
   */
  zIndex?: number;

  /**
   * Whether taps on the circle fire its `onPress` and `MapView`'s
   * `onCirclePress`. Taps on a circle that is not tappable pass through to
   * `MapView`'s `onPress`. Defaults to `true` when `onPress` is set, `false`
   * otherwise.
   */
  tappable?: boolean;

  /** Called when the circle is pressed. */
  onPress?: () => void;
}
