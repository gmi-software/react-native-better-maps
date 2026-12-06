# GeoJSON overlays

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

`Geojson` renders a GeoJSON object as existing map overlays. Conversion happens in JavaScript and reuses the marker, polyline, and polygon descriptor pipeline on iOS and Android.

## Supported geometry

| GeoJSON type         | Overlay                       |
| -------------------- | ----------------------------- |
| `Point`              | `Marker`                      |
| `MultiPoint`         | One `Marker` per position     |
| `LineString`         | `Polyline`                    |
| `MultiLineString`    | One `Polyline` per line       |
| `Polygon`            | `Polygon` with interior holes |
| `MultiPolygon`       | One `Polygon` per part        |
| `Feature`            | Inner geometry                |
| `FeatureCollection`  | Each feature                  |
| `GeometryCollection` | Each nested geometry          |

Coordinates are `[longitude, latitude]`. A third value (altitude) is ignored.

## Style

Component props supply defaults. Feature `properties` override them using simplestyle names:

| Property         | Applies to    | Notes                          |
| ---------------- | ------------- | ------------------------------ |
| `stroke`         | Line, polygon | Hex color                      |
| `stroke-width`   | Line, polygon | Density-independent pixels     |
| `stroke-opacity` | Line, polygon | Replaces alpha on hex `stroke` |
| `fill`           | Polygon       | Hex color                      |
| `fill-opacity`   | Polygon       | Replaces alpha on hex `fill`   |
| `marker-color`   | Point         | Default marker color           |
| `title` / `name` | Point         | Marker title                   |
| `zIndex`         | All overlays  | Drawing order                  |

Colors follow the library-wide format: `#RGB`, `#RGBA`, `#RRGGBB`, or `#RRGGBBAA` with alpha last. Opacity properties replace the color's alpha, so `fill: '#34C75980'` with `fill-opacity: 0.25` becomes `#34C75940`. Non-hex colors are left unchanged.

Component-level `markerColor` and `zIndex` provide defaults. Feature properties take precedence. `zIndex` applies to every generated Google Maps overlay and to Apple Maps markers; MapKit does not expose shape overlay z-ordering.

`onPress` receives the original `GeojsonFeature`, including `properties`.

## Limits

- Prefer `geojsonToOverlayDescriptors` plus bulk `MapView` overlay props above about 1000 generated overlays.
- Point styling supports title text and default marker color; custom marker views are not applied.
- TopoJSON is not parsed. Convert it to GeoJSON first.
- Invalid GeoJSON does not throw. It is skipped with a development warning.

## Bulk conversion

```tsx
import { MapView, geojsonToOverlayDescriptors } from 'react-native-better-maps';

const overlays = geojsonToOverlayDescriptors(deliveryZones, {
  strokeColor: '#FF3B30',
  fillColor: '#FF3B3044',
  strokeWidth: 2,
});

export function DeliveryZonesMap() {
  return (
    <MapView
      markers={overlays.markers}
      polylines={overlays.polylines}
      polygons={overlays.polygons}
      onPolygonPress={(id) => {
        console.log(overlays.featuresByOverlayId[id]?.properties);
      }}
    />
  );
}
```
