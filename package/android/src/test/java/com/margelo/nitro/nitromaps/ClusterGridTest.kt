package com.margelo.nitro.nitromaps

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * `ClusterGridTests.swift` checks the same cases on iOS. The view is 1080 x 1920 px with 176-px
 * cells (64 dp at density 2.75), so a 2-degree region gets cells 0.25 degrees on a side.
 */
class ClusterGridTest {
  @Test
  fun `sizes cells to a power of two degrees`() {
    val grid = grid()

    assertEquals(0.25, grid.cellLatitude, 0.0)
    assertEquals(0.25, grid.cellLongitude, 0.0)
  }

  @Test
  fun `keeps the cells overlapping the region grown by a fifth of its span`() {
    val window = grid().window

    // ±1.4 degrees: cells -6 (from -1.5) through 5 (up to 1.5).
    assertEquals(-6..5, window?.rows)
    assertEquals(listOf(-6..5), window?.columns)
  }

  @Test
  fun `queries an area that holds every kept cell`() {
    val window = grid().window!!

    assertEquals(-1.65, window.south, 1e-12)
    assertEquals(1.65, window.north, 1e-12)
    assertEquals(-1.65, window.west, 1e-12)
    assertEquals(1.65, window.east, 1e-12)
  }

  @Test
  fun `drops a marker on another continent`() {
    assertTrue(keeps(grid(), latitude = 0.1, longitude = 0.1))
    assertFalse(keeps(grid(), latitude = 20.0, longitude = 20.0))
  }

  @Test
  fun `keeps a whole cell that straddles the padded edge`() {
    // Cell 5 runs from 1.25 to 1.5; the padded region ends at 1.4.
    assertTrue(keeps(grid(), latitude = 1.49, longitude = 0.0))
    assertTrue(keeps(grid(), latitude = 0.0, longitude = 1.49))
    assertFalse(keeps(grid(), latitude = 1.5, longitude = 0.0))
  }

  @Test
  fun `keeps both sides of the antimeridian`() {
    val grid = grid(centerLongitude = 179.0)

    // 177.6 to 180.4: cells 710 through 720 east of it, and -720 through -719 past it.
    assertEquals(listOf(-720..-719, 710..720), grid.window?.columns)
    assertTrue(keeps(grid, latitude = 0.0, longitude = -179.8))
    assertTrue(keeps(grid, latitude = 0.0, longitude = 178.0))
    assertFalse(keeps(grid, latitude = 0.0, longitude = 170.0))
  }

  @Test
  fun `follows a caller that buckets with longitudes shifted past the antimeridian`() {
    // MarkerClusterEngine buckets a view across the antimeridian with longitudes measured from its
    // west edge, 178 here, so -179.8 arrives as 180.2.
    val grid = grid(centerLongitude = 179.0, longitudeDomainStart = -2.0)

    assertEquals(listOf(710..721), grid.window?.columns)
    assertTrue(keeps(grid, latitude = 0.0, longitude = 180.2))
  }

  @Test
  fun `keeps everything in a view wider than half the globe`() {
    assertNull(grid(longitudeSpan = 200.0).window)
  }

  @Test
  fun `keeps everything when the kept area would wrap the globe`() {
    // A map narrower than one cell gets a single 128-degree column, and the kept area would then
    // be wider than the globe.
    assertNull(grid(span = 150.0, viewWidth = 100.0).window)
  }

  @Test
  fun `keeps everything for a region that is not finite`() {
    assertNull(grid(centerLatitude = Double.NaN).window)
  }

  private fun grid(
    centerLatitude: Double = 0.0,
    centerLongitude: Double = 0.0,
    span: Double = 2.0,
    longitudeSpan: Double = span,
    viewWidth: Double = 1080.0,
    longitudeDomainStart: Double = -180.0,
  ): ClusterGrid =
    ClusterGrid(
      centerLatitude = centerLatitude,
      centerLongitude = centerLongitude,
      latitudeDelta = span,
      longitudeDelta = longitudeSpan,
      viewWidth = viewWidth,
      viewHeight = 1920.0,
      cellSide = 176.0,
      longitudeDomainStart = longitudeDomainStart,
    )

  private fun keeps(
    grid: ClusterGrid,
    latitude: Double,
    longitude: Double,
  ): Boolean {
    val window = grid.window ?: return true
    return window.contains(
      ClusterGrid.cell(latitude, grid.cellLatitude),
      ClusterGrid.cell(longitude, grid.cellLongitude),
    )
  }
}
