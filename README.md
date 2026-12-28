<img width="2170" height="725" alt="react-native-better-maps" src="./assets/react-native-better-maps.png" />

<div align="center">

**Your react-native-maps screen mounts a React view for every marker? Hand the map your data instead.**

A replacement for **[react-native-maps](https://github.com/react-native-maps/react-native-maps)**: Apple Maps and Google Maps on iOS, Google Maps on Android, behind one typed API and rendered natively through **[Nitro Views](https://nitro.margelo.com/docs/guides/view-components)**. Markers, shapes and GeoJSON reach the map as data, with no view per marker and no bitmap snapshots, and clustering is built in. Markers made of live React Native views are there when you need them.

[![npm version](https://img.shields.io/npm/v/react-native-better-maps.svg)](https://www.npmjs.com/package/react-native-better-maps)
[![npm downloads](https://img.shields.io/npm/dw/react-native-better-maps.svg)](https://www.npmjs.com/package/react-native-better-maps)
[![GitHub stars](https://img.shields.io/github/stars/gmi-software/react-native-better-maps?style=flat)](https://github.com/gmi-software/react-native-better-maps/stargazers)
[![New Architecture](https://img.shields.io/badge/New_Architecture-required-0F52FF.svg)](https://reactnative.dev/architecture/landing-page)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![CI](https://github.com/gmi-software/react-native-better-maps/actions/workflows/ci.yml/badge.svg)](https://github.com/gmi-software/react-native-better-maps/actions/workflows/ci.yml)

[Clustering](#clustering-compared) • [Migration](#migration) • [Installation](#installation) • [Usage](#usage) • [Documentation](#documentation) • [Example app](./example)

</div>

## Clustering compared

The same marker clustering scenario in `react-native-better-maps` and in `react-native-maps` with `react-native-clusterer`.

<table>
  <tr>
    <th></th>
    <th>react-native-better-maps</th>
    <th>react-native-maps + react-native-clusterer</th>
  </tr>
  <tr>
    <td>iOS, Apple Maps</td>
    <td><img src="./assets/react-native-better-maps-ios-apple-maps.gif" alt="react-native-better-maps clustering on iOS Apple Maps" width="100%" /></td>
    <td><img src="./assets/react-native-maps-clusterer-ios-apple-maps.gif" alt="react-native-maps with react-native-clusterer on iOS Apple Maps" width="100%" /></td>
  </tr>
  <tr>
    <td>Android, Google Maps</td>
    <td><img src="./assets/react-native-better-maps-android-google-maps.gif" alt="react-native-better-maps clustering on Android Google Maps" width="100%" /></td>
    <td><img src="./assets/react-native-maps-clusterer-android-google-maps.gif" alt="react-native-maps with react-native-clusterer on Android Google Maps" width="100%" /></td>
  </tr>
</table>

## Migration

Remove `react-native-maps`, [install](#installation) this library, then:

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

Imports are named, and a `region` that keeps its value is applied once, so it also serves as the initial region. Custom marker views move to `MarkerView`. [Migrating from react-native-maps](docs/migrating-from-react-native-maps.md) covers methods, region events, markers and GeoJSON.

## Installation

iOS 16.0+ and Android 7.0+ (API 24), React Native **0.78+** with the **New Architecture**, and `react-native-nitro-modules` 0.37.2+. Expo SDK 56+ needs a [development build](https://docs.expo.dev/develop/development-builds/introduction/); Expo Go does not work.

```bash
npm install react-native-better-maps react-native-nitro-modules
cd ios && pod install && cd ..
```

Rebuild the native app after installing. With Expo, install with `npx expo install`, add the config plugin, then run `npx expo prebuild` and `npx expo run:ios` or `run:android`: see [Setup](docs/guides/setup.md).

> [!IMPORTANT]
> Google Maps needs an API key: always on Android, and on iOS with `provider="google"`. Without one the map stays blank. The Expo config plugin writes the keys and the location permission strings for you; a bare React Native app sets them by hand. See [Setup](docs/guides/setup.md). Apple Maps needs no key.

## Usage

```tsx
import { MapView, Marker, Polyline } from 'react-native-better-maps';

const warsaw = { latitude: 52.2297, longitude: 21.0122 };

export function CityMap() {
  return (
    <MapView
      style={{ flex: 1 }}
      region={{ ...warsaw, latitudeDelta: 0.05, longitudeDelta: 0.05 }}
      onRegionChangeComplete={(region, details) =>
        console.log(region, details.isGesture)
      }
    >
      <Marker coordinate={warsaw} title="Warsaw" image={require('./pin.png')} />
      <Polyline
        coordinates={[warsaw, { latitude: 52.237, longitude: 21.017 }]}
        strokeColor="#FF0000"
        strokeWidth={3}
      />
    </MapView>
  );
}
```

iOS uses Apple Maps and Android Google Maps unless you set `provider`. Markers and shapes can also be passed as arrays through the `markers`, `polylines`, `polygons` and `circles` props: see [Overlays](docs/guides/overlays.md).

## Documentation

|                                                                              |                                                                                            |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| [API reference](docs/api.md)                                                 | Every component, prop, ref method, event and type                                          |
| [Setup](docs/guides/setup.md)                                                | The Expo config plugin, Google Maps API keys, bare React Native                            |
| [Map providers](docs/guides/providers.md)                                    | Choosing Apple Maps or Google Maps, provider-specific props, Google Map IDs                |
| [Camera and region events](docs/guides/camera.md)                            | Moving the camera from code, when its promises settle, screen points, region change events |
| [Markers](docs/guides/markers.md)                                            | Bitmap marker images, remote image hosts, entering animations                              |
| [Live JSX markers](docs/guides/live-markers.md)                              | `MarkerView`: markers made of interactive, animated React Native views                     |
| [Clustering](docs/guides/clustering.md)                                      | Cluster presses and cluster badges                                                         |
| [Overlays](docs/guides/overlays.md)                                          | Overlay ids, shape presses, re-renders, invalid input                                      |
| [GeoJSON](docs/guides/geojson.md)                                            | FeatureCollections as markers, polylines and polygons                                      |
| [Points of interest](docs/guides/points-of-interest.md)                      | Taps on the map's own places, Apple's place details, filtering them                        |
| [Compatibility](docs/compatibility.md)                                       | Requirements, supported platforms and the capability matrix per provider                   |
| [Migrating from react-native-maps](docs/migrating-from-react-native-maps.md) | The minimal change, methods, region events, markers, GeoJSON                               |
| [Upgrading from 1.2](docs/upgrading.md)                                      | Behavior that changed in 1.3.0, and what to do about it                                    |
| [Limitations](docs/limitations.md)                                           | What the library does not do yet, and what's next                                          |
| [Troubleshooting](docs/troubleshooting.md)                                   | Blank maps, Google Maps keys, Expo Go, New Architecture errors                             |
| [Architecture](ARCHITECTURE.md)                                              | Layers, provider adapters and the overlay pipeline; decisions in [docs/adr](docs/adr)      |
| [Example app](./example)                                                     | Every feature in one Expo app, on both providers                                           |

AI coding agents learn this API and the migration from react-native-maps with the [agent skill](https://github.com/gmi-software/better-skills/tree/main/skills/react-native-better-maps): `npx skills add gmi-software/better-skills --skill react-native-better-maps`.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for the toolchain, native builds, tests and commit conventions. Releases are published from CI, see [RELEASING.md](./RELEASING.md). Report vulnerabilities privately, see [SECURITY.md](./SECURITY.md).

## License

MIT, see [LICENSE](./LICENSE).

---

<div align="center">

Built and maintained by [GMI Software](https://gmi.software/open-source). If it saves your map screen, a ⭐ helps other React Native developers find it.

Keeping react-native-maps? Find our clustering library in the [React Native project list](https://github.com/gmi-software).

</div>
