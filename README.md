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

## Public API

### Components

| Component    | Description                       |
| ------------ | --------------------------------- |
| `MapView`    | Root map container                |
| `Marker`     | Point annotation                  |
| `MarkerView` | Marker drawn by live JSX          |
| `Polyline`   | Line overlay                      |
| `Polygon`    | Filled area overlay               |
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

## License

MIT - see [LICENSE](LICENSE).
