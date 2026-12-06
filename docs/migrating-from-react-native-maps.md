# Migrating from react-native-maps

This guide covers the changes most apps need. The full prop-by-prop guide is
tracked in [#13](https://github.com/gmi-software/react-native-better-maps/issues/13).

## The minimal change

Remove `react-native-maps`, [install](../README.md#installation) this library,
then:

```diff
- import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
+ import { MapView, Marker } from 'react-native-better-maps';

  <MapView
-   provider={PROVIDER_GOOGLE}
+   provider="google"
-   initialRegion={region}
+   region={region}
    style={{ flex: 1 }}
  >
    <Marker coordinate={coordinate} title="Warsaw" />
  </MapView>
```

There is no `initialRegion`. A `region` that keeps the same value is applied
once: an equal region on a later render moves nothing, so a constant `region`
works as the initial one. Imports are named, and `provider` takes a string:
`'apple'` (the iOS default) or `'google'` (the Android default, and on iOS
after the [Google Maps setup](guides/setup.md)).

## Methods

| react-native-maps                                          | react-native-better-maps                           |
| ---------------------------------------------------------- | -------------------------------------------------- |
| `animateCamera(camera, { duration })`                      | `animateCamera(camera, duration)`                  |
| `animateToRegion(region, duration)`                        | Same                                               |
| `fitToCoordinates(coordinates, { edgePadding, animated })` | `fitToCoordinates(coordinates, padding, animated)` |
| `getCamera()`                                              | Same                                               |
| `pointForCoordinate(coordinate)`                           | Same                                               |
| `coordinateForPoint(point)`                                | Same                                               |

Durations are in milliseconds, as in react-native-maps. Every camera method
returns a promise that resolves when its move ends. A move cut short by a
gesture or a later command resolves too, so read `getCamera()` when arrival
matters: see [Camera and region events](guides/camera.md).

## Region events

| react-native-maps                                 | react-native-better-maps                             |
| ------------------------------------------------- | ---------------------------------------------------- |
| `onRegionChangeStart(region, details)`            | `onRegionChange(region, details)`                    |
| `onRegionChange(region, details)`, on every frame | No equivalent - nothing fires while the camera moves |
| `onRegionChangeComplete(region, details)`         | Same                                                 |
| `details.isGesture`, on Google Maps only          | `details.isGesture`, on Apple and Google Maps alike  |

Note the first two rows: `onRegionChange` here fires once, when a move begins, which is
what `react-native-maps` calls `onRegionChangeStart`.

## Markers

| react-native-maps      | react-native-better-maps |
| ---------------------- | ------------------------ |
| `image={require(...)}` | `image={require(...)}`   |
| `anchor={{ x, y }}`    | `anchor={{ x, y }}`      |
| `centerOffset`         | `centerOffset`           |
| `rotation`             | `rotation`               |
| `flat`                 | `flat`                   |
| `opacity`              | `opacity`                |
| Custom RN child views  | `MarkerView` children    |

`anchor` and `centerOffset` apply on every provider here. In `react-native-maps`,
`anchor` works on Google Maps only and `centerOffset` on Apple Maps only, so an
app that sets both, one per platform, gets both offsets added after migrating:
keep one of them. Without either, an image's bottom center sits on the
coordinate. `flat` lies flat on Google Maps only, as before.

Custom views go in [`MarkerView`](guides/live-markers.md), which needs a fixed
`width` and `height`. Bitmap markers stay on `Marker`: see
[Markers](guides/markers.md).

## GeoJSON

| react-native-maps                  | react-native-better-maps                                                   |
| ---------------------------------- | -------------------------------------------------------------------------- |
| `<Geojson geojson={collection} />` | Same                                                                       |
| `color`                            | `markerColor`                                                              |
| `markerComponent`                  | Not supported (default markers)                                            |
| `lineDashPattern`                  | Not supported                                                              |
| `zIndex`                           | Same, but Apple Maps orders only markers; see [GeoJSON](guides/geojson.md) |
| `onPress` overlay event            | `onPress(feature)` with the source Feature                                 |
| Polygon holes                      | Supported                                                                  |
