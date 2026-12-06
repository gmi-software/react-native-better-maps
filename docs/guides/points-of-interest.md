# Points of interest

Restaurants, parks, shops and other places on the base map belong to the map
provider, not to your app. This guide covers reporting taps on them, showing
Apple's place details, and choosing which of them the map shows.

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

| Value          | MapKit presentation                                                              |
| -------------- | -------------------------------------------------------------------------------- |
| `'automatic'`  | MapKit picks the presentation for the current context                            |
| `'callout'`    | Callout anchored to the selected place                                           |
| `'sheet'`      | Sheet from the map's view controller; falls back to callout if none is available |
| `'openInMaps'` | Affordance that opens the place in the Maps app                                  |

- Setting the prop enables selectable points of interest on its own; `onPoiPress` is optional. When both are set, the event fires immediately and the native details open for the same tap.
- Without the prop, a POI tap emits `onPoiPress` and the native selection is cleared right away. With the prop, the place stays selected while its details are shown.
- On iOS 16 and 17 the prop is a no-op: POI taps still emit `onPoiPress` and the selection is cleared, but no native details appear.
- The Google Maps SDK (iOS and Android) has no equivalent native place-detail surface, so Google POI taps remain event-only.

## Filtering points of interest

`pointsOfInterest` picks which provider-owned points of interest the base map shows. On Apple Maps, pair it with `mapType="mutedStandard"` for a quiet map under your own pins; Google Maps draws `mutedStandard` as `standard`, so mute it there with a `customMapStyle`:

```tsx
<MapView mapType="mutedStandard" pointsOfInterest="none" style={{ flex: 1 }} />

<MapView pointsOfInterest={{ exclude: ['restaurant', 'store'] }} style={{ flex: 1 }} />

<MapView pointsOfInterest={{ include: ['park', 'museum'] }} style={{ flex: 1 }} />
```

| Value                        | Shows                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ |
| omitted                      | The provider default (all)                                                                             |
| `'all'`                      | Every POI. On Google Maps it adds no style rules, so POIs that your `customMapStyle` hides stay hidden |
| `'none'`                     | No POI                                                                                                 |
| `{ include: PoiCategory[] }` | Only these categories                                                                                  |
| `{ exclude: PoiCategory[] }` | Every category but these                                                                               |

`PoiCategory` is `ApplePoiCategory` without `unknown`.

- **Apple MapKit** filters by category through `MKPointOfInterestFilter`. The prop overrides the POI rules in `customMapStyle`; without it, a style rule that turns `poi`, `poi.business`, `poi.park`, `poi.medical`, `poi.school` or `poi.sports_complex` off hides every POI. Rules for other `poi.*` types, such as `poi.attraction`, are ignored. Categories added in iOS 18 (such as `beauty`, `castle` or `hiking`) are skipped on iOS 16 and 17. Satellite maps show no POIs either way.
- **Google Maps** has no category filter, so the prop becomes style rules. They come before your `customMapStyle` rules, so a rule of yours for the same feature wins. `'none'` and every `include` filter also hide `transit.station`, where Google files airports and transit stops; a `transit.station` rule in `customMapStyle` with `visibility: "on"` shows them again; a rule that only changes their color does not. Google groups POIs more coarsely, and each category stands for its group:

  | Google feature type    | Categories                                                                                                                                                                                                                                                                                                  |
  | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `poi.attraction`       | `amusementPark`, `aquarium`, `castle`, `fortress`, `landmark`, `museum`, `nationalMonument`, `planetarium`, `zoo`                                                                                                                                                                                           |
  | `poi.business`         | `animalService`, `atm`, `automotiveRepair`, `bakery`, `bank`, `beauty`, `bowling`, `brewery`, `cafe`, `carRental`, `distillery`, `evCharger`, `fitnessCenter`, `foodMarket`, `gasStation`, `hotel`, `laundry`, `movieTheater`, `musicVenue`, `nightlife`, `restaurant`, `spa`, `store`, `theater`, `winery` |
  | `poi.government`       | `postOffice`                                                                                                                                                                                                                                                                                                |
  | `poi.medical`          | `fireStation`, `hospital`, `pharmacy`, `police`                                                                                                                                                                                                                                                             |
  | `poi.park`             | `nationalPark`, `park`, `playground`                                                                                                                                                                                                                                                                        |
  | `poi.place_of_worship` | `religiousSite`                                                                                                                                                                                                                                                                                             |
  | `poi.school`           | `school`, `university`                                                                                                                                                                                                                                                                                      |
  | `poi.sports_complex`   | `baseball`, `basketball`, `golf`, `soccer`, `stadium`, `tennis`, `volleyball`                                                                                                                                                                                                                               |

  Excluding `restaurant` therefore hides every business, and including it shows every business. The other categories (`airport`, `beach`, `campground`, `fishing`, `hiking`, `kayaking`, `library`, `mailbox`, `marina`, `miniGolf`, `goKart`, `parking`, `publicTransport`, `restroom`, `rockClimbing`, `rvPark`, `skatePark`, `skating`, `skiing`, `surfing`, `swimming`, `fairground`, `conventionCenter`) have no Google POI type: they are ignored in `exclude` and stay hidden with `include`.

- Google Maps ignores styles when `googleMapId` is set, so the prop has no effect there; debug builds log a warning. Set POI visibility in the cloud map style instead.
- `openstreetmap` and `mapbox` reject the prop at the type level.
