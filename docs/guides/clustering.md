# Clustering

With `clusteringEnabled`, the map groups nearby markers, `Marker` and
`MarkerView` alike, into clusters as the camera moves. This guide covers what
pressing a cluster does and how its badge looks. To draw clusters with JSX, see
[`renderCluster`](live-markers.md); to animate them in, see
[Marker entering animations](markers.md#marker-entering-animations).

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
