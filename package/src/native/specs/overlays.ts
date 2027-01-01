import type { Coordinate } from '../../types/coordinate';

/**
 * Where a marker image came from. Stamped by `resolveMarkerImage`, never read from user
 * input: a development build resolves a `require()`d asset to a Metro packager URL, whose
 * host is indistinguishable from the private addresses the Android policy blocks.
 */
export type MarkerImageOrigin = 'bundled' | 'remote';

export interface MarkerImage {
  uri: string;
  /** Display width in dp. Used only together with `height`; both win over `scale`. */
  width?: number;
  /** Display height in dp. Used only together with `width`; both win over `scale`. */
  height?: number;
  /**
   * Pixels per dp of the bitmap, e.g. `2` for an `@2x` image. Without `width`/`height`, the
   * image draws at its pixel size divided by `scale`.
   */
  scale?: number;

  /** Absent means user-supplied — the Android remote host policy applies. */
  origin?: MarkerImageOrigin;
}

export type MarkerImageSource = number | MarkerImage;

/**
 * Serialized `clusterStyle` passed to the native map view. Colors are hex strings, the same as
 * every other color the library passes; `image` has been through `resolveMarkerImage`.
 */
export interface ClusterStyleDescriptor {
  backgroundColor?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  image?: MarkerImage;
}

/** Anchor point on the marker image (0..1). */
export interface MarkerAnchor {
  x: number;
  y: number;
}

/** Point offset in density-independent pixels. */
export interface MarkerPoint {
  x: number;
  y: number;
}

export type OverlayEnteringAnimationKind =
  | 'none'
  | 'system'
  | 'fade'
  | 'fade-scale';

export type OverlayEnteringAnimationReduceMotion = 'system' | 'never';

/**
 * Serialized entering animation config passed to native map providers.
 */
export interface OverlayEnteringAnimationDescriptor {
  /** Resolved animation kind. */
  kind: OverlayEnteringAnimationKind;

  /** Animation duration in milliseconds. */
  duration?: number;

  /** Delay before starting the animation, in milliseconds. */
  delay?: number;

  /** Whether system Reduced Motion settings should disable the animation. */
  reduceMotion?: OverlayEnteringAnimationReduceMotion;
}

/**
 * Serialized marker overlay passed to the native map view.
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

  /**
   * Drawn by a live `MarkerView` host instead of the SDK. Native clustering and
   * viewport filtering still place it; the SDK draws nothing for it.
   */
  liveView?: boolean;

  /** Custom marker image. */
  image?: MarkerImage;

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
  enteringAnimation?: OverlayEnteringAnimationDescriptor;
}

/**
 * Serialized polyline overlay passed to the native map view.
 */
export interface PolylineDescriptor {
  /** Unique identifier for the polyline. */
  id: string;

  /** Ordered list of coordinates forming the polyline. */
  coordinates: Coordinate[];

  /** Stroke color in hex format (e.g. '#FF0000'). */
  strokeColor?: string;

  /** Stroke width in density-independent pixels. */
  strokeWidth?: number;

  /** Drawing order relative to other map overlays. */
  zIndex?: number;

  /** Whether taps on the polyline reach `onPolylinePress`. Defaults to `false`. */
  tappable?: boolean;
}

/**
 * Serialized polygon overlay passed to the native map view.
 */
export interface PolygonDescriptor {
  /** Unique identifier for the polygon. */
  id: string;

  /** Ordered list of coordinates forming the polygon exterior boundary. */
  coordinates: Coordinate[];

  /** Interior polygon boundaries that remain unfilled. */
  holes?: Coordinate[][];

  /** Fill color in hex format (e.g. '#FF000080'). */
  fillColor?: string;

  /** Stroke color in hex format. */
  strokeColor?: string;

  /** Stroke width in density-independent pixels. */
  strokeWidth?: number;

  /** Drawing order relative to other map overlays. */
  zIndex?: number;

  /** Whether taps on the polygon reach `onPolygonPress`. Defaults to `false`. */
  tappable?: boolean;
}

/**
 * Serialized circle overlay passed to the native map view.
 */
export interface CircleDescriptor {
  /** Unique identifier for the circle. */
  id: string;

  /** Center coordinate of the circle. */
  center: Coordinate;

  /** Radius in meters. */
  radius: number;

  /** Fill color in hex format. */
  fillColor?: string;

  /** Stroke color in hex format. */
  strokeColor?: string;

  /** Stroke width in density-independent pixels. */
  strokeWidth?: number;

  /** Drawing order relative to other map overlays. */
  zIndex?: number;

  /** Whether taps on the circle reach `onCirclePress`. Defaults to `false`. */
  tappable?: boolean;
}
