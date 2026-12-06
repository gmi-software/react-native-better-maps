# Migrating from react-native-maps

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
