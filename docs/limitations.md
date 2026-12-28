# Limitations

What the library does not do today, per provider where it differs. The
[capability matrix](compatibility.md#capability-matrix) lists what each
provider supports.

- **Providers.** `apple` and `google` render on iOS, `google` on Android.
  `openstreetmap` and `mapbox` are reserved in the `MapProvider` type for
  future native implementations and throw before a map view is created.
- **Custom callouts.** Markers show the provider's own callout with `title`
  and `subtitle`. There is no `Callout` component.
- **Tile overlays.** No URL, WMS or local tile layers, and no offline tiles.
- **User location.** The library shows the location layer only: asking for
  the permission, and the `Info.plist` / manifest entries, are the app's job.
  `followsUserLocation` is ignored on Android, where the Google Maps SDK has no
  follow mode (debug builds log a warning). There is no `onUserLocationChange`.
- **Scale control.** `showsScale` works on Apple Maps only: the Google Maps SDK
  has no scale bar.
- **Map toolbar.** `toolbarEnabled` works on Android only: Apple Maps and the
  Google Maps SDK for iOS have no map toolbar.
- **Native place details.** `applePoiDetailPresentation` needs Apple Maps on
  iOS 18+. The Google Maps SDK has no equivalent, so Google POI taps are
  event-only.
- **Map styles.** Apple Maps maps a curated subset of Google's JSON styles.
  With `googleMapId`, Google Maps ignores `customMapStyle` and
  `pointsOfInterest`.
- **Large marker sets.** Without clustering, a map with more than 500 markers
  draws only those in and around the view. When more are in view than a
  zoom-dependent limit, from about 2,000 zoomed in to 200 zoomed out, it draws
  an evenly spread subset of at most that many, and fewer where markers
  overlap. See
  [Large marker sets](guides/markers.md#large-marker-sets).
- **Polylines.** No `lineDashPattern`.
- **GeoJSON.** Points become default markers (no `markerComponent`), TopoJSON
  is not parsed, and altitude is dropped.
- **Live JSX markers.** `MarkerView` content is screen-aligned and drawn above
  SDK markers. It does not take part in SDK collision, pitch occlusion,
  dragging, callouts or flat rotation. See
  [Live JSX markers](guides/live-markers.md).

## What's next

Tracked on GitHub:

- [OpenStreetMap provider](https://github.com/gmi-software/react-native-better-maps/issues/3) and [Mapbox provider](https://github.com/gmi-software/react-native-better-maps/issues/4)
- [Callout component](https://github.com/gmi-software/react-native-better-maps/issues/15)
- [Tile overlay layers](https://github.com/gmi-software/react-native-better-maps/issues/17)
- [`onUserLocationChange`](https://github.com/gmi-software/react-native-better-maps/issues/184) and [follow modes that behave the same on every provider](https://github.com/gmi-software/react-native-better-maps/issues/185)
- [`lineDashPattern`](https://github.com/gmi-software/react-native-better-maps/issues/115)
- [The full migration guide from react-native-maps](https://github.com/gmi-software/react-native-better-maps/issues/13)
