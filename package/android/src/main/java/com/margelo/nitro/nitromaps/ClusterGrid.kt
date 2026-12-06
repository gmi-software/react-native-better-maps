package com.margelo.nitro.nitromaps

import kotlin.math.floor
import kotlin.math.log2
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * The geographic grid marker clustering buckets into for one camera, and the cells a refresh
 * keeps.
 *
 * Cells are anchored to (0, 0) and their sides snapped to a power of two degrees, so they stay
 * fixed to the ground while the map pans and only re-form when the zoom crosses an octave.
 *
 * A refresh keeps the cells that overlap the visible region grown by `padding` of its span on each
 * side. Without that, a dataset that reaches far beyond the view - one marker on another continent
 * is enough - hands the clustering every marker of the spatial-index cells around the view, and
 * the map thousands of off-screen clusters. Cells are kept whole, so a cluster on screen still
 * counts every one of its markers.
 *
 * `ClusterGridTests.swift` checks the same cases on iOS.
 *
 * @param viewWidth Map view width, in the unit of [cellSide].
 * @param viewHeight Map view height, in the unit of [cellSide].
 * @param cellSide Target cell side on screen.
 * @param padding How far past each visible edge cells are kept, as a fraction of the span; the
 *   same margin the spatial-index query and the unclustered viewport filter use.
 * @param longitudeDomainStart Where the longitudes the caller buckets with start; they run over
 *   360 degrees from here. -180 for raw longitudes.
 */
internal class ClusterGrid(
  centerLatitude: Double,
  centerLongitude: Double,
  latitudeDelta: Double,
  longitudeDelta: Double,
  viewWidth: Double,
  viewHeight: Double,
  cellSide: Double,
  padding: Double = DEFAULT_PADDING,
  longitudeDomainStart: Double = -180.0,
) {
  /** Cell height in degrees. */
  val cellLatitude: Double

  /** Cell width in degrees. */
  val cellLongitude: Double

  /**
   * The cells a refresh keeps, or null to keep every cell: for a view more than 180 degrees wide,
   * or one whose kept area would wrap the globe.
   */
  val window: Window?

  init {
    val side = maxOf(1.0, cellSide)
    val columnCount = maxOf(1, (viewWidth / side).toInt())
    val rowCount = maxOf(1, (viewHeight / side).toInt())
    cellLatitude = quantize(latitudeDelta / rowCount)
    cellLongitude = quantize(longitudeDelta / columnCount)
    window =
      window(
        centerLatitude,
        centerLongitude,
        latitudeDelta,
        longitudeDelta,
        padding,
        longitudeDomainStart,
      )
  }

  /**
   * @property columns One range, or two when the kept area crosses the antimeridian.
   * @property south The area that holds every kept cell, for the spatial-index query. Longitudes
   *   may run past ±180; the index wraps them.
   */
  data class Window(
    val rows: IntRange,
    val columns: List<IntRange>,
    val south: Double,
    val north: Double,
    val west: Double,
    val east: Double,
  ) {
    fun contains(
      row: Int,
      column: Int,
    ): Boolean = row in rows && columns.any { column in it }
  }

  private fun window(
    centerLatitude: Double,
    centerLongitude: Double,
    latitudeDelta: Double,
    longitudeDelta: Double,
    padding: Double,
    longitudeDomainStart: Double,
  ): Window? {
    val inputs = doubleArrayOf(centerLatitude, centerLongitude, latitudeDelta, longitudeDelta, padding)
    if (!inputs.all { it.isFinite() } || longitudeDelta > 180.0) {
      return null
    }

    val south = centerLatitude - latitudeDelta * (0.5 + padding)
    val north = centerLatitude + latitudeDelta * (0.5 + padding)
    val west = centerLongitude - longitudeDelta * (0.5 + padding)
    val east = centerLongitude + longitudeDelta * (0.5 + padding)
    // Every kept cell lies within one cell of the padded region.
    val queryWest = west - cellLongitude
    val queryEast = east + cellLongitude
    if (queryEast - queryWest >= 360.0) {
      return null
    }

    // The padded region, shifted by a whole turn either way, clipped to the longitudes the caller
    // buckets with: the parts that cross the antimeridian land at the other end of that range.
    val domainEnd = longitudeDomainStart + 360.0
    val columns =
      listOf(-360.0, 0.0, 360.0).mapNotNull { turn ->
        val low = maxOf(west + turn, longitudeDomainStart)
        val high = minOf(east + turn, domainEnd)
        if (low <= high) cell(low, cellLongitude)..cell(high, cellLongitude) else null
      }

    return Window(
      rows = cell(south, cellLatitude)..cell(north, cellLatitude),
      columns = columns,
      south = south - cellLatitude,
      north = north + cellLatitude,
      west = queryWest,
      east = queryEast,
    )
  }

  companion object {
    const val DEFAULT_PADDING = 0.2

    /** The grid cell [value] falls in, along one axis. */
    fun cell(
      value: Double,
      side: Double,
    ): Int = floor(value / side).toInt()

    /** Snaps a cell size (degrees) to the nearest power of two so small zoom changes keep the same absolute grid. */
    private fun quantize(value: Double): Double {
      if (value <= 0 || !value.isFinite()) {
        return 1.0
      }
      return 2.0.pow(log2(value).roundToInt())
    }
  }
}
