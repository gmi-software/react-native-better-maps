# Compatibility

## Requirements

| Requirement               | Version / note                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------- |
| React Native              | `0.78+`                                                                             |
| React Native architecture | New Architecture enabled                                                            |
| Nitro Modules             | `react-native-nitro-modules >=0.37.2`                                               |
| iOS                       | `16.0+`                                                                             |
| Android                   | `minSdkVersion 24+`                                                                 |
| Expo                      | SDK 56+ (SDK 58 builds in CI, device check pending); development build, not Expo Go |

| Expo SDK | React Native | Status                                         |
| -------- | ------------ | ---------------------------------------------- |
| 58       | 0.88         | Builds in CI, device check pending             |
| 57       | 0.86         | Verified with Nitro 0.35, 0.37 recheck pending |
| 56       | 0.85         | Verified with Nitro 0.35, 0.37 recheck pending |

## Supported platforms

| Platform | Default provider | Available providers |
| -------- | ---------------- | ------------------- |
| iOS      | `apple`          | `apple`, `google`   |
| Android  | `google`         | `google`            |

Unsupported explicit providers throw before a native map view is created. See
[Map providers](guides/providers.md).

## Capability matrix

What each provider supports. Details are in each feature's guide and in
[Limitations](limitations.md).

| Capability                      | `apple` iOS                                                                 | `google` iOS                                                                | `google` Android                                                            |
| ------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Region / camera                 | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Camera animation                | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Animate to region               | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Visible region                  | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Fit to coordinates              | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Screen point conversion         | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Region change events            | Supported, with `isGesture`                                                 | Supported, with `isGesture`                                                 | Supported, with `isGesture`                                                 |
| Map types                       | Standard, muted standard, satellite, hybrid; terrain falls back to standard | Standard, satellite, hybrid, terrain; muted standard falls back to standard | Standard, satellite, hybrid, terrain; muted standard falls back to standard |
| Gestures                        | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| User location                   | Supported; host app owns permission prompt                                  | Supported; host app owns permission prompt                                  | Supported; host app owns permission prompt                                  |
| Follow user location            | Supported                                                                   | Supported                                                                   | Unsupported; debug builds log a warning                                     |
| Compass                         | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Scale control                   | Supported                                                                   | Unsupported                                                                 | Unsupported; debug builds log a warning                                     |
| Map toolbar                     | Unsupported                                                                 | Unsupported; debug builds log a warning                                     | Supported                                                                   |
| Markers / overlays              | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Custom marker images            | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Live JSX markers                | Supported                                                                   | Supported; the map renders at most 60 FPS                                   | Supported                                                                   |
| Marker callouts / dragging      | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Overlay press events            | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| GeoJSON overlays                | Supported (JS conversion)                                                   | Supported (JS conversion)                                                   | Supported (JS conversion)                                                   |
| Native POI press events         | Supported on iOS 16+                                                        | Supported                                                                   | Supported                                                                   |
| Native POI details              | Supported on iOS 18+ (callout, sheet, Open in Maps)                         | Unsupported; taps stay event-only                                           | Unsupported; taps stay event-only                                           |
| POI filter (`pointsOfInterest`) | By category; iOS 18 categories need iOS 18                                  | By Google POI group, via map styles; not with `googleMapId`                 | By Google POI group, via map styles; not with `googleMapId`                 |
| Marker entering animation       | System + `fade`, `fade-scale`                                               | System + `fade`, `fade-scale`                                               | System + `fade`; scale fallback                                             |
| Cluster entering animation      | System + `fade`, `fade-scale`                                               | System + `fade`, `fade-scale`                                               | System + `fade`; scale fallback                                             |
| Clustering                      | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Cluster badge style             | Supported                                                                   | Supported                                                                   | Supported                                                                   |
| Cluster press behavior          | `zoom`, `none`                                                              | `zoom`, `none`                                                              | `zoom`, `none`                                                              |
| Custom styles                   | Curated subset on iOS 16+                                                   | Google Maps JSON styles                                                     | Google Maps JSON styles                                                     |
| Google Map ID                   | Unsupported                                                                 | Supported                                                                   | Supported                                                                   |
