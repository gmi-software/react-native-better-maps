# Markers

`Marker` draws a marker with the map SDK itself: the default pin, a color, or a
bitmap image. It is the cheapest marker for large datasets. For markers made of
live React Native views, use [`MarkerView`](live-markers.md).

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

| Source        | Example                | Notes                                                  |
| ------------- | ---------------------- | ------------------------------------------------------ |
| Bundled asset | `require('./pin.png')` | Resolved on JS side before crossing Nitro              |
| Local URI     | `{ uri: 'file:///…' }` | Platform file paths                                    |
| Remote URL    | `{ uri: 'https://…' }` | Async fetch, cached; the host is restricted, see below |

### Remote image hosts

A remote URL you pass yourself — `image={{ uri: someUrl }}` — is checked on both platforms before
the image is fetched. The URL must use `http`/`https`, must not carry `user:password@`, and its
host must not resolve to a private address: loopback, any-local, link-local, site-local,
multicast, IPv6 unique-local, a `.local`/`.localhost` name, or a cloud metadata endpoint. Every
redirect target is checked the same way, so a permitted host cannot forward the fetch to a blocked
one, and a redirect from `https` to `http` is not followed. This guards the common case of a
marker icon URL arriving as data from an API.

Android also checks the address the connection is actually made to, before it sends the request,
when it connects directly. Through a proxy, the proxy resolves the host, so only the URL is checked.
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

| Prop           | Default            | Description                                                                                                                                |
| -------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `anchor`       | `{ x: 0.5, y: 1 }` | Point on the image aligned to the coordinate                                                                                               |
| `centerOffset` | —                  | Extra offset in dp (MapKit-style)                                                                                                          |
| `rotation`     | `0`                | Clockwise rotation in degrees                                                                                                              |
| `flat`         | `false`            | Lie flat on the map and turn with it (Google Maps). Apple Maps has no flat markers: it draws a flat marker upright, without its `rotation` |
| `opacity`      | `1`                | Marker opacity from 0 to 1                                                                                                                 |
| `markerColor`  | —                  | Color applied to the default marker                                                                                                        |
| `zIndex`       | —                  | Drawing order relative to other map overlays                                                                                               |

Platform notes:

- Recommended icon size: up to **128×128 dp**; larger bitmaps are downscaled when `width`/`height` are provided.
- Display size: an explicit `width` and `height` (in dp) win. Without them, `scale` maps the bitmap's pixels to dp, so a 50×82 px remote image with `scale: 2` draws at 25×41 dp on every device. Without either, a remote image keeps its pixel size.
- Retina assets: pass `require()` and let Metro resolve `@2x`/`@3x`; it fills in `width`/`height` for you.
- Until its image is ready, or after the load failed, a marker with `image` is invisible rather than the default pin. Changing `image` keeps the current image until the new one is ready, and a cached image is swapped in place. Failed loads log one warning per image (tag/category `NitroMaps`).
- Remote images are cached in memory once decoded. Android keeps nothing on disk. On iOS the download goes through a default `URLSession`, whose shared URL cache can also store cacheable responses on disk.
- `Marker` takes no React children (`<Marker><View /></Marker>`); draw custom views with [`MarkerView`](live-markers.md).

## Large marker sets

Without clustering, up to 500 markers are all drawn. Above 500, and whenever
`clusteringEnabled` is set, the map works out which markers to draw as the camera
moves, off the main thread. `Marker` and `MarkerView` count alike,
whether they come from children or from the bulk `markers` prop.

- With `clusteringEnabled`, nearby markers are grouped into clusters. See
  [Clustering](clustering.md).
- Without it, the map draws only the markers in and around the visible region,
  and about this many at most, depending on how much latitude is in view:

  | Latitude in view | Markers drawn, about | Grid cells |
  | ---------------- | -------------------- | ---------- |
  | under 0.08°      | 2,000                | 2,025      |
  | under 0.5°       | 800                  | 812        |
  | under 2°         | 350                  | 361        |
  | 2° or more       | 200                  | 210        |

  When more markers than that are in view, the map keeps one marker per cell
  of an even grid over the view, so the markers it draws stay spread out; the
  grid's cell count is the real upper bound. Zooming in shows the others,
  except markers on the same or nearly the same spot: they share a cell at
  every zoom, so only one of them is drawn. Cluster those.

For thousands of markers that should all stay visible, turn on clustering.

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

Explicit configs use milliseconds. `duration` defaults to `180`, `delay` defaults to `0`, and both values are clamped to `0..3000` before they reach the native provider. One exception: Google Maps on iOS draws the `fade` preset with the SDK's own fade-in, which ignores `duration` and `delay`. `reduceMotion` defaults to `system`, which disables explicit animations when the platform Reduced Motion setting asks for it. Use `never` only when the app intentionally ignores that setting for this overlay.

On Google Maps providers, marker and cluster entering animations can reduce UI-thread frame rate when a large viewport refresh adds many markers at once. The provider caps animated markers per refresh and may show the remaining markers immediately to preserve map gesture performance. For very large marker sets, prefer clustering, shorter durations, or `markerEnteringAnimation={false}` / `clusterEnteringAnimation={false}` when smooth gestures are more important than entrance motion.
