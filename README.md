<img width="2170" height="725" alt="react-native-better-maps" src="./assets/react-native-better-maps.png" />

<div align="center">

Fast, typed maps for React Native, built on [Nitro Modules](https://nitro.margelo.com) and the New Architecture.

[![npm version](https://img.shields.io/npm/v/react-native-better-maps.svg)](https://www.npmjs.com/package/react-native-better-maps)
[![CI](https://github.com/gmi-software/react-native-better-maps/actions/workflows/ci.yml/badge.svg)](https://github.com/gmi-software/react-native-better-maps/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue.svg)
![Expo Development Build](https://img.shields.io/badge/Expo-development%20build-000020.svg)

Built with [Nitro Modules](https://nitro.margelo.com/) for high-performance native map rendering.

[Features](#features) • [Installation](#installation) • [Quick start](#quick-start) • [Map providers](#map-providers) • [Documentation](#documentation) • [Public API](#public-api)

**Full documentation** lives in [`docs/`](docs). Start with [Expo setup](docs/expo-setup.md), [Architecture](docs/architecture.md), and [Roadmap](docs/roadmap.md).

</div>

---

## Table of contents

- [Features](#features)
- [iOS Apple Maps clustering comparison](#ios-apple-maps-clustering-comparison)
- [Android Google Maps clustering comparison](#android-google-maps-clustering-comparison)
- [Requirements](#requirements)
- [Supported platforms](#supported-platforms)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Map providers](#map-providers)
- [Region change events](#region-change-events)
- [Native POI press events](#native-poi-press-events)
- [Filtering points of interest](#filtering-points-of-interest)
- [Custom marker images](#custom-marker-images)
- [Live JSX markers](#live-jsx-markers)
- [GeoJSON overlays](#geojson-overlays)
- [Google Maps setup](#google-maps-setup)
- [Marker entering animations](#marker-entering-animations)
- [Re-renders](#re-renders)
- [Overlay ids](#overlay-ids)
- [Overlay presses](#overlay-presses)
- [Invalid input](#invalid-input)
- [Capability matrix](#capability-matrix)
- [Public API](#public-api)
- [Example app](#example-app)
- [Documentation](#documentation)
- [Common problems](#common-problems)
- [Development](#development)
- [What's next](#whats-next)

## Features

- **Performance first** - Nitro Modules and JSI power zero-bridge map interactions.
- **New Architecture native** - Built exclusively for React Native's New Architecture: Fabric + TurboModules.
- **Unified map API** - One typed React API for Apple MapKit and Google Maps SDK.
- **Provider-aware props** - TypeScript narrows provider-specific props with `MapViewPropsForProvider<P>`.
- **Markers and overlays** - Markers with title/subtitle callouts and drag support, plus polylines, polygons, circles, and GeoJSON FeatureCollections.
- **Native POI taps** - `onPoiPress` reports provider-owned places from Apple Maps and Google Maps without confusing them with app-owned markers.
- **Native POI details** - `applePoiDetailPresentation` opens MapKit's own place details (callout, sheet, or Open in Maps) on Apple Maps, iOS 18+.
- **Camera control** - Declarative region/camera props plus imperative camera helpers.
- **Live JSX markers** - `MarkerView` draws markers with interactive, animated React Native content, placed by native projection with no snapshots and no per-frame JS.
- **Marker clustering** - Native marker clustering for large point sets, with optional JSX cluster badges.
- **Native entering animations** - Configurable marker and cluster entrance animations.
- **Expo friendly** - Config plugin for Google Maps API keys and location permissions.
- **Tree-shakeable package** - ESM-only build with an explicit `exports` map.

## iOS Apple Maps clustering comparison

The clips below compare the same iOS Apple Maps marker clustering scenario in
`react-native-better-maps` and `react-native-maps` with
`react-native-clusterer`.

<table>
  <tr>
    <th>react-native-better-maps</th>
    <th>react-native-maps + react-native-clusterer</th>
  </tr>
  <tr>
    <td>Native MapKit-backed clustering through the Nitro map provider.</td>
    <td>React Native Maps with JS-side clusterer integration.</td>
  </tr>
  <tr>
    <td>
      <img src="./assets/react-native-better-maps-ios-apple-maps.gif" alt="react-native-better-maps clustering on iOS Apple Maps" width="100%" />
      <br />
      <a href="./assets/react-native-better-maps-ios-apple-maps.gif">Open GIF</a>
    </td>
    <td>
      <img src="./assets/react-native-maps-clusterer-ios-apple-maps.gif" alt="react-native-maps with react-native-clusterer on iOS Apple Maps" width="100%" />
      <br />
      <a href="./assets/react-native-maps-clusterer-ios-apple-maps.gif">Open GIF</a>
    </td>
  </tr>
</table>

## Android Google Maps clustering comparison

The clips below compare the same Android Google Maps marker clustering scenario
in `react-native-better-maps` and `react-native-maps` with
`react-native-clusterer`.

<table>
  <tr>
    <th>react-native-better-maps</th>
    <th>react-native-maps + react-native-clusterer</th>
  </tr>
  <tr>
    <td>Native Google Maps-backed clustering through the Nitro map provider.</td>
    <td>React Native Maps with JS-side clusterer integration.</td>
  </tr>
  <tr>
    <td>
      <img src="./assets/react-native-better-maps-android-google-maps.gif" alt="react-native-better-maps clustering on Android Google Maps" width="100%" />
      <br />
      <a href="./assets/react-native-better-maps-android-google-maps.gif">Open GIF</a>
    </td>
    <td>
      <img src="./assets/react-native-maps-clusterer-android-google-maps.gif" alt="react-native-maps with react-native-clusterer on Android Google Maps" width="100%" />
      <br />
      <a href="./assets/react-native-maps-clusterer-android-google-maps.gif">Open GIF</a>
    </td>
  </tr>
</table>

## Requirements

| Requirement               | Version / note                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------ |
| React Native              | `0.78+`                                                                              |
| React Native architecture | New Architecture enabled                                                             |
| Nitro Modules             | `react-native-nitro-modules >=0.37.0`                                                |
| iOS                       | `16.0+`                                                                              |
| Android                   | `minSdkVersion 24+`                                                                  |
| Expo                      | SDK 56+ (SDK 58 builds in CI, device check pending); development build, not Expo Go  |

Not supported today:

- Custom React Native marker child views such as `<Marker><View /></Marker>`; use bitmap marker images instead.
- `openstreetmap` and `mapbox` providers; the public provider type reserves these names for future native implementations.

## Supported platforms

| Platform | Default provider | Available providers |
| -------- | ---------------- | ------------------- |
| iOS      | `apple`          | `apple`, `google`   |
| Android  | `google`         | `google`            |

Unsupported explicit providers throw before a native map view is created.

## Installation

```bash
bun add react-native-better-maps react-native-nitro-modules
```

```bash
npm install react-native-better-maps react-native-nitro-modules
```

```bash
yarn add react-native-better-maps react-native-nitro-modules
```

```bash
pnpm add react-native-better-maps react-native-nitro-modules
```

### Expo config plugin

For Expo apps using SDK `56+`, add the config plugin to `app.json` or `app.config.js`:

```js
export default {
  expo: {
    plugins: [
      [
        'react-native-better-maps',
        {
          googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY,
          locationPermission:
            'Allow $(PRODUCT_NAME) to use your location for map features.',
        },
      ],
    ],
  },
};
```

| Option                     | Platform      | Description                                                                                                                                                                                                                                       |
| -------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `googleMapsApiKey`         | iOS + Android | Shared fallback when platform-specific keys are omitted.                                                                                                                                                                                          |
| `iosGoogleMapsApiKey`      | iOS           | Injects `GoogleMapsIosApiKey` into `Info.plist` and sets `betterMaps.iosGoogleProvider` in `Podfile.properties.json` so the Google Maps SDK is linked.                                                                                                                                                          |
| `androidGoogleMapsApiKey`  | Android       | Injects `com.google.android.geo.API_KEY` metadata.                                                                                                                                                                                                |
| `locationPermission`       | iOS + Android | Foreground location message. Injects `NSLocationWhenInUseUsageDescription` plus `ACCESS_FINE_LOCATION` + `ACCESS_COARSE_LOCATION`. Pass `false` or omit to skip.                                                                                  |
| `locationAlwaysPermission` | iOS + Android | Background location message. Injects `NSLocationAlwaysAndWhenInUseUsageDescription` plus `ACCESS_BACKGROUND_LOCATION`; also supplies foreground usage strings and permissions when `locationPermission` is omitted. Pass `false` or omit to skip. |

After `expo prebuild`, native projects have the required keys and permissions without manual edits.

> **Google Maps API key:** Use either this plugin's `googleMapsApiKey` option or Expo's built-in `android.config.googleMaps.apiKey`. Pick one source, not both.
>
> **EAS Secrets:** Store `GOOGLE_MAPS_API_KEY` as an EAS secret and reference it via `process.env.GOOGLE_MAPS_API_KEY` in `app.config.js`.

See [docs/expo-setup.md](docs/expo-setup.md) for a full Expo setup walkthrough (SDK 56+; SDK 58 builds in CI, device check pending).

## Quick start

```tsx
import { MapView, Marker, Polyline } from 'react-native-better-maps';

function MyMap() {
  return (
    <MapView
      style={{ flex: 1 }}
      mapType="standard"
      onRegionChangeComplete={(region, details) =>
        console.log(region, details.isGesture)
      }
    >
      <Marker
        coordinate={{ latitude: 52.2297, longitude: 21.0122 }}
        title="Warsaw"
        image={require('./assets/pin.png')}
        anchor={{ x: 0.5, y: 1 }}
        rotation={45}
        flat
        opacity={0.9}
      />
      <Polyline
        coordinates={[
          { latitude: 52.2297, longitude: 21.0122 },
          { latitude: 52.237, longitude: 21.017 },
        ]}
        strokeColor="#FF0000"
        strokeWidth={3}
      />
    </MapView>
  );
}
```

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

## Map providers

`MapView` accepts an optional `provider` prop:

```tsx
import { Platform } from 'react-native';
import { MapView, type MapProvider } from 'react-native-better-maps';

const provider: MapProvider = Platform.OS === 'android' ? 'google' : 'apple';

export function ProviderMap() {
  return <MapView provider={provider} style={{ flex: 1 }} />;
}
```

When `provider` is omitted, defaults stay backward-compatible:

| Platform | Default provider |
| -------- | ---------------- |
| iOS      | `apple`          |
| Android  | `google`         |

Changing `provider` remounts the native map view. Controlled props such as `region`, `camera`, overlays, and callbacks should therefore be supplied again through React props.

Provider-specific TypeScript props are exposed through `MapViewPropsForProvider<P>`. For example, `showsScale` is accepted for `apple` but rejected for `google` because Google Maps SDK has no native scale control.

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

### react-native-maps migration (region events)

| react-native-maps                                 | react-native-better-maps                             |
| ------------------------------------------------- | ---------------------------------------------------- |
| `onRegionChangeStart(region, details)`            | `onRegionChange(region, details)`                    |
| `onRegionChange(region, details)`, on every frame | No equivalent - nothing fires while the camera moves |
| `onRegionChangeComplete(region, details)`         | Same                                                 |
| `details.isGesture`, on Google Maps only          | `details.isGesture`, on Apple and Google Maps alike  |

Note the first two rows: `onRegionChange` here fires once, when a move begins, which is
what `react-native-maps` calls `onRegionChangeStart`.

> **Behavior change after 1.2.1:** both callbacks used to fire only for user gestures, and
> took the region alone. Code that treated every event as user input should now check
> `details.isGesture`.

Feeding `onRegionChangeComplete` back into a controlled `region` prop is safe: the map is
already showing that region, so the update moves nothing and emits nothing. Feeding back
`onRegionChange` is not. It hands the map the region the camera is leaving, and for a move
the app started, going back there cancels it.

## Native POI press events

Provider-owned points of interest are base-map features supplied by Apple Maps or Google Maps, such as restaurants, parks, schools, hotels, and stores. They are separate from app-owned `<Marker />` elements and bulk `markers`; marker presses still use `Marker.onPress` and `MapView.onMarkerPress`.

`onPoiPress` is enabled automatically when provided. A POI tap emits only `onPoiPress`; it does not also emit background-map `onPress`.

```tsx
<MapView
  provider="google"
  style={{ flex: 1 }}
  onPoiPress={(event) => {
    console.log(event.provider, event.name, event.placeId);
  }}
/>

<MapView
  provider="apple"
  style={{ flex: 1 }}
  onPoiPress={(event) => {
    console.log(event.provider, event.name, event.category, event.rawCategory);
  }}
/>
```

Provider-specific props narrow the callback payload:

| Provider | Payload                                                                                     |
| -------- | ------------------------------------------------------------------------------------------- |
| `apple`  | `{ provider: 'apple', coordinate, name?, category, rawCategory? }`                          |
| `google` | `{ provider: 'google', coordinate, name, placeId }`                                         |
| omitted  | `ApplePoiPressEvent \| GooglePoiPressEvent` because the runtime default depends on platform |

### Native POI details on Apple Maps

Apple MapKit can present its own place details for a selected point of interest through `MKSelectionAccessory.mapItemDetail(...)` on iOS 18+. Set `applePoiDetailPresentation` to opt in. The prop is accepted for `provider="apple"` and when the provider is omitted, and rejected for `google`, `openstreetmap`, and `mapbox`.

```tsx
<MapView
  provider="apple"
  style={{ flex: 1 }}
  applePoiDetailPresentation="callout"
  onPoiPress={(event) => {
    console.log(event.name, event.category);
  }}
/>
```

| Value          | MapKit presentation                                   |
| -------------- | ----------------------------------------------------- |
| `'automatic'`  | MapKit picks the presentation for the current context |
| `'callout'`    | Callout anchored to the selected place                |
| `'sheet'`      | Sheet from the map's view controller; falls back to callout if none is available |
| `'openInMaps'` | Affordance that opens the place in the Maps app       |

- Setting the prop enables selectable points of interest on its own; `onPoiPress` is optional. When both are set, the event fires immediately and the native details open for the same tap.
- Without the prop, a POI tap emits `onPoiPress` and the native selection is cleared right away. With the prop, the place stays selected while its details are shown.
- On iOS 16 and 17 the prop is a no-op: POI taps still emit `onPoiPress` and the selection is cleared, but no native details appear.
- The Google Maps SDK (iOS and Android) has no equivalent native place-detail surface, so Google POI taps remain event-only.

## Filtering points of interest

`pointsOfInterest` picks which provider-owned points of interest the base map shows. Pair it with `mapType="mutedStandard"` for a quiet map under your own pins:

```tsx
<MapView mapType="mutedStandard" pointsOfInterest="none" style={{ flex: 1 }} />

<MapView pointsOfInterest={{ exclude: ['restaurant', 'store'] }} style={{ flex: 1 }} />

<MapView pointsOfInterest={{ include: ['park', 'museum'] }} style={{ flex: 1 }} />
```

| Value                       | Shows                      |
| --------------------------- | -------------------------- |
| omitted                     | The provider default (all) |
| `'all'`                     | Every POI                  |
| `'none'`                    | No POI                     |
| `{ include: PoiCategory[] }` | Only these categories      |
| `{ exclude: PoiCategory[] }` | Every category but these   |

`PoiCategory` is `ApplePoiCategory` without `unknown`.

- **Apple MapKit** filters by category through `MKPointOfInterestFilter`. The prop overrides the POI rules in `customMapStyle`; without it, a style that turns any `poi` feature off still hides every POI. Categories added in iOS 18 (such as `beauty`, `castle` or `hiking`) are skipped on iOS 16 and 17. Satellite maps show no POIs either way.
- **Google Maps** has no category filter, so the prop becomes style rules. They come before your `customMapStyle` rules, so a rule of yours for the same feature wins. Google groups POIs more coarsely, and each category stands for its group:

  | Google feature type    | Categories                                                                                                                                                                                                                        |
  | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `poi.attraction`       | `amusementPark`, `aquarium`, `castle`, `fortress`, `landmark`, `museum`, `nationalMonument`, `planetarium`, `zoo`                                                                                                                 |
  | `poi.business`         | `animalService`, `atm`, `automotiveRepair`, `bakery`, `bank`, `beauty`, `bowling`, `brewery`, `cafe`, `carRental`, `distillery`, `evCharger`, `fitnessCenter`, `foodMarket`, `gasStation`, `hotel`, `laundry`, `movieTheater`, `musicVenue`, `nightlife`, `restaurant`, `spa`, `store`, `theater`, `winery` |
  | `poi.government`       | `postOffice`                                                                                                                                                                                                                      |
  | `poi.medical`          | `fireStation`, `hospital`, `pharmacy`, `police`                                                                                                                                                                                   |
  | `poi.park`             | `nationalPark`, `park`, `playground`                                                                                                                                                                                              |
  | `poi.place_of_worship` | `religiousSite`                                                                                                                                                                                                                   |
  | `poi.school`           | `school`, `university`                                                                                                                                                                                                            |
  | `poi.sports_complex`   | `baseball`, `basketball`, `golf`, `soccer`, `stadium`, `tennis`, `volleyball`                                                                                                                                                     |

  Excluding `restaurant` therefore hides every business, and including it shows every business. The other categories (`airport`, `beach`, `campground`, `fishing`, `hiking`, `kayaking`, `library`, `mailbox`, `marina`, `miniGolf`, `goKart`, `parking`, `publicTransport`, `restroom`, `rockClimbing`, `rvPark`, `skatePark`, `skating`, `skiing`, `surfing`, `swimming`, `fairground`, `conventionCenter`) have no Google POI type: they are ignored in `exclude` and stay hidden with `include`.
- Google Maps ignores styles when `googleMapId` is set, so the prop has no effect there; debug builds log a warning. Set POI visibility in the cloud map style instead.
- `openstreetmap` and `mapbox` reject the prop at the type level.

## Custom marker images

Markers support custom bitmap icons with positioning and styling options:

```tsx
<Marker
  coordinate={coord}
  image={require('./pin.png')}
  anchor={{ x: 0.5, y: 1.0 }}
  rotation={45}
  flat
  opacity={0.9}
/>

<MapView
  markers={[
    {
      id: '1',
      coordinate: coord,
      image: { uri: 'https://example.com/pin.png' },
      anchor: { x: 0.5, y: 1 },
    },
  ]}
/>
```

Supported image sources:

| Source        | Example                | Notes                                     |
| ------------- | ---------------------- | ----------------------------------------- |
| Bundled asset | `require('./pin.png')` | Resolved on JS side before crossing Nitro |
| Local URI     | `{ uri: 'file:///…' }` | Platform file paths                       |
| Remote URL    | `{ uri: 'https://…' }` | Async fetch with in-memory cache; the host is restricted, see below |

### Remote image hosts

A remote URL you pass yourself — `image={{ uri: someUrl }}` — is checked on both platforms before
the image is fetched. The URL must use `http`/`https`, must not carry `user:password@`, and its
host must not resolve to a private address: loopback, any-local, link-local, site-local,
multicast, IPv6 unique-local, a `.local`/`.localhost` name, or a cloud metadata endpoint. Every
redirect target is checked the same way, so a permitted host cannot forward the fetch to a blocked
one, and a redirect from `https` to `http` is not followed. This guards the common case of a
marker icon URL arriving as data from an API.

Android also checks the address the connection is actually made to, before it sends the request.
iOS checks the name only: `URLSession` resolves it again to connect, so a DNS answer that changes
in between is not re-checked there. Reaching the network the device itself is on still needs the
user's Local Network permission on iOS.

A rejected URL logs `Rejected remote marker image URI` — under the `NitroMaps` logcat tag on
Android, and under the `NitroMaps` category of the `com.nitromaps` subsystem in the unified log
on iOS. The marker itself stays invisible on every provider, the same as any marker image that
fails to load.

`require()`d assets are exempt, including the packager URL Metro resolves them to in a
development build.

If you need markers served from a private host, resolve it to an image yourself and pass the
bytes as a local file, or proxy it through a public endpoint.

Additional props:

| Prop           | Default            | Description                                         |
| -------------- | ------------------ | --------------------------------------------------- |
| `anchor`       | `{ x: 0.5, y: 1 }` | Point on the image aligned to the coordinate        |
| `centerOffset` | —                  | Extra offset in dp (MapKit-style)                   |
| `rotation`     | `0`                | Clockwise rotation in degrees                       |
| `flat`         | `false`            | Rotate with map plane (Google Maps; MapKit approximates via view transform) |
| `opacity`      | `1`                | Marker opacity from 0 to 1                          |
| `markerColor`  | —                  | Color applied to the default marker                 |
| `zIndex`       | —                  | Drawing order relative to other map overlays        |

Platform notes:

- Recommended icon size: up to **128×128 dp**; larger bitmaps are downscaled when `width`/`height` are provided.
- Display size: an explicit `width` and `height` (in dp) win. Without them, `scale` maps the bitmap's pixels to dp, so a 50×82 px remote image with `scale: 2` draws at 25×41 dp on every device. Without either, a remote image keeps its pixel size.
- Retina assets: pass `require()` and let Metro resolve `@2x`/`@3x`; it fills in `width`/`height` for you.
- Until its image is ready, or after the load failed, a marker with `image` is invisible rather than the default pin. Changing `image` keeps the current image until the new one is ready, and a cached image is swapped in place. Failed loads log one warning per image (tag/category `NitroMaps`).
- Remote URLs use a basic in-memory cache only (no disk persistence).
- Custom React Native marker views (`<Marker><View /></Marker>`) are not supported.

> **Behavior change after 1.2.1:** `MarkerImage.scale` used to be ignored, so an image with `scale` but no `width`/`height` drew at its pixel size on iOS and at a density-dependent size on Android. It now draws at pixels ÷ `scale` dp on both. If you passed `scale` and sized your bitmaps around the old result, drop `scale` or set `width`/`height`.

### react-native-maps migration (markers)

| react-native-maps      | react-native-better-maps           |
| ---------------------- | ---------------------------------- |
| `image={require(...)}` | `image={require(...)}`             |
| `anchor={{ x, y }}`    | `anchor={{ x, y }}`                |
| `centerOffset`         | `centerOffset`                     |
| `rotation`             | `rotation`                         |
| `flat`                 | `flat`                             |
| `opacity`              | `opacity`                          |
| Custom RN child views  | `MarkerView` children              |

## Live JSX markers

`MarkerView` draws a marker with live React Native content - `Pressable`, state, Reanimated animations - on Apple Maps and Google Maps alike. The map moves it with its native projection on every camera frame: nothing is snapshotted and no JavaScript runs while the camera moves.

```tsx
<MapView
  clusteringEnabled
  renderCluster={(cluster) => (
    <MarkerView
      coordinate={cluster.coordinate}
      width={52}
      height={52}
      anchor={{ x: 0.5, y: 0.5 }}
    >
      <Pressable onPress={() => cluster.onPress()} style={styles.cluster}>
        <Text>{cluster.count}</Text>
      </Pressable>
    </MarkerView>
  )}
>
  {places.map((place) => (
    <MarkerView
      key={place.id}
      coordinate={place.coordinate}
      width={76}
      height={40}
    >
      <Pressable onPress={() => select(place.id)} style={styles.bubble}>
        <Text>{place.price} zł</Text>
      </Pressable>
    </MarkerView>
  ))}
</MapView>
```

Live markers share native clustering with `Marker`, and are mounted only while shown: a marker grouped into a cluster is unmounted, so keep persistent state in your app. Give each a fixed `width` and `height`, and animate `transform` and `opacity` inside it. For large static datasets, SDK-drawn `Marker` images remain the cheaper choice. See [Live JSX markers](docs/custom-marker-views.md) for the full contract.

## GeoJSON overlays

`<Geojson>` converts a GeoJSON object (or JSON string) into the existing marker, polyline, and polygon overlay pipeline. There is no native GeoJSON parser — conversion happens in JavaScript so overlay diffing stays shared.

```tsx
import { MapView, Geojson, type GeojsonInput } from 'react-native-better-maps';

export function DeliveryMap({
  deliveryZones,
}: {
  deliveryZones: GeojsonInput;
}) {
  return (
    <MapView style={{ flex: 1 }}>
      <Geojson
        geojson={deliveryZones}
        strokeColor="#FF3B30"
        fillColor="#FF3B3044"
        strokeWidth={2}
        onPress={(feature) => console.log(feature.properties)}
      />
    </MapView>
  );
}
```

| GeoJSON type                                           | Rendered as                    |
| ------------------------------------------------------ | ------------------------------ |
| `Point` / `MultiPoint`                                 | Marker(s)                      |
| `LineString` / `MultiLineString`                       | Polyline(s)                    |
| `Polygon` / `MultiPolygon`                             | Polygon(s)                     |
| `FeatureCollection` / `Feature` / `GeometryCollection` | Flattened into the types above |

Per-feature style follows the [simplestyle](https://github.com/mapbox/simplestyle-spec) property names used by `react-native-maps`: `stroke`, `stroke-width`, `stroke-opacity`, `fill`, `fill-opacity`, and `marker-color`. Marker titles use `properties.title` or `properties.name`; `properties.zIndex` overrides the component-level drawing order.

For large FeatureCollections, convert once with `geojsonToOverlayDescriptors` and pass the result to bulk `markers` / `polylines` / `polygons` props. Collections that expand to more than 1000 overlays log a development warning.

Not supported today: custom marker views, TopoJSON, and altitude (Z is dropped). Invalid GeoJSON is skipped with a development warning instead of crashing.

See [docs/geojson.md](docs/geojson.md) for the full geometry, style, and limit notes.

### react-native-maps migration (GeoJSON)

| react-native-maps                  | react-native-better-maps                   |
| ---------------------------------- | ------------------------------------------ |
| `<Geojson geojson={collection} />` | Same                                       |
| `color`                            | `markerColor`                              |
| `markerComponent`                  | Not supported (default markers)            |
| `lineDashPattern`                  | Not supported                              |
| `zIndex`                           | Same                                       |
| `onPress` overlay event            | `onPress(feature)` with the source Feature |
| Polygon holes                      | Supported                                  |

## Google Maps setup

Host apps must provide platform API keys for the Google Maps SDK.

### Expo

Add the config plugin to your app config:

```json
{
  "expo": {
    "plugins": [
      [
        "react-native-better-maps",
        {
          "googleMapsApiKey": "YOUR_KEY_HERE"
        }
      ]
    ]
  }
}
```

Use `iosGoogleMapsApiKey` and `androidGoogleMapsApiKey` when each platform needs a different restricted key.

The example app uses the config plugin. It reads `GOOGLE_MAPS_IOS_API_KEY` and `GOOGLE_MAPS_ANDROID_API_KEY` with `GOOGLE_MAPS_API_KEY` as a shared fallback.

### Bare React Native

On iOS, `provider="google"` needs **two** host-app settings that the config plugin normally writes together:

1. **Runtime API key** — `GoogleMapsIosApiKey` in `Info.plist` (read when the map mounts).
2. **SDK linkage** — `"betterMaps.iosGoogleProvider": "true"` in `ios/Podfile.properties.json` (read by `react-native-better-maps.podspec` during `pod install` to add the `GoogleMaps` pod).

In a bare workflow the plugin does not run, so configure both manually:

```xml
<!-- Info.plist -->
<key>GoogleMapsIosApiKey</key>
<string>YOUR_API_KEY</string>
```

```json
{
  "betterMaps.iosGoogleProvider": "true"
}
```

Then run `pod install` from `ios/`.

- Android: add `com.google.android.geo.API_KEY` metadata to `AndroidManifest.xml`.

### Google Map ID

The `google` provider accepts `googleMapId` for Google Cloud Map ID styling:

```tsx
<MapView provider="google" googleMapId="YOUR_MAP_ID" style={{ flex: 1 }} />
```

`googleMapId` is creation-time configuration for native SDK views. Changing it remounts the native map view, matching provider changes.

## Cluster press

With `clusteringEnabled`, pressing a cluster calls `onClusterPress` with the ids of its markers and the cluster's coordinate, then zooms the camera to fit those markers. Set `clusterPressBehavior="none"` to keep the camera still, for example when the app opens a list or bottom sheet for the cluster instead:

```tsx
<MapView
  style={{ flex: 1 }}
  clusteringEnabled
  clusterPressBehavior="none"
  onClusterPress={(markerIds) => openClusterSheet(markerIds)}
/>
```

`'zoom'` is the default. It fits the markers' bounds padded by 1.6× on each axis, with a span of at least 0.01°, so markers stacked on one coordinate do not zoom the map all the way in. The Google providers also keep 72 points (dp on Android) clear around the fit.

## Marker entering animations

`MapView` can configure native entering animations for markers and marker clusters:

```tsx
<MapView
  style={{ flex: 1 }}
  clusteringEnabled
  markerEnteringAnimation={{ preset: 'fade-scale', duration: 180 }}
  clusterEnteringAnimation={{ preset: 'fade' }}
>
  <Marker
    coordinate={{ latitude: 52.2297, longitude: 21.0122 }}
    enteringAnimation={false}
  />
</MapView>
```

`markerEnteringAnimation` is the map-level default for all markers, including bulk `markers` descriptors. `Marker.enteringAnimation` and bulk marker `enteringAnimation` override that default for one marker; `false` is an explicit opt-out. `clusterEnteringAnimation` applies to marker clusters when clustering is enabled.

When no animation prop is set, the default is `system`: each provider keeps its native entering behavior. Explicit presets (`fade`, `fade-scale`) are the cross-provider contract. `fade-scale` may gracefully fall back to `fade` on SDK marker surfaces that do not support efficient scaling.

Explicit configs use milliseconds. `duration` defaults to `180`, `delay` defaults to `0`, and both values are clamped to `0..3000` before they reach the native provider. `reduceMotion` defaults to `system`, which disables explicit animations when the platform Reduced Motion setting asks for it. Use `never` only when the app intentionally ignores that setting for this overlay.

On Google Maps providers, marker and cluster entering animations can reduce UI-thread frame rate when a large viewport refresh adds many markers at once. The provider caps animated markers per refresh and may show the remaining markers immediately to preserve map gesture performance. For very large marker sets, prefer clustering, shorter durations, or `markerEnteringAnimation={false}` / `clusterEnteringAnimation={false}` when smooth gestures are more important than entrance motion.

## Cluster badges

With `clusteringEnabled`, the library draws each cluster as a badge with the count on it: a blue gradient circle with a white border by default. `clusterStyle` restyles it on every provider that clusters:

```tsx
<MapView
  style={{ flex: 1 }}
  clusteringEnabled
  clusterStyle={{
    backgroundColor: '#E30613',
    textColor: '#FFFFFF',
    borderColor: '#FFFFFF',
    borderWidth: 2,
  }}
/>
```

| Field             | Default       | Description                                                                  |
| ----------------- | ------------- | ---------------------------------------------------------------------------- |
| `backgroundColor` | Blue gradient | A flat fill for the circle                                                   |
| `textColor`       | `#FFFFFF`     | Color of the count                                                           |
| `borderColor`     | `#FFFFFF`     | Color of the ring along the circle's edge                                    |
| `borderWidth`     | `2`           | Width of the ring in dp; `0` draws none                                      |
| `image`           | —             | Drawn in place of the circle, its ring and its shadow, with the count on top |

Colors are hex strings (`#RGB`, `#RGBA`, `#RRGGBB` or `#RRGGBBAA`), as everywhere else in the library; a color that does not parse keeps the default for that part. A field left out keeps the default look, so `{ textColor: '#000000' }` changes only the count.

`image` takes the same sources as a marker image (`require('./badge.png')` or `{ uri }`, under the same remote host policy). It is scaled to fit the badge, which grows with the count from 34 to 56 dp across, and the count is drawn centered on it in `textColor`. Until the image has loaded, and if it fails to, clusters show the colored badge. Changing `clusterStyle` redraws the clusters already on the map in place.

`clusterStyle` styles the library's own badge image, so it has no effect on clusters drawn by `renderCluster`. It is not available on the planned `openstreetmap` and `mapbox` providers, which have no clustering yet.

## Re-renders

Nitro compares view props by reference identity, so a prop rebuilt from unchanged data would still be re-serialized across JSI and re-applied to the native map. `MapView` guards against that on your behalf:

- Overlay arrays - whether they come from `<Marker />` children or the bulk `markers` / `polylines` / `polygons` / `circles` props - are compared field by field. Passing a freshly built array with identical content costs one comparison and nothing else.
- `markerEnteringAnimation`, `clusterEnteringAnimation` and `clusterStyle` are compared the same way, so an inline `{ preset: 'fade' }` object is fine.
- Event handlers are wrapped once per handler identity rather than once per render, and the internal `hybridRef` wrapper is created once per mount.

A re-render of the component holding the `MapView` therefore reaches native with no dirty props at all when nothing actually changed. What is left is yours to control: an arrow function created inline in JSX (`onPress={() => …}`) is a new handler on every render, so wrap it in `useCallback` if the surrounding component re-renders often.

Descriptors and the objects inside them are treated as immutable. Mutating a coordinate or a descriptor you already handed to `MapView` is **not** picked up, because the comparison sees the same object on both sides - build a new object instead:

```tsx
// Not picked up - the same coordinate object is mutated in place.
marker.coordinate.latitude = 52.5;

// Picked up.
setMarkers((current) =>
  current.map((m) =>
    m.id === 'm1'
      ? { ...m, coordinate: { ...m.coordinate, latitude: 52.5 } }
      : m,
  ),
);
```

## Overlay ids

Every overlay child has an id: native code diffs overlays by it, and `onMarkerPress`, `onMarkerDragEnd`, `onClusterPress`, `onPolylinePress`, `onPolygonPress` and `onCirclePress` report it. `MapView` takes the first of:

1. the `id` prop,
2. the element's React `key`,
3. the overlay's position among those of its kind that have neither: `marker-0`, `marker-1`, …, `polyline-0`, … (`geojson-0` for a `<Geojson>` layer).

A keyed list therefore needs nothing more, and the callbacks hand back your own ids:

```tsx
<MapView
  style={{ flex: 1 }}
  onMarkerPress={(id) => setSelected(stops.find((stop) => stop.id === id))}
>
  {stops.map((stop) => (
    <Marker key={stop.id} coordinate={stop.coordinate} title={stop.name} />
  ))}
</MapView>
```

Removing a stop removes one marker and leaves the others alone. With positional ids, every marker after it would take over the id of the one before: it is redrawn, reported under another id, and entering animations play on the wrong marker. React does not warn about a list without keys here, because `MapView` never renders its children, so `MapView` warns once in development instead, when the number of overlays without an `id` or `key` changes.

Ids only have to be unique per kind: a marker and a polyline may share one. Keys only have to be unique within one list, so when two lists hand `MapView` the same key, the later overlay gets `#2` appended (`"42#2"`) and a development warning, rather than one of the two silently not being drawn. An `id` prop is used as given - a key or position that collides with it gets the suffix instead - and two overlays of one kind with the same `id` prop are reported in development, since only one of them is drawn.

## Overlay presses

A polyline, polygon or circle reports taps only when it is tappable. A `<Polyline>`, `<Polygon>` or `<Circle>` child with an `onPress` is tappable automatically. Anything else - a child without `onPress`, and every descriptor in the bulk `polylines` / `polygons` / `circles` props - needs `tappable: true` before `onPolylinePress`, `onPolygonPress` or `onCirclePress` fires for it:

```tsx
<MapView
  style={{ flex: 1 }}
  circles={[
    {
      id: 'delivery-zone',
      center: { latitude: 52.2297, longitude: 21.0122 },
      radius: 1500,
      tappable: true,
    },
  ]}
  onCirclePress={(id) => console.log('pressed', id)}
/>
```

A tap on a shape that is not tappable passes through to the map and fires `onPress`.

> **Behavior change after 1.2.1:** circles used to be tappable by default on Apple Maps and on Google Maps for Android, but not on Google Maps for iOS. They now default to not tappable on every provider, like polylines and polygons. If you handle presses on bulk `circles`, or on `<Circle>` children without `onPress`, through `onCirclePress`, add `tappable: true` to them.

## Invalid input

A coordinate that arrives as `NaN` or out of range is dropped instead of being forwarded to MapKit and the Google Maps SDK, which throw on it:

- An invalid `region` is ignored, and the map keeps the region it already had.
- An invalid `camera` is ignored the same way, and a pitch past the range the SDKs draw is pulled back to it rather than rejected.
- `setCamera` and `animateCamera` reject an invalid camera instead of ignoring it, straight away and on both platforms - unlike a prop, they have a promise to report it on. A pitch past the drawable range is pulled back for them too.
- `animateToRegion` rejects an invalid region the same way.
- `pointForCoordinate` and `coordinateForPoint` reject a coordinate outside the world, or a point whose `x` or `y` is not finite, the same way.
- An overlay whose coordinates, ring length or radius cannot be drawn is skipped; its neighbours still render.
- Anything supplied through `region`, `camera`, the bulk `markers` prop, or a `<Marker>` / `<Polyline>` / `<Polygon>` / `<Circle>` child is reported through `console.warn` in development.

Where the check runs depends on the entry point. `region`, `camera`, `fitToCoordinates`, the two point conversions and marker descriptors are guarded natively on both platforms, so a `hybridRef` call - `setCamera`, `animateCamera` and `animateToRegion` included - cannot reach the SDKs either. Polyline, polygon and circle descriptors are additionally filtered natively on Android, where an undrawable overlay throws inside the Fabric mount transaction and would otherwise take the whole screen down. Native skips are reported to logcat on Android rather than through `console.warn`.

One gap is worth knowing about: descriptors passed through the bulk `polylines` / `polygons` / `circles` props are checked only natively on Android - on iOS they reach MapKit and the Google Maps SDK unchecked, and neither platform warns about them in development.

Valid means: latitude and longitude finite and within ±90 / ±180, region deltas finite and greater than 0, camera `zoom` / `heading` / `pitch` / `altitude` finite when supplied (with `zoom` and `heading` also small enough for the 32-bit float the SDKs keep them in), two coordinates for a polyline, three per polygon ring, and a finite radius of at least 0 for a circle. A region whose span would run past a pole is pulled back to what the map can show rather than rejected.

An optional overlay field set to `null` - the way JSON data usually says "no value" - is treated as if it were left out: `title: null`, `image: null` or `strokeColor: null` behave like no title, no image and the default stroke, in overlay children and bulk props alike.

## Capability matrix

| Capability                 | `apple` iOS                                                 | `google` iOS                               | `google` Android                           |
| -------------------------- | ----------------------------------------------------------- | ------------------------------------------ | ------------------------------------------ |
| Region / camera            | Supported                                                   | Supported                                  | Supported                                  |
| Camera animation           | Supported                                                   | Supported                                  | Supported                                  |
| Animate to region          | Supported                                                   | Supported                                  | Supported                                  |
| Visible region             | Supported                                                   | Supported                                  | Supported                                  |
| Fit to coordinates         | Supported                                                   | Supported                                  | Supported                                  |
| Screen point conversion    | Supported                                                   | Supported                                  | Supported                                  |
| Region change events       | Supported, with `isGesture`                                 | Supported, with `isGesture`                | Supported, with `isGesture`                |
| Map types                  | Standard, muted standard, satellite, hybrid; terrain falls back to standard | Standard, satellite, hybrid, terrain; muted standard falls back to standard | Standard, satellite, hybrid, terrain; muted standard falls back to standard |
| Gestures                   | Supported                                                   | Supported                                  | Supported                                  |
| User location              | Supported; host app owns permission prompt                  | Supported; host app owns permission prompt | Supported; host app owns permission prompt |
| Follow user location       | Supported                                                   | Supported                                  | Unsupported; debug builds log a warning    |
| Compass                    | Supported                                                   | Supported                                  | Supported                                  |
| Scale control              | Supported                                                   | Unsupported                                | Unsupported; debug builds log a warning    |
| Markers / overlays         | Supported                                                   | Supported                                  | Supported                                  |
| Custom marker images       | Supported                                                   | Supported                                  | Supported                                  |
| Live JSX markers           | Supported                                                   | Supported; the map renders at most 60 FPS  | Supported                                  |
| Marker callouts / dragging | Supported                                                   | Supported                                  | Supported                                  |
| Overlay press events       | Supported                                                   | Supported                                  | Supported                                  |
| GeoJSON overlays           | Supported (JS conversion)                                   | Supported (JS conversion)                  | Supported (JS conversion)                  |
| Native POI press events    | Supported on iOS 16+                                        | Supported                                  | Supported                                  |
| Native POI details         | Supported on iOS 18+ (callout, sheet, Open in Maps)         | Unsupported; taps stay event-only          | Unsupported; taps stay event-only          |
| POI filter (`pointsOfInterest`) | By category; iOS 18 categories need iOS 18          | By Google POI group, via map styles; not with `googleMapId` | By Google POI group, via map styles; not with `googleMapId` |
| Marker entering animation  | System + `fade`, `fade-scale`                               | System + `fade`; scale fallback            | System + `fade`; scale fallback            |
| Cluster entering animation | System + `fade`, `fade-scale`                               | System + `fade`; scale fallback            | System + `fade`; scale fallback            |
| Clustering                 | Supported                                                   | Supported                                  | Supported                                  |
| Cluster badge style        | Supported                                                   | Supported                                  | Supported                                  |
| Cluster press behavior     | `zoom`, `none`                                              | `zoom`, `none`                             | `zoom`, `none`                             |
| Custom styles              | Curated subset on iOS 16+                                   | Google Maps JSON styles                    | Google Maps JSON styles                    |
| Google Map ID              | Unsupported                                                 | Supported                                  | Supported                                  |

## Public API

### Components

| Component    | Description                       |
| ------------ | --------------------------------- |
| `MapView`    | Root map container                |
| `Marker`     | Point annotation                  |
| `MarkerView` | Marker drawn by live JSX          |
| `Polyline`   | Line overlay (`zIndex` on Google providers only) |
| `Polygon`    | Filled area overlay; `holes` cuts out interior rings (`zIndex` on Google providers only) |
| `Circle`     | Circular area overlay             |
| `Geojson`    | GeoJSON FeatureCollection overlay |

### Types

| Type                         | Description                                           |
| ---------------------------- | ----------------------------------------------------- |
| `Coordinate`                 | `{ latitude, longitude }`                             |
| `Point`                      | `{ x, y }` in dp from the map view's top-left corner  |
| `Region`                     | Center + span                                         |
| `RegionChangeDetails`        | `{ isGesture }` context for a region change           |
| `Camera`                     | Position, zoom, heading, pitch                        |
| `MapType`                    | `'standard' \| 'mutedStandard' \| 'satellite' \| 'hybrid' \| 'terrain'` |
| `MapProvider`                | `'apple' \| 'google' \| 'openstreetmap' \| 'mapbox'`  |
| `PoiPressEvent`              | Provider-discriminated native POI press payload       |
| `ApplePoiPressEvent`         | Apple Maps POI payload with category                  |
| `GooglePoiPressEvent`        | Google Maps POI payload with place ID                 |
| `ApplePoiCategory`           | Known MapKit POI categories plus `unknown`            |
| `PoiCategory`                | `ApplePoiCategory` without `unknown`, for `pointsOfInterest` |
| `PointsOfInterest`           | `'all' \| 'none' \| { include } \| { exclude }` POI filter |
| `ApplePoiDetailPresentation` | `'automatic' \| 'callout' \| 'sheet' \| 'openInMaps'` |
| `MapViewRef`                 | Imperative handle for the camera and screen points    |
| `MapViewProps`               | Props for `MapView`                                   |
| `MapViewPropsForProvider`    | Provider-specific `MapView` props                     |
| `MarkerDescriptor`           | Bulk marker descriptor                                |
| `MarkerProps`                | Props for `Marker`                                    |
| `MarkerViewProps`            | Props for `MarkerView`                                |
| `MarkerViewCluster`          | Cluster passed to `renderCluster`                     |
| `RenderMarkerViewCluster`    | Type of the `renderCluster` prop                      |
| `MarkerImage`                | Resolved marker image descriptor                      |
| `MarkerAnchor`               | Anchor point on marker image (0..1)                   |
| `MarkerPoint`                | Point offset in dp                                    |
| `ClusterStyle`               | Cluster badge colors, border and image                |
| `OverlayEnteringAnimation`   | Marker / marker-cluster entering animation config     |
| `PolylineProps`              | Props for `Polyline`                                  |
| `PolygonProps`               | Props for `Polygon`                                   |
| `CircleProps`                | Props for `Circle`                                    |
| `GeojsonProps`               | Props for `Geojson`                                   |
| `GeojsonFeature`             | Feature passed to `Geojson` `onPress`                 |
| `GeojsonOverlayDescriptors`  | Result of `geojsonToOverlayDescriptors`               |

### Utilities

| Function                                            | Description                                   |
| --------------------------------------------------- | --------------------------------------------- |
| `regionFromCoordinate(coord, latDelta?, lonDelta?)` | Create a `Region` from a coordinate           |
| `distanceBetween(a, b)`                             | Haversine distance in meters                  |
| `geojsonToOverlayDescriptors(geojson, options?)`    | Convert GeoJSON into bulk overlay descriptors |

## Example app

```bash
bun install
bun run example start
```

The example app lives in [example](example). It demonstrates provider switching, overlays, GeoJSON FeatureCollections, clustering, Google Map IDs, entering animation presets, and native POI tap logging.

For Google Maps in the example app, configure one shared key or platform-specific keys:

```bash
GOOGLE_MAPS_API_KEY=your_key
GOOGLE_MAPS_IOS_API_KEY=your_ios_key
GOOGLE_MAPS_ANDROID_API_KEY=your_android_key
```

See [example/.env.example](example/.env.example) for the supported environment variables.

## Documentation

- [Expo setup](docs/expo-setup.md)
- [Architecture](docs/architecture.md)
- [GeoJSON overlays](docs/geojson.md)
- [Live JSX markers](docs/custom-marker-views.md)
- [Roadmap](docs/roadmap.md)
- [Contributing](CONTRIBUTING.md)
- [Code of conduct](CODE_OF_CONDUCT.md)
- [Security policy](SECURITY.md)
- [Releasing](RELEASING.md)
- [ADRs](docs/adr)

## Common problems

| Problem                                     | Solution                                                                                                                                                       |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Map is blank when using Google Maps         | Add a Google Maps API key through the Expo config plugin, `GoogleMapsIosApiKey` in `Info.plist`, or `com.google.android.geo.API_KEY` in `AndroidManifest.xml`. |
| iOS Google Maps key set but provider errors | iOS needs both `GoogleMapsIosApiKey` in `Info.plist` **and** `"betterMaps.iosGoogleProvider": "true"` in `Podfile.properties.json`, then `pod install`. The config plugin sets both; in bare workflow or with a stale `Podfile.properties.json`, they can drift apart. |
| New Architecture errors                     | Confirm React Native `0.78+`, New Architecture, and `react-native-nitro-modules` are installed, then rebuild the native app.                                   |
| Provider throws before rendering            | Check the [supported platforms](#supported-platforms) table. `openstreetmap` and `mapbox` are reserved for future support but do not render yet.               |
| Expo Go does not load native maps           | Use a development build after `expo prebuild`; native Nitro modules are not available in Expo Go.                                                              |
| Marker animations affect gesture smoothness | For very large marker sets, prefer clustering, shorter durations, or disable marker/cluster entering animations.                                               |
| `MapView is not mounted` from a ref call    | The map view has unmounted. Calls made before the native map exists are held and replayed, so a freshly mounted map is not the cause.                          |

## Development

```bash
# Install dependencies
bun install

# Build the library
bun run build

# Run linting and type checks
bun run lint
bun run typecheck
bun run typecheck:provider-types

# Regenerate Nitro bindings after spec changes
bun run nitrogen

# Start the example app
bun run example start
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines.

## What's next

The release surface focuses on Apple MapKit and Google Maps SDK providers. Follow-up work is tracked in [docs/roadmap.md](docs/roadmap.md), including additional providers, expanded migration docs, and offline tile support.

## License

MIT - see [LICENSE](LICENSE).
