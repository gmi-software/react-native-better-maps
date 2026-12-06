package com.margelo.nitro.nitromaps

import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.sqrt

internal object MarkerViewportFilter {
  /**
   * Precise viewport filter + spatial subsample over pre-narrowed candidates.
   *
   * The caller (spatial index) has already restricted [candidates] to cells
   * near the bounds, so this runs over a small set and is safe to call off the
   * main thread.
   */
  fun displaySubset(
    candidates: List<MarkerDescriptor>,
    bounds: LatLngBounds,
    latitudeSpan: Double,
  ): List<MarkerDescriptor> {
    val maxCount = MarkerDisplayBudget.maxMarkers(latitudeSpan)
    val paddedBounds = bounds.expandBy(PADDING)

    val visible =
      candidates.filter { descriptor ->
        paddedBounds.contains(
          LatLng(descriptor.coordinate.latitude, descriptor.coordinate.longitude),
        )
      }

    if (visible.size <= maxCount) {
      return visible
    }

    return spatialSubsample(visible, maxCount, bounds).toList()
  }

  private fun spatialSubsample(
    markers: List<MarkerDescriptor>,
    maxCount: Int,
    bounds: LatLngBounds,
  ): Array<MarkerDescriptor> {
    val columns = ceil(sqrt(maxCount.toDouble())).toInt()
    val rows = ceil(maxCount.toDouble() / columns).toInt()

    val latMin = bounds.southwest.latitude
    val latMax = bounds.northeast.latitude
    val lonMin = bounds.southwest.longitude
    val lonMax = bounds.northeast.longitude

    val latStep = max(1e-9, (latMax - latMin) / rows)
    val lonStep = max(1e-9, (lonMax - lonMin) / columns)

    val buckets = LinkedHashMap<String, MutableList<MarkerDescriptor>>()

    for (marker in markers) {
      val row = minOf(rows - 1, maxOf(0, ((marker.coordinate.latitude - latMin) / latStep).toInt()))
      val column = minOf(columns - 1, maxOf(0, ((marker.coordinate.longitude - lonMin) / lonStep).toInt()))
      val key = "$row-$column"
      buckets.getOrPut(key) { mutableListOf() }.add(marker)
    }

    return buckets.values.map { cell -> cell[cell.size / 2] }.toTypedArray()
  }

  /**
   * The markers on the map that [displaySubset] left out but that stay while the map has room for
   * them - see [MarkerDisplayBudget]. Only markers outside the area [displaySubset] covers are kept,
   * so the map shows the same markers in and around the view as without them. Live `MarkerView`s
   * are not kept: each one is a React view that follows the camera.
   *
   * [displayedKeys] are the diff keys of what the map shows now, [shown] what [displaySubset]
   * returned for [bounds]. [markersByKey] gives the current markers by diff key; it is called only
   * when there is something to keep, so a refresh that keeps nothing does not build it.
   */
  fun keptMarkers(
    displayedKeys: Collection<String>,
    shown: List<MarkerDescriptor>,
    bounds: LatLngBounds,
    latitudeSpan: Double,
    markersByKey: () -> Map<String, MarkerDescriptor>,
  ): List<MarkerDescriptor> {
    val room = MarkerDisplayBudget.maxMarkers(latitudeSpan) - shown.size
    if (room <= 0 || displayedKeys.isEmpty()) {
      return emptyList()
    }

    val center = bounds.center
    val paddedBounds = bounds.expandBy(PADDING)
    val shownKeys = shown.mapTo(HashSet(shown.size * 2)) { it.singleDiffKey }
    val lookup by lazy(LazyThreadSafetyMode.NONE, markersByKey)
    val keys =
      MarkerDisplayBudget.keptKeys(displayedKeys, shownKeys, room) { key ->
        val marker = lookup[key]
        if (marker == null ||
          marker.liveView == true ||
          paddedBounds.contains(LatLng(marker.coordinate.latitude, marker.coordinate.longitude))
        ) {
          null
        } else {
          MarkerDisplayBudget.squaredDistance(center.latitude, center.longitude, marker.coordinate.latitude, marker.coordinate.longitude)
        }
      }
    return if (keys.isEmpty()) emptyList() else keys.mapNotNull { lookup[it] }
  }

  /** How far past each edge of the view markers are shown, as a fraction of the span. */
  private const val PADDING = 0.2

  private fun LatLngBounds.expandBy(fraction: Double): LatLngBounds {
    val latSpan = northeast.latitude - southwest.latitude
    val lngSpan = northeast.longitude - southwest.longitude
    val latPad = latSpan * fraction
    val lngPad = lngSpan * fraction

    return LatLngBounds(
      LatLng(southwest.latitude - latPad, southwest.longitude - lngPad),
      LatLng(northeast.latitude + latPad, northeast.longitude + lngPad),
    )
  }
}
