package com.margelo.nitro.nitromaps

import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds

/** A stretch of longitude, read eastward from [west] for [span] degrees. */
internal data class LongitudeArc(
  val west: Double,
  val span: Double,
)

/** The same meridian in [-180, 180). */
private fun wrapLongitude(longitude: Double): Double {
  if (longitude >= -180.0 && longitude < 180.0) {
    return longitude
  }
  val shifted = (longitude + 180.0) % 360.0
  return (if (shifted < 0.0) shifted + 360.0 else shifted) - 180.0
}

/**
 * The shortest stretch of longitude that holds all of [longitudes]: the whole circle less the
 * widest gap between neighbours. It crosses the antimeridian when that is the short way. When
 * the gap across the antimeridian ties for the widest, the plain bounds win. The JS cluster
 * press and iOS `fitToCoordinates` use the same rule (`LongitudeArc.swift`).
 */
internal fun smallestLongitudeArc(longitudes: List<Double>): LongitudeArc? {
  val sorted = longitudes.map(::wrapLongitude).sorted()
  val first = sorted.firstOrNull() ?: return null
  val last = sorted.last()
  var widestGap = first + 360.0 - last
  var arc = LongitudeArc(west = first, span = last - first)
  for (index in 1 until sorted.size) {
    val gap = sorted[index] - sorted[index - 1]
    if (gap > widestGap) {
      widestGap = gap
      arc = LongitudeArc(west = sorted[index], span = 360.0 - gap)
    }
  }
  return arc
}

/**
 * The smallest bounds that hold all of [points]. `LatLngBounds.Builder` picks a side per point
 * as they come, so its bounds depend on the order and can come out wider.
 */
internal fun smallestBounds(points: List<LatLng>): LatLngBounds? {
  val arc = smallestLongitudeArc(points.map { it.longitude }) ?: return null
  // `LatLng` wraps an east edge past 180 back into range.
  return LatLngBounds(
    LatLng(points.minOf { it.latitude }, arc.west),
    LatLng(points.maxOf { it.latitude }, arc.west + arc.span),
  )
}
