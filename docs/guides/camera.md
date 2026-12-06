# Camera and region events

### Imperative camera API

```tsx
import { useRef } from 'react';
import { MapView, type MapViewRef } from 'react-native-better-maps';

function ControlledMap() {
  const mapRef = useRef<MapViewRef>(null);

  const flyToWarsaw = async () => {
    const map = mapRef.current;
    if (map == null) {
      return;
    }

    try {
      await map.animateCamera(
        { center: { latitude: 52.2297, longitude: 21.0122 }, zoom: 12 },
        1000,
      );

      // The camera is there now, so this reads where it actually arrived.
      const camera = await map.getCamera();
      console.log(camera.center);
    } catch (error) {
      // The map view unmounted, so there is no camera left to move or read.
      console.warn(error);
    }
  };

  return <MapView ref={mapRef} style={{ flex: 1 }} />;
}
```

`animateToRegion` takes the `Region` that the `region` prop takes and
`onRegionChangeComplete` reports, so a view saved from the event can be
animated back to later:

```tsx
import { useRef } from 'react';
import {
  MapView,
  type MapViewRef,
  type Region,
} from 'react-native-better-maps';

function MapWithSavedView() {
  const mapRef = useRef<MapViewRef>(null);
  const savedRegion = useRef<Region | null>(null);

  const returnToSavedView = () => {
    if (savedRegion.current != null) {
      mapRef.current?.animateToRegion(savedRegion.current, 500);
    }
  };

  return (
    <MapView
      ref={mapRef}
      style={{ flex: 1 }}
      onRegionChangeComplete={(region) => {
        savedRegion.current = region;
      }}
    />
  );
}
```

The region is framed as the `region` prop frames it: all of it in view, inside
`mapPadding`, north up and flat. Its proportions rarely match the map's, so one
axis shows more than the region asks for.

Durations are in milliseconds, for `animateCamera` and `animateToRegion`
alike, as in react-native-maps. Both default to `250`, and `0` moves the camera
without animating, as does a negative duration or one that is not a finite
number. Releases up to and including 1.2.1 take `animateCamera` durations in
seconds; 2.0.0 is the first release that takes milliseconds, so multiply a
duration passed to it by 1000 when upgrading from 1.2.1 or earlier.

#### When the ref is usable

The native map is created after React commits, so `mapRef.current` is populated
before there is anything native behind it. Calls made in that window are held
and replayed, in the order they were made, as soon as the native map exists:

```tsx
import { useEffect, useRef } from 'react';
import {
  MapView,
  type Coordinate,
  type MapViewRef,
} from 'react-native-better-maps';

function FittedMap({ points }: { points: Coordinate[] }) {
  const mapRef = useRef<MapViewRef>(null);

  useEffect(() => {
    // Runs before the native map exists, and still moves the camera.
    mapRef.current
      ?.fitToCoordinates(points, undefined, true)
      .catch((error: Error) => console.warn(error.message));
  }, [points]);

  return <MapView ref={mapRef} style={{ flex: 1 }} />;
}
```

So no call needs `setTimeout`, a retry, or an `onMapReady` handler to be safe.
`onMapReady` reports something later and different - that the map finished
loading its tiles - and is the right hook for showing your own UI on top of a
map that has actually drawn.

A call still waiting when the map view unmounts rejects, as does any call made
afterwards, so handle the rejection the way the example above does. Development
builds wrapped in React's `<StrictMode>` see this on every mount: React tears
the effect down and sets it up again, the first call is rejected by that
teardown, and the second one does the work.

#### When the camera promises settle

`animateCamera`, `animateToRegion` and `fitToCoordinates` resolve when the camera
has arrived, not when the animation is handed to the map. `setCamera` moves
without animating, so it resolves right away, as do a `0` duration and
`fitToCoordinates` with `animated: false`.

An animation that is cut short - by a gesture, by a later camera command, or by
the map view unmounting mid-animation - resolves too rather than hanging. It does
not reject, and it does not report whether the requested position was reached:
read `getVisibleRegion()` or `getCamera()` after the `await` when that matters.
(On Apple Maps a gesture cannot cut `animateCamera` or `animateToRegion` short:
the map ignores touches until the animation ends.)

`fitToCoordinates` animates unless `animated` is `false`, on every provider.

> **Behavior change in 2.0.0:** on Android, `fitToCoordinates` without
> `animated` used to jump to the fit. It now animates, as on iOS.

> **Behavior change after 1.2.1:** these promises used to resolve as soon as the
> animation started, so `await` returned with the camera still at its old position.

#### Screen points

`pointForCoordinate` and `coordinateForPoint` convert between a coordinate and a
position on the map view, which is what placing React Native content exactly
over the map takes - a label, a custom callout, an animated pointer. A `Point`
is in density-independent pixels from the top-left corner of the map view, the
units and origin of the map view's own layout on both platforms:

```tsx
import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  MapView,
  Marker,
  type MapViewRef,
  type Point,
} from 'react-native-better-maps';

const warsaw = { latitude: 52.2297, longitude: 21.0122 };

function LabelledMap() {
  const mapRef = useRef<MapViewRef>(null);
  const [labelPoint, setLabelPoint] = useState<Point | null>(null);

  const placeLabel = useCallback(() => {
    mapRef.current
      ?.pointForCoordinate(warsaw)
      .then(setLabelPoint)
      .catch((error: Error) => console.warn(error.message));
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        onMapReady={placeLabel}
        onRegionChangeComplete={placeLabel}
      >
        <Marker coordinate={warsaw} />
      </MapView>
      {labelPoint != null && (
        // The map fills this parent, so a point on the map is also a position in it.
        <Text
          pointerEvents="none"
          style={{ position: 'absolute', left: labelPoint.x, top: labelPoint.y }}
        >
          Warsaw
        </Text>
      )}
    </View>
  );
}
```

A point describes the camera at the time of the call, so convert again once the
camera has moved; `onRegionChangeComplete` reports every move, whoever made it. A
coordinate that is off screen converts to a point outside the map view's
bounds. Both calls reject straight away for input that is not on the map: a
coordinate outside ±90 / ±180, or a point whose `x` or `y` is not finite.

## Region change events

`onRegionChange` fires when the camera starts moving and `onRegionChangeComplete` when it
stops. Both fire for every move, whoever started it: a pinch or pan, `setCamera`,
`animateCamera`, `fitToCoordinates`, or an updated `region` / `camera` prop. The second
argument says which it was.

```tsx
<MapView
  style={{ flex: 1 }}
  onRegionChange={(region, details) => {
    if (details.isGesture) {
      cancelAutoFollow();
    }
  }}
  onRegionChangeComplete={(region, details) => {
    console.log(
      details.isGesture ? 'user moved the map' : 'the app moved the map',
    );
  }}
/>
```

One move emits exactly one `onRegionChange` and one `onRegionChangeComplete`, with the
same `details` on both, and nothing fires while the camera is on its way. An update that
leaves the camera where it is - a `region` or `camera` prop set to what the map already
shows, or a repeated `fitToCoordinates` - emits nothing, and neither does the map settling
into its first position as it appears. Read `getVisibleRegion()` from `onMapReady` for
that one.

A gesture that interrupts the app's own animation ends that move and starts the user's:
`onRegionChangeComplete` with `isGesture: false` where the finger caught the camera, then
`onRegionChange` with `isGesture: true`. The opposite does not split: a camera command
issued while the map is still moving from a gesture stays part of the gesture's move. On
Apple Maps an `animateCamera` animation cannot be interrupted this way, because the map
ignores touches until it ends.

`isGesture` means a touch gesture on the map itself. Android's own controls (the zoom
buttons and the my-location button) report as `isGesture: false`, because the Google Maps
SDK classifies them as an API animation rather than a gesture.

Feeding `onRegionChangeComplete` back into a controlled `region` prop is safe: the map is
already showing that region, so the update moves nothing and emits nothing. Feeding back
`onRegionChange` is not. It hands the map the region the camera is leaving, and for a move
the app started, going back there cancels it.
