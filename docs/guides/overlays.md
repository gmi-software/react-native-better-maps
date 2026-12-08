# Overlays

How markers, polylines, polygons and circles are identified, when shapes report
presses, what a re-render costs, and what happens to input the map cannot draw.
This applies to overlay children (`<Marker>`, `<Polyline>`, …) and to the bulk
`markers`, `polylines`, `polygons` and `circles` props alike, except for ids:
the id rules below are for children. An entry of a bulk prop has a required
`id` that is used as given, so keep those unique within each kind.

## Overlay ids

Every overlay child has an id: native code diffs overlays by it, and `onMarkerPress`, `onMarkerDragEnd`, `onPolylinePress`, `onPolygonPress` and `onCirclePress` report it. `onClusterPress` reports the ids of the markers in the cluster, with the cluster's coordinate. `MapView` takes the first of:

1. the `id` prop,
2. the element's React `key`,
3. the overlay's position among those of its kind that have neither: `marker-0`, `marker-1`, …, `polyline-0`, … (`geojson-0` for a `<Geojson>` layer).

A `<Geojson>` child's id names the layer, not its overlays. Each overlay it creates gets `<layer>:<feature id>:<kind>-<n>`, or `<layer>:<kind>-<n>` for a feature without an id, so a point feature `hub` in `<Geojson id="delivery">` is reported to `onMarkerPress` as `delivery:hub:marker-0`.

A keyed list therefore needs nothing more, and the callbacks hand back your own ids. React turns every `key` into a string, so a numeric id comes back as a string:

```tsx
<MapView
  style={{ flex: 1 }}
  onMarkerPress={(id) =>
    setSelected(stops.find((stop) => String(stop.id) === id))
  }
>
  {stops.map((stop) => (
    <Marker key={stop.id} coordinate={stop.coordinate} title={stop.name} />
  ))}
</MapView>
```

Removing a stop removes one marker and leaves the others alone. With positional ids, every marker after it would take over the id of the one before: it is redrawn, reported under another id, and entering animations play on the wrong marker. React does not warn about a list without keys here, because `MapView` never renders its children, so `MapView` warns once in development instead, when the number of overlays without an `id` or `key` changes.

Ids only have to be unique per kind: a marker and a polyline may share one. Keys only have to be unique within one list, so when two lists hand `MapView` the same key, the later overlay gets `#2` appended (`"42#2"`) and a development warning, rather than one of the two silently not being drawn. An `id` prop is used as given - a key or position that collides with it gets the suffix instead - and two overlays of one kind with the same `id` prop are reported in development, since only one of them is drawn.

## Overlay presses

A polyline, polygon or circle reports taps only when it is tappable. A `<Polyline>`, `<Polygon>` or `<Circle>` child with an `onPress` is tappable automatically, unless it sets `tappable={false}`. Anything else - a child without `onPress`, and every descriptor in the bulk `polylines` / `polygons` / `circles` props - needs `tappable: true` before `onPolylinePress`, `onPolygonPress` or `onCirclePress` fires for it:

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

## Shape order and polygon holes

`Polyline` and `Polygon` accept `zIndex`. On Google Maps it controls
the order among shapes; it does not draw a shape above markers. Apple MapKit
does not expose shape z-order, so `zIndex` has no effect there. On Google
iOS, `zIndex` is an integer: a fractional value is truncated toward zero.

`Polygon` accepts `holes`, an array of inner rings. Each ring cuts a hole out
of the outer boundary in `coordinates`; use one `Coordinate[]` per hole.

## Re-renders

Nitro compares view props by reference identity, so a prop rebuilt from unchanged data would still be re-serialized across JSI and re-applied to the native map. `MapView` guards against that on your behalf:

- Overlay arrays - whether they come from `<Marker />` children or the bulk `markers` / `polylines` / `polygons` / `circles` props - are compared field by field. A freshly built array with identical content costs no native update, but it is still normalized and compared in JS, which allocates new descriptors for a bulk array. For thousands of markers, keep the array stable with `useMemo`.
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

## Invalid input

A coordinate that arrives as `NaN` or out of range is dropped instead of being forwarded to MapKit and the Google Maps SDK, which throw on it:

- An invalid `region` is ignored, and the map keeps the region it already had.
- An invalid `camera` is ignored the same way, and a pitch past the range the SDKs draw is pulled back to it rather than rejected.
- `setCamera` and `animateCamera` reject an invalid camera instead of ignoring it, straight away and on both platforms - unlike a prop, they have a promise to report it on. A pitch past the drawable range is pulled back for them too.
- `animateToRegion` rejects an invalid region the same way.
- `pointForCoordinate` and `coordinateForPoint` reject a coordinate outside the world, or a point whose `x` or `y` is not finite, the same way.
- An overlay whose coordinates, ring length or radius cannot be drawn is skipped; its neighbours still render. On iOS, shapes from the bulk `polylines` / `polygons` / `circles` props and from `<Geojson>` children are the exception: they are not range-checked, see below.
- Anything supplied through `region`, `camera`, the bulk `markers` prop, or a `<Marker>` / `<Polyline>` / `<Polygon>` / `<Circle>` child is reported through `console.warn` in development.

Where the check runs depends on the entry point. `region`, `camera`, `fitToCoordinates`, the two point conversions and marker descriptors are guarded natively on both platforms, so a `hybridRef` call - `setCamera`, `animateCamera` and `animateToRegion` included - cannot reach the SDKs either. Polyline, polygon and circle descriptors are additionally filtered natively on Android, where an undrawable overlay throws inside the Fabric mount transaction and would otherwise take the whole screen down. Native skips are reported to logcat on Android rather than through `console.warn`.

One gap is worth knowing about: descriptors passed through the bulk `polylines` / `polygons` / `circles` props are checked only natively on Android - on iOS they reach MapKit and the Google Maps SDK unchecked, and neither platform warns about them in development. Shapes a `<Geojson>` child creates take the same path: GeoJSON positions are checked only for being finite numbers, so a latitude of 91 reaches the iOS SDKs unchecked.

Valid means: latitude and longitude finite and within ±90 / ±180, region deltas finite and greater than 0, camera `zoom` / `heading` / `pitch` / `altitude` finite when supplied (with `zoom` and `heading` also small enough for the 32-bit float the SDKs keep them in), two coordinates for a polyline, three per polygon ring, and a finite radius of at least 0 for a circle. A region whose span would run past a pole is pulled back to what the map can show rather than rejected.

An optional overlay field set to `null` - the way JSON data usually says "no value" - is treated as if it were left out: `title: null`, `image: null` or `strokeColor: null` behave like no title, no image and the default stroke, in overlay children and bulk props alike.
