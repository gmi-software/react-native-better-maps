# Upgrading from 1.2

1.3.0 changes some runtime behavior without changing the types. Check each
item against your app. Items without a migration step need no change.

## Camera

- **Animation durations are in milliseconds.** Up to 1.2.1, `animateCamera`
  took seconds (default `0.25`). It now takes milliseconds (default `250`), as
  the new `animateToRegion` does, and `0` moves the camera without animating
  on every provider. **Migration:** multiply durations passed to
  `animateCamera` by 1000.
  ([#191](https://github.com/gmi-software/react-native-better-maps/pull/191))
- **Invalid durations jump.** A negative, `NaN` or infinite duration now moves
  the camera without animating, on both platforms.
  ([#216](https://github.com/gmi-software/react-native-better-maps/pull/216))
- **`fitToCoordinates` animates on Android when `animated` is left out.** It
  used to jump there, while iOS animated. **Migration:** pass `false` as the
  third argument, `fitToCoordinates(coordinates, padding, false)`, to keep the
  jump.
  ([#216](https://github.com/gmi-software/react-native-better-maps/pull/216))
- **Camera promises settle when the move ends.** `animateCamera`,
  `animateToRegion` and `fitToCoordinates` used to resolve as soon as the
  animation started, so `await` returned with the camera still at its old
  position. A move cut short by a gesture or a later command still resolves,
  so read `getCamera()` when arrival matters.
  ([#194](https://github.com/gmi-software/react-native-better-maps/pull/194))
- **An equal `region` or `camera` no longer moves the map.** `region`,
  `camera` and `mapPadding` are compared by value. Up to 1.2.1, an inline
  `region={{ … }}` was sent again on every render, and the map snapped back to
  it after a pan. Setting state to a value equal to the previous one no longer
  moves the map either. **Migration:** to move back to the same region, call
  `animateToRegion` or `fitToCoordinates` on the ref.
  ([#67](https://github.com/gmi-software/react-native-better-maps/pull/67))
- **`fitToCoordinates` takes the short way round the world on Apple Maps.**
  Points on both sides of the antimeridian, such as 179.9° and -179.9°, used
  to frame the 359.8° between them; they now frame the 0.2° strip across it,
  as Google Maps already did. Points that are closer the other way round, such
  as New York and Tokyo, are framed across the Pacific. Google Maps used to
  grow the bounds one point at a time, so a few orderings of three or more
  widely spread points came out wider than needed; they no longer do.
  ([#228](https://github.com/gmi-software/react-native-better-maps/issues/228))

## Region events

- **Region events fire for every camera move.** `onRegionChange` and
  `onRegionChangeComplete` used to fire for user gestures only, and took the
  region alone. They now also fire for `setCamera`, `animateCamera`,
  `fitToCoordinates` and `region` / `camera` updates, with a second argument,
  `details.isGesture`. **Migration:** code that treated every event as user
  input should check `details.isGesture`.
  ([#194](https://github.com/gmi-software/react-native-better-maps/pull/194))

## Overlays

- **Overlays without an `id` take it from the React `key`.** Up to 1.2.1, a
  keyed child without `id` got a positional id (`marker-0`, …), so
  `onMarkerPress` and the other overlay callbacks now report the key instead.
  **Migration:** code that matched positional ids should use its own keys or
  an `id` prop. See [Overlay ids](guides/overlays.md#overlay-ids).
  ([#186](https://github.com/gmi-software/react-native-better-maps/pull/186))
- **Circles are not tappable by default on any provider.** Apple Maps and
  Google Maps for Android used to treat circles as tappable, Google Maps for
  iOS did not. **Migration:** add `tappable: true` to bulk `circles`, and to
  `<Circle>` children without `onPress`, whose presses you handle through
  `onCirclePress`.
  ([#188](https://github.com/gmi-software/react-native-better-maps/pull/188))

## Markers

- **`MarkerImage.scale` sizes the image.** It used to be ignored, so an image
  with `scale` but no `width` / `height` drew at its pixel size on iOS and at
  a density-dependent size on Android. It now draws at pixels ÷ `scale` dp on
  both. **Migration:** if you passed `scale` and sized your bitmaps around the
  old result, drop `scale` or set `width` and `height`.
  ([#218](https://github.com/gmi-software/react-native-better-maps/pull/218))
- **A marker with `image` stays invisible until its first image is ready.** It
  used to show the default pin while the image loaded, and after a failed
  load. A marker whose `image` changes keeps showing the old image until the
  new one is ready.
  ([#218](https://github.com/gmi-software/react-native-better-maps/pull/218))

## Clustering

- **Pressing a cluster on Android zooms as on iOS.** The fit is padded 1.6×
  per axis with a span of at least 0.01°, so a cluster of stacked markers no
  longer zooms all the way in. `clusterPressBehavior="none"` keeps the camera
  still. ([#217](https://github.com/gmi-software/react-native-better-maps/pull/217))

## Map style

- **On Apple Maps, a `customMapStyle` rule that hides `poi` also applies to
  `mapType="hybrid"`.**
  ([#220](https://github.com/gmi-software/react-native-better-maps/pull/220))

## Dependencies

- **`react-native-nitro-modules` 0.37.2 or later is required** (was 0.35.0).
  ([#219](https://github.com/gmi-software/react-native-better-maps/pull/219),
  [#234](https://github.com/gmi-software/react-native-better-maps/pull/234))
