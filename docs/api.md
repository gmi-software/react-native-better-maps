# API reference

Every component, type and function is exported from the package root,
`react-native-better-maps`. The [guides](../README.md#documentation) show each
feature in use.

Coordinates are in degrees, screen distances in density-independent pixels
(dp; one exception is [stroke width on Android](#stroke-width-on-android)),
circle radii in meters and durations in milliseconds. Colors are hex strings (`#RGB`, `#RGBA`, `#RRGGBB` or
`#RRGGBBAA`). An optional overlay field set to `null` is treated as left out,
in overlay children and bulk props alike.

## Components

| Component    | Description                                                    |
| ------------ | -------------------------------------------------------------- |
| `MapView`    | The map. Overlays are its direct children                      |
| `Marker`     | A marker drawn by the map SDK: a pin, a tinted pin or an image |
| `MarkerView` | A marker drawn by live React Native content                    |
| `Polyline`   | A line                                                         |
| `Polygon`    | A filled area                                                  |
| `Circle`     | A circle with a radius in meters                               |
| `Geojson`    | GeoJSON data, drawn as markers, polylines and polygons         |

The overlay components render nothing themselves: `MapView` reads their props.
They count only as direct children of `MapView`. Arrays (from `.map`) and
conditional children such as `{show && <Marker … />}` work; an overlay inside a
Fragment or inside your own component is not drawn.

## `MapView` props

`MapView` takes `style`, but no other `View` props: `testID`, `onLayout` and the
accessibility props are not part of `MapViewProps` and are not passed on. It
takes a `ref` of type [`MapViewRef`](#mapviewref-methods).

### Provider and appearance

| Prop                         | Type                         | Default                             |                                                                                                                                                                                                                                                                           |
| ---------------------------- | ---------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `provider`                   | `MapProvider`                | iOS: `'apple'`, Android: `'google'` | iOS takes `'apple'` and `'google'`, Android `'google'` only; any other value throws at render. Changing it remounts the native map. See [Map providers](guides/providers.md)                                                                                              |
| `googleMapId`                | `string`                     | —                                   | `provider="google"` only. Google Cloud map ID; changing it remounts the native map. See [Google Map ID](guides/providers.md#google-map-id)                                                                                                                                |
| `mapType`                    | `MapType`                    | `'standard'`                        | `'mutedStandard'` is Apple's low-contrast map; Google Maps shows `'standard'` for it                                                                                                                                                                                      |
| `customMapStyle`             | `string`                     | —                                   | Style JSON. Google Maps applies all of it, Apple Maps a curated subset on iOS 16+. Google Maps ignores styles when `googleMapId` is set                                                                                                                                   |
| `pointsOfInterest`           | `PointsOfInterest`           | all                                 | Which base-map points of interest show. See [Filtering points of interest](guides/points-of-interest.md#filtering-points-of-interest)                                                                                                                                     |
| `applePoiDetailPresentation` | `ApplePoiDetailPresentation` | —                                   | Apple Maps on iOS 18+ only: MapKit's own place details for a tapped POI. Does nothing below iOS 18 or on Android with `provider` omitted; `provider="google"` does not accept it. See [Native POI details](guides/points-of-interest.md#native-poi-details-on-apple-maps) |
| `showsCompass`               | `boolean`                    | `true`                              | Compass control                                                                                                                                                                                                                                                           |
| `showsScale`                 | `boolean`                    | `false`                             | Apple Maps only. Ignored on Android, where debug builds log a warning                                                                                                                                                                                                     |
| `toolbarEnabled`             | `boolean`                    | `true`                              | Android only: the Google Maps toolbar ("directions" / "open in Maps") shown when a marker is selected. Ignored on iOS, where debug builds log a warning if it is set with `provider="google"`                                                                             |
| `showsUserLocation`          | `boolean`                    | `false`                             | The user's location dot. On Android it shows only once the app holds the fine or coarse location permission                                                                                                                                                               |
| `followsUserLocation`        | `boolean`                    | `false`                             | The camera follows the user; needs `showsUserLocation`. Ignored on Android, where debug builds log a warning                                                                                                                                                              |

### Camera and region

| Prop         | Type          | Default |                                                                                                                      |
| ------------ | ------------- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| `region`     | `Region`      | —       | Initial or controlled region, fitted inside `mapPadding`. Ignored while `camera` is set                              |
| `camera`     | `Camera`      | —       | Initial or controlled camera                                                                                         |
| `mapPadding` | `EdgePadding` | —       | dp kept clear at the map's edges. `region` is fitted inside it, and `fitToCoordinates` padding is added on top of it |

`region` and `camera` are compared by value: passing an equal object again
moves nothing, so feeding `onRegionChangeComplete` back into `region` is safe.
An update that arrives while the user is moving the map is skipped. An invalid
value is ignored with a development warning, and removing the prop leaves the
map where it is. See [Camera and region events](guides/camera.md) and
[Invalid input](guides/overlays.md#invalid-input).

### Gestures

| Prop            | Type      | Default |                |
| --------------- | --------- | ------- | -------------- |
| `scrollEnabled` | `boolean` | `true`  | Pan            |
| `zoomEnabled`   | `boolean` | `true`  | Pinch and zoom |
| `rotateEnabled` | `boolean` | `true`  | Rotate         |
| `pitchEnabled`  | `boolean` | `true`  | Tilt           |

### Overlays and clustering

| Prop                       | Type                       | Default    |                                                                                                                                                                                                                             |
| -------------------------- | -------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `children`                 | overlay elements           |            | `Marker`, `MarkerView`, `Polyline`, `Polygon`, `Circle` and `Geojson`; other children are ignored                                                                                                                           |
| `markers`                  | `MarkerDescriptor[]`       | —          | Bulk markers, for hundreds or thousands; above 500, see [Large marker sets](guides/markers.md#large-marker-sets). When set, it replaces `Marker` children and the markers of `Geojson` children; `MarkerView` children stay |
| `polylines`                | polyline descriptors       | —          | Bulk polylines; replaces `Polyline` children and `Geojson` lines. See [bulk polylines](#bulk-polylines)                                                                                                                     |
| `polygons`                 | polygon descriptors        | —          | Bulk polygons; replaces `Polygon` children and `Geojson` polygons. See [bulk polygons](#bulk-polygons)                                                                                                                      |
| `circles`                  | circle descriptors         | —          | Bulk circles; replaces `Circle` children. See [bulk circles](#bulk-circles)                                                                                                                                                 |
| `markerEnteringAnimation`  | `OverlayEnteringAnimation` | `'system'` | Default entering animation for every marker. See [Marker entering animations](guides/markers.md#marker-entering-animations)                                                                                                 |
| `clusteringEnabled`        | `boolean`                  | `false`    | Groups nearby markers into clusters. See [Clustering](guides/clustering.md)                                                                                                                                                 |
| `clusterPressBehavior`     | `ClusterPressBehavior`     | `'zoom'`   | What a cluster press does after `onClusterPress`: `'zoom'` fits the camera to the cluster's markers, `'none'` keeps the camera still                                                                                        |
| `clusterStyle`             | `ClusterStyle`             | —          | Colors, border or image of the cluster badge; fields left out keep the default look. No effect on `renderCluster` clusters. See [Cluster badges](guides/clustering.md#cluster-badges)                                       |
| `clusterEnteringAnimation` | `OverlayEnteringAnimation` | `'system'` | Entering animation for clusters                                                                                                                                                                                             |
| `renderCluster`            | `RenderMarkerViewCluster`  | —          | Draws each cluster as a `MarkerView` instead of the badge; needs `clusteringEnabled`. See [Live JSX markers](guides/live-markers.md#clusters)                                                                               |

Overlay arrays and the animation and cluster style objects are compared by
value, so an inline array or object with unchanged content costs nothing. Do
not mutate an object you already passed: build a new one. See
[Re-renders](guides/overlays.md#re-renders).

### Events

| Prop                     | Type                                                     |                                                                                                          |
| ------------------------ | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `onMapReady`             | `() => void`                                             | The map is ready. Ref methods do not need to wait for it                                                 |
| `onPress`                | `(coordinate: Coordinate) => void`                       | Tap on the map. A tap on a tappable polyline, polygon or circle goes to that shape instead               |
| `onLongPress`            | `(coordinate: Coordinate) => void`                       | Long press on the map                                                                                    |
| `onPoiPress`             | `(event: PoiPressEvent) => void`                         | Tap on a base-map point of interest; the event type narrows with `provider`. See [POI press](#poi-press) |
| `onRegionChange`         | `(region: Region, details: RegionChangeDetails) => void` | Once when the camera starts to move, with the region it leaves. See [Region change](#region-change)      |
| `onRegionChangeComplete` | `(region: Region, details: RegionChangeDetails) => void` | Once when the camera comes to rest, with the region it reached                                           |
| `onMarkerPress`          | `(id: string) => void`                                   | Any marker, child or bulk. A `Marker` child's own `onPress` fires too                                    |
| `onMarkerDragEnd`        | `(id: string, coordinate: Coordinate) => void`           | Any draggable marker dropped                                                                             |
| `onPolylinePress`        | `(id: string) => void`                                   | Any tappable polyline                                                                                    |
| `onPolygonPress`         | `(id: string) => void`                                   | Any tappable polygon                                                                                     |
| `onCirclePress`          | `(id: string) => void`                                   | Any tappable circle                                                                                      |
| `onClusterPress`         | `(markerIds: string[], coordinate: Coordinate) => void`  | A cluster, with the ids of its markers. See [Cluster press](#cluster-press)                              |

The overlay callbacks report the overlay's id: its `id` prop, else its React
`key`, else its position. See [Overlay ids](guides/overlays.md#overlay-ids).

### Provider-specific props

The props `MapView` accepts depend on `provider`. TypeScript checks them, and
`MapViewPropsForProvider<P>` names the props for one provider:

| Prop                                                   | `'apple'`            | `'google'`            | `provider` omitted      |
| ------------------------------------------------------ | -------------------- | --------------------- | ----------------------- |
| `googleMapId`                                          | no                   | yes                   | no                      |
| `showsScale`                                           | yes                  | no                    | yes; ignored on Android |
| `toolbarEnabled`                                       | no                   | yes; ignored on iOS   | yes; ignored on iOS     |
| `applePoiDetailPresentation`                           | yes                  | no                    | yes; a no-op on Android |
| `onPoiPress` event type                                | `ApplePoiPressEvent` | `GooglePoiPressEvent` | `PoiPressEvent`         |
| `customMapStyle`, `pointsOfInterest`, clustering props | yes                  | yes                   | yes                     |

`MapProvider` also lists `'openstreetmap'` and `'mapbox'`. They are planned:
TypeScript rejects `onPoiPress`, `customMapStyle`, `pointsOfInterest` and the
clustering props for them, and `MapView` throws at render on every platform.
See the [capability matrix](compatibility.md#capability-matrix) for what each
provider supports.

## `MapViewRef` methods

| Method                                               | Resolves with   |                                                                                                                                                                                                     |
| ---------------------------------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `getCamera()`                                        | `Camera`        | The current camera                                                                                                                                                                                  |
| `setCamera(camera)`                                  | —               | Moves the camera without animating. Rejects straight away for an invalid camera                                                                                                                     |
| `animateCamera(camera, duration?)`                   | —               | Animates the camera over `duration` ms (default `250`); `0`, a negative or a non-finite duration moves without animating. Rejects for an invalid camera                                             |
| `animateToRegion(region, duration?)`                 | —               | Animates to frame `region` as the `region` prop does: all of it in view, north up and flat. Same `duration` rules. Rejects for an invalid region                                                    |
| `getVisibleRegion()`                                 | `VisibleRegion` | The four corners of the visible area                                                                                                                                                                |
| `fitToCoordinates(coordinates, padding?, animated?)` | —               | Fits the camera to the coordinates, the short way round the world: across the antimeridian when that is shorter; `padding` is added to `mapPadding`. Animates unless `animated` is `false`. An empty list is a no-op; invalid coordinates are dropped with a development warning |
| `pointForCoordinate(coordinate)`                     | `Point`         | Where the map draws the coordinate, in dp from the map view's top-left corner; off screen gives a point outside the view. Rejects for a coordinate outside the world                                |
| `coordinateForPoint(point)`                          | `Coordinate`    | The coordinate under a point. Rejects for a non-finite `x` or `y`, and when the map has no ground under the point                                                                                   |

Every method can be called as soon as React attaches the ref. Calls made
before the native map exists are held and replayed in order, so waiting for
`onMapReady` or a timer is never necessary. See
[When the ref is usable](guides/camera.md#when-the-ref-is-usable).

The camera methods resolve when the move is over: when the camera arrives, or
as soon as a gesture, a later camera command or an unmount cuts it short. They
do not say whether the target was reached; read `getCamera()` or
`getVisibleRegion()` after the `await` when that matters. See
[When the camera promises settle](guides/camera.md#when-the-camera-promises-settle).

The methods reject with a plain `Error`:

| Message starts with                                            | When                                                      |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| `MapView is not mounted`                                       | Called after the map view unmounted                       |
| `MapView was unmounted before the native map became available` | The map view unmounted while the call was waiting         |
| `Camera rejected:`                                             | `setCamera` / `animateCamera` with an invalid camera      |
| `Region rejected:`                                             | `animateToRegion` with an invalid region                  |
| `Coordinate rejected:`                                         | `pointForCoordinate` with a coordinate outside ±90 / ±180 |
| `Point rejected:`                                              | `coordinateForPoint` with a non-finite `x` or `y`         |

Valid input is defined in [Invalid input](guides/overlays.md#invalid-input).
A failure on the native side, such as `coordinateForPoint` finding no ground
under the point, rejects with the platform's own message.

```tsx
import { useRef } from 'react';
import { MapView, type MapViewRef } from 'react-native-better-maps';

const mapRef = useRef<MapViewRef>(null);
<MapView ref={mapRef} style={{ flex: 1 }} />;

// Later:
await mapRef.current?.animateCamera({ center, zoom: 14 }, 500); // ms
await mapRef.current?.animateToRegion(savedRegion); // 250 ms
await mapRef.current?.fitToCoordinates(points, {
  top: 40,
  right: 40,
  bottom: 40,
  left: 40,
});
const camera = await mapRef.current?.getCamera(); // { center, zoom, heading, pitch, altitude? }
const point = await mapRef.current?.pointForCoordinate(center); // { x, y } in dp
```

## `Marker` props

| Prop                | Type                               | Default                             |                                                                                                           |
| ------------------- | ---------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `coordinate`        | `Coordinate`                       | required                            | An invalid coordinate skips the marker with a development warning                                         |
| `id`                | `string`                           | React `key`, then position          | Unique among the map's markers, `MarkerView`s included. See [Overlay ids](guides/overlays.md#overlay-ids) |
| `title`             | `string`                           | —                                   | Callout title                                                                                             |
| `subtitle`          | `string`                           | —                                   | Callout subtitle                                                                                          |
| `image`             | `MarkerImageSource`                | —                                   | `require('./pin.png')` or `{ uri }`. See [Custom marker images](guides/markers.md#custom-marker-images)   |
| `markerColor`       | `string`                           | —                                   | Tints the default marker when there is no `image`                                                         |
| `anchor`            | `MarkerAnchor`                     | bottom-center                       | Point of the image placed on `coordinate`, as fractions of its size                                       |
| `centerOffset`      | `MarkerPoint`                      | —                                   | Extra offset in dp                                                                                        |
| `rotation`          | `number`                           | `0`                                 | Clockwise, in degrees                                                                                     |
| `flat`              | `boolean`                          | `false`                             | Google Maps: lies flat on the map and turns with it. Apple Maps draws it upright, without its `rotation`  |
| `opacity`           | `number`                           | `1`                                 | 0 to 1                                                                                                    |
| `zIndex`            | `number`                           | —                                   | Drawing order among overlays                                                                              |
| `draggable`         | `boolean`                          | `false`                             | The user can drag it; see `onDragEnd`                                                                     |
| `clusterable`       | `boolean`                          | `true`                              | Joins clusters when `clusteringEnabled` is set                                                            |
| `enteringAnimation` | `OverlayEnteringAnimation`         | the map's `markerEnteringAnimation` | `false` turns it off for this marker                                                                      |
| `onPress`           | `() => void`                       |                                     | `MapView`'s `onMarkerPress` fires too                                                                     |
| `onDragEnd`         | `(coordinate: Coordinate) => void` |                                     | `MapView`'s `onMarkerDragEnd` fires too                                                                   |

### Bulk markers

An entry of the `markers` prop is a `MarkerDescriptor`. It has the `Marker`
props above, with these differences:

- `id` is required. Ids must be unique; they are not checked.
- There is no `onPress` or `onDragEnd`: use `onMarkerPress` and
  `onMarkerDragEnd` on `MapView`.

An entry with an invalid coordinate is skipped with a development warning.

## `MarkerView` props

| Prop          | Type           | Default                    |                                                                                                                |
| ------------- | -------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `coordinate`  | `Coordinate`   | required                   | Where the anchor point goes                                                                                    |
| `width`       | `number`       | required                   | Fixed size in dp, finite and greater than 0. It bounds layout, clipping and touches; animate content inside it |
| `height`      | `number`       | required                   | As `width`                                                                                                     |
| `anchor`      | `MarkerAnchor` | bottom-center              | Point of the marker placed on `coordinate`, as fractions of its size                                           |
| `id`          | `string`       | React `key`, then position | Shares one set of ids with `Marker`; used in cluster membership and `onClusterPress`                           |
| `clusterable` | `boolean`      | `true`                     | Joins clusters when `clusteringEnabled` is set                                                                 |
| `children`    | `ReactNode`    |                            | Live content: state, `Pressable`, Reanimated animations                                                        |

A `MarkerView` renders only as a direct child of `MapView`; anywhere else it
renders nothing and logs a development warning. Its content is mounted only
while the map shows it: grouped into a cluster or far off screen, it is
unmounted, so keep state that has to survive that in your app. A `MarkerView`
with an invalid coordinate, size or anchor, or with the id of a bulk `markers`
entry, is skipped with a development warning. See
[Live JSX markers](guides/live-markers.md).

## `Polyline` props

| Prop          | Type           | Default                             |                                                                                            |
| ------------- | -------------- | ----------------------------------- | ------------------------------------------------------------------------------------------ |
| `coordinates` | `Coordinate[]` | required                            | At least 2 points, all valid; otherwise the polyline is skipped with a development warning |
| `id`          | `string`       | React `key`, then position          | Unique among the map's polylines                                                           |
| `strokeColor` | `string`       | iOS: system blue; Android: black    |                                                                                            |
| `strokeWidth` | `number`       | `4`                                 | See [Stroke width on Android](#stroke-width-on-android)                                    |
| `zIndex`      | `number`       | —                                   | Google providers only; Apple MapKit ignores it. See [Shape order and polygon holes](guides/overlays.md#shape-order-and-polygon-holes) |
| `tappable`    | `boolean`      | `true` with `onPress`, else `false` | Not tappable: taps pass through to `MapView`'s `onPress`                                   |
| `onPress`     | `() => void`   |                                     | `MapView`'s `onPolylinePress` fires too                                                    |

### Bulk polylines

An entry of the `polylines` prop has the `Polyline` props above, with these
differences: `id` is required, `tappable` defaults to `false`, and there is no
`onPress`. Its type,
`PolylineDescriptor`, is not exported.

## `Polygon` props

| Prop          | Type           | Default                                               |                                                                                          |
| ------------- | -------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `coordinates` | `Coordinate[]` | required                                              | The boundary: at least 3 points, all valid; otherwise skipped with a development warning |
| `holes`       | `Coordinate[][]` | —                                                   | Unfilled interior rings, one `Coordinate[]` per hole. See [Shape order and polygon holes](guides/overlays.md#shape-order-and-polygon-holes) |
| `id`          | `string`       | React `key`, then position                            | Unique among the map's polygons                                                          |
| `fillColor`   | `string`       | iOS: system blue at 20% opacity; Android: transparent |                                                                                          |
| `strokeColor` | `string`       | iOS: system blue; Android: black                      |                                                                                          |
| `strokeWidth` | `number`       | `2`                                                   | See [Stroke width on Android](#stroke-width-on-android)                                  |
| `zIndex`      | `number`       | —                                                     | Google providers only; Apple MapKit ignores it. See [Shape order and polygon holes](guides/overlays.md#shape-order-and-polygon-holes) |
| `tappable`    | `boolean`      | `true` with `onPress`, else `false`                   | Not tappable: taps pass through to `MapView`'s `onPress`                                 |
| `onPress`     | `() => void`   |                                                       | `MapView`'s `onPolygonPress` fires too                                                   |

### Bulk polygons

An entry of the `polygons` prop has the `Polygon` props above, with these
differences: `id` is required, `tappable` defaults to `false`, and there is no
`onPress`. Its type, `PolygonDescriptor`, is not exported.

## `Circle` props

| Prop          | Type         | Default                                               |                                                                        |
| ------------- | ------------ | ----------------------------------------------------- | ---------------------------------------------------------------------- |
| `center`      | `Coordinate` | required                                              | An invalid center skips the circle with a development warning          |
| `radius`      | `number`     | required                                              | Meters, finite and at least 0, else skipped with a development warning |
| `id`          | `string`     | React `key`, then position                            | Unique among the map's circles                                         |
| `fillColor`   | `string`     | iOS: system blue at 20% opacity; Android: transparent |                                                                        |
| `strokeColor` | `string`     | iOS: system blue; Android: black                      |                                                                        |
| `strokeWidth` | `number`     | `2`                                                   | See [Stroke width on Android](#stroke-width-on-android)                |
| `tappable`    | `boolean`    | `true` with `onPress`, else `false`                   | Not tappable: taps pass through to `MapView`'s `onPress`               |
| `onPress`     | `() => void` |                                                       | `MapView`'s `onCirclePress` fires too                                  |

### Bulk circles

An entry of the `circles` prop has the `Circle` props above, with these
differences: `id` is required, `tappable` defaults to `false`, and there is no
`onPress`. Its type, `CircleDescriptor`, is not exported.

Bulk polylines, polygons and circles are not checked in JavaScript, and no
development warning reports an invalid one. See
[Invalid input](guides/overlays.md#invalid-input).

### Stroke width on Android

`strokeWidth` is typed as dp. On Android the value reaches the Google Maps SDK
unscaled, and the SDK reads it as screen pixels, so a line is thinner there
than on iOS.

## `Geojson` props

| Prop          | Type                                | Default                             |                                                                                        |
| ------------- | ----------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------- |
| `geojson`     | `GeojsonInput`                      | required                            | A GeoJSON object or a JSON string. Invalid input is skipped with a development warning |
| `id`          | `string`                            | React `key`, then `geojson-<n>`     | Prefix of the generated overlay ids; unique among the map's `Geojson` layers           |
| `strokeColor` | `string`                            | —                                   | Lines and polygon outlines without `properties.stroke`                                 |
| `fillColor`   | `string`                            | —                                   | Polygons without `properties.fill`                                                     |
| `markerColor` | `string`                            | —                                   | Points without `properties['marker-color']`                                            |
| `strokeWidth` | `number`                            | —                                   | Lines and outlines without `properties['stroke-width']`                                |
| `title`       | `string`                            | —                                   | Point titles without `properties.title` or `properties.name`                           |
| `zIndex`      | `number`                            | —                                   | Features without `properties.zIndex`                                                   |
| `tappable`    | `boolean`                           | `true` with `onPress`, else `false` | Whether the generated polylines and polygons take taps                                 |
| `onPress`     | `(feature: GeojsonFeature) => void` |                                     | The feature behind the pressed marker, polyline or polygon                             |

Each point becomes a marker, each line a polyline and each polygon a polygon,
with its extra rings as holes. A bulk `markers`, `polylines` or `polygons`
prop replaces what `Geojson` children generate of that kind. See
[GeoJSON overlays](guides/geojson.md).

## Events

### Region change

`onRegionChange` and `onRegionChangeComplete` receive `(region, details)`:

| Argument  | Type                  |                                                                          |
| --------- | --------------------- | ------------------------------------------------------------------------ |
| `region`  | `Region`              | The region the camera leaves, or the one it reached                      |
| `details` | `RegionChangeDetails` | `{ isGesture }`: `true` when a touch gesture on the map started the move |

Each move fires one of each, with the same `details`, for gestures and for
programmatic moves (`setCamera`, `animateCamera`, `fitToCoordinates`, the
`region` and `camera` props) alike. A move that leaves the camera where it is
fires nothing, and neither does the map settling into its first position. See
[Region change events](guides/camera.md#region-change-events).

### POI press

`onPoiPress` receives a `PoiPressEvent`, discriminated by `provider`:

| Type                  | Shape                                                                                |
| --------------------- | ------------------------------------------------------------------------------------ |
| `ApplePoiPressEvent`  | `{ provider: 'apple', coordinate, name?, category: ApplePoiCategory, rawCategory? }` |
| `GooglePoiPressEvent` | `{ provider: 'google', coordinate, name, placeId }`                                  |

`category` is `'unknown'` when MapKit gives no category or one the library
does not map; for an unmapped one, `rawCategory` carries MapKit's own value. With `provider="apple"` or
`provider="google"` the argument is narrowed to one type; with `provider`
omitted, check `event.provider`. See
[Native POI press events](guides/points-of-interest.md#native-poi-press-events).

### Overlay press

`onMarkerPress`, `onPolylinePress`, `onPolygonPress` and `onCirclePress`
receive the overlay's `id`. `onMarkerDragEnd` receives `(id, coordinate)`, with
the coordinate the marker was dropped at. Polylines, polygons and circles
report taps only when tappable. See
[Overlay presses](guides/overlays.md#overlay-presses).

### Cluster press

`onClusterPress` receives `(markerIds, coordinate)`: the ids of the markers in
the cluster (`Marker` and `MarkerView` alike) and the cluster's position. Then
the camera zooms to the markers, unless `clusterPressBehavior` is `'none'`.

`renderCluster` receives a `MarkerViewCluster`:

| Field        | Type                  |                                                                                                                             |
| ------------ | --------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `id`         | `string`              | Stays the same while the cluster keeps its grid cell; a merged cluster takes its largest part's id                          |
| `coordinate` | `Coordinate`          | The cluster's position; the map sets it on the returned `MarkerView`                                                        |
| `count`      | `number`              | Number of markers                                                                                                           |
| `markerIds`  | `string[]`            | Ids of the markers it groups                                                                                                |
| `onPress`    | `() => Promise<void>` | Does what a press on the default badge does; resolves when its camera move ends, at once with `clusterPressBehavior="none"` |

It must return a `MarkerView` element or `null`. See
[Clustering](guides/clustering.md).

## Types

| Type                                   | Description                                                                                                                                                                                   |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Coordinate`                           | `{ latitude, longitude }` in degrees                                                                                                                                                          |
| `Point`                                | `{ x, y }` in dp from the map view's top-left corner                                                                                                                                          |
| `Region`                               | `{ latitude, longitude, latitudeDelta, longitudeDelta }`: a center and a span                                                                                                                 |
| `EdgePadding`                          | `{ top, right, bottom, left }` in dp                                                                                                                                                          |
| `VisibleRegion`                        | `{ nearLeft, nearRight, farLeft, farRight }`: the corners of the visible area                                                                                                                 |
| `Camera`                               | `{ center, zoom?, heading?, pitch?, altitude? }`; heading and pitch in degrees, `altitude` in meters, read by Apple Maps only                                                                 |
| `RegionChangeDetails`                  | `{ isGesture }`, the second argument of the region change events                                                                                                                              |
| `MapProvider`                          | `'apple' \| 'google' \| 'openstreetmap' \| 'mapbox'`; the last two are planned                                                                                                                |
| `MapType`                              | `'standard' \| 'mutedStandard' \| 'satellite' \| 'hybrid' \| 'terrain'`                                                                                                                       |
| `MapViewProps`                         | Props for `MapView`: a union of the prop sets of each provider                                                                                                                                |
| `MapViewPropsForProvider`              | `MapViewPropsForProvider<P>`: the `MapView` props for `provider={P}`                                                                                                                          |
| `MapViewRef`                           | The imperative handle, see [`MapViewRef` methods](#mapviewref-methods)                                                                                                                        |
| `PoiPressEvent`                        | `ApplePoiPressEvent \| GooglePoiPressEvent`, the argument of `onPoiPress`                                                                                                                     |
| `ApplePoiPressEvent`                   | Apple Maps POI press, with `category`                                                                                                                                                         |
| `GooglePoiPressEvent`                  | Google Maps POI press, with `placeId`                                                                                                                                                         |
| `ApplePoiCategory`                     | MapKit's POI categories, plus `'unknown'`                                                                                                                                                     |
| `PoiCategory`                          | `ApplePoiCategory` without `'unknown'`, for `pointsOfInterest`                                                                                                                                |
| `PointsOfInterest`                     | `'all' \| 'none' \| { include: PoiCategory[] } \| { exclude: PoiCategory[] }`                                                                                                                 |
| `ApplePoiDetailPresentation`           | `'automatic' \| 'callout' \| 'sheet' \| 'openInMaps'`                                                                                                                                         |
| `MarkerProps`                          | Props for `Marker`                                                                                                                                                                            |
| `MarkerDescriptor`                     | An entry of the bulk `markers` prop                                                                                                                                                           |
| `MarkerImageSource`                    | `number \| MarkerImage`: a `require()`d asset or an image object                                                                                                                              |
| `MarkerImage`                          | `{ uri, width?, height?, scale? }`: `width` and `height` together set the size in dp, else `scale` gives pixels per dp. Its `origin` field is set by the library; a value you pass is ignored |
| `MarkerAnchor`                         | `{ x, y }`: a point of the marker as fractions of its size                                                                                                                                    |
| `MarkerPoint`                          | `{ x, y }`: an offset in dp                                                                                                                                                                   |
| `MarkerViewProps`                      | Props for `MarkerView`                                                                                                                                                                        |
| `MarkerViewCluster`                    | The cluster passed to `renderCluster`, see [Cluster press](#cluster-press)                                                                                                                    |
| `RenderMarkerViewCluster`              | `(cluster: MarkerViewCluster) => ReactElement<MarkerViewProps> \| null`, the type of `renderCluster`                                                                                          |
| `ClusterStyle`                         | `{ backgroundColor?, textColor?, borderColor?, borderWidth?, image? }` for the cluster badge                                                                                                  |
| `ClusterPressBehavior`                 | `'zoom' \| 'none'`                                                                                                                                                                            |
| `OverlayEnteringAnimation`             | `false \| 'system' \| OverlayEnteringAnimationConfig`                                                                                                                                         |
| `OverlayEnteringAnimationConfig`       | `{ preset, duration?, delay?, reduceMotion? }`; `duration` (default `180`) and `delay` (default `0`) in ms, clamped to 0–3000                                                                 |
| `OverlayEnteringAnimationPreset`       | `'fade' \| 'fade-scale'`                                                                                                                                                                      |
| `OverlayEnteringAnimationReduceMotion` | `'system' \| 'never'`; `'system'` (the default) skips the animation when Reduce Motion is on                                                                                                  |
| `PolylineProps`                        | Props for `Polyline`                                                                                                                                                                          |
| `PolygonProps`                         | Props for `Polygon`                                                                                                                                                                           |
| `CircleProps`                          | Props for `Circle`                                                                                                                                                                            |
| `GeojsonProps`                         | Props for `Geojson`                                                                                                                                                                           |
| `GeojsonInput`                         | A GeoJSON `FeatureCollection`, `Feature` or geometry object, or a JSON string of one                                                                                                          |
| `GeojsonFeatureCollection`             | `{ type: 'FeatureCollection', features, bbox? }`                                                                                                                                              |
| `GeojsonFeature`                       | `{ type: 'Feature', id?, properties, geometry, bbox? }`; the argument of `Geojson`'s `onPress`                                                                                                |
| `GeojsonGeometry`                      | A Point, MultiPoint, LineString, MultiLineString, Polygon, MultiPolygon or GeometryCollection                                                                                                 |
| `GeojsonToOverlayOptions`              | Options of `geojsonToOverlayDescriptors`: `id` prefix, default colors, `strokeWidth`, `title`, `zIndex`, `tappable`                                                                           |
| `GeojsonOverlayDescriptors`            | `{ markers, polylines, polygons, featuresByOverlayId }`, the result of `geojsonToOverlayDescriptors`                                                                                          |

## Utilities

| Function                                                            | Returns                     |                                                                                                                                           |
| ------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `regionFromCoordinate(coordinate, latitudeDelta?, longitudeDelta?)` | `Region`                    | A region centered on `coordinate`; both deltas default to `0.01`                                                                          |
| `distanceBetween(from, to)`                                         | `number`                    | Distance in meters (haversine, on a sphere of radius 6,371 km)                                                                            |
| `geojsonToOverlayDescriptors(geojson, options?)`                    | `GeojsonOverlayDescriptors` | Converts GeoJSON into entries for the bulk `markers`, `polylines` and `polygons` props. Ids start with `options.id` (default `'geojson'`) |

`geojsonToOverlayDescriptors` skips invalid geometry with a development
warning, ignores altitudes, and warns when it produces more than 1,000
overlays. `featuresByOverlayId` maps each generated id back to its feature, for
`onMarkerPress`, `onPolylinePress` and `onPolygonPress`. See
[Bulk conversion](guides/geojson.md#bulk-conversion).
