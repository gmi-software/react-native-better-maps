package com.margelo.nitro.nitromaps

import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * [MarkerRenderState], [MarkerSpatialIndex] and [MarkerClusterEngine] in the order
 * [MapOverlayController] runs them with clustering on; `LatLngBounds` is plain Java, so no map
 * is needed.
 *
 * The viewport is 2 degrees square at 1080 x 1920 px and density 2.75, which makes the grid cells
 * 0.25 degrees on a side: everything up to 0.25 degrees north-east of (0, 0) shares one.
 */
class MarkerViewportPipelineTest {
  private val viewport = LatLngBounds(LatLng(-1.0, -1.0), LatLng(1.0, 1.0))
  private val unplaceable = Coordinate(latitude = Double.NaN, longitude = Double.NaN)

  /** 10,000 markers 0.002 degrees apart, filling 0.2 degrees north-east of (0, 0). */
  private val city =
    Array(100 * 100) { index ->
      marker(id = "city-$index", coordinate = Coordinate(latitude = (index / 100) * 0.002, longitude = (index % 100) * 0.002))
    }

  /** A street in the middle of [city], 0.02 degrees across. */
  private val street = LatLngBounds(LatLng(0.09, 0.09), LatLng(0.11, 0.11))

  /** One marker on another continent, which stretches the spatial index's cells to 0.2 degrees. */
  private val outlier = marker(id = "outlier", coordinate = Coordinate(latitude = 20.0, longitude = 20.0))

  @Test
  fun `markers that share a grid cell form one cluster`() {
    val cluster = clusters(marker(id = "a", coordinate = point(0.01)), marker(id = "b", coordinate = point(0.02)))

    assertEquals(listOf("a", "b"), (cluster.single() as ClusterElement.Cluster).memberIds)
  }

  @Test
  fun `markers that cannot be placed never reach a cluster`() {
    // `floor(NaN).toInt()` is 0, so unfiltered they share the (0, 0) cell with the real markers
    // and turn the cluster's bounds into NaN, which `LatLngBounds` throws on.
    val cluster =
      clusters(
        marker(id = "a", coordinate = point(0.01)),
        marker(id = "bad-1", coordinate = unplaceable),
        marker(id = "b", coordinate = point(0.02)),
        marker(id = "bad-2", coordinate = unplaceable),
      )

    assertEquals(listOf("a", "b"), (cluster.single() as ClusterElement.Cluster).memberIds)
  }

  @Test
  fun `a dataset with nothing that can be placed clusters to nothing`() {
    val elements = clusters(marker(id = "bad-1", coordinate = unplaceable), marker(id = "bad-2", coordinate = unplaceable))

    assertTrue(elements.isEmpty())
  }

  @Test
  fun `a marker on another continent adds no off-screen clusters`() {
    // With the outlier, every spatial-index cell around the street holds the whole city.
    assertEquals(city.size, MarkerSpatialIndex(city + outlier).candidates(street).size)

    val withoutOutlier = clustersIn(street, *city)
    val withOutlier = clustersIn(street, *city, outlier)

    assertEquals(counts(withoutOutlier), counts(withOutlier))
    // At most one element per kept cell, against 10,000 candidates.
    val window = MarkerClusterEngine.grid(street, VIEW_WIDTH_PX, VIEW_HEIGHT_PX, DENSITY).window!!
    val keptCells = window.rows.count() * window.columns.sumOf { it.count() }
    assertTrue("${withOutlier.size} elements for $keptCells kept cells", withOutlier.size <= keptCells)
  }

  @Test
  fun `a cell that straddles the edge of the kept area keeps every marker`() {
    // Grid row 5 runs from 1.25 to 1.5 degrees; the kept area ends 0.4 past the 1-degree edge.
    val cluster =
      clusters(
        marker(id = "inside", coordinate = Coordinate(latitude = 1.3, longitude = 0.1)),
        marker(id = "past", coordinate = Coordinate(latitude = 1.45, longitude = 0.1)),
      )

    assertEquals(listOf("inside", "past"), (cluster.single() as ClusterElement.Cluster).memberIds)
  }

  @Test
  fun `a view across the antimeridian keeps the markers on both sides`() {
    val acrossTheAntimeridian = LatLngBounds(LatLng(-1.0, 178.0), LatLng(1.0, -180.0))

    val elements =
      clustersIn(
        acrossTheAntimeridian,
        marker(id = "west", coordinate = Coordinate(latitude = 0.0, longitude = 179.0)),
        marker(id = "east", coordinate = Coordinate(latitude = 0.0, longitude = -179.8)),
        marker(id = "far", coordinate = Coordinate(latitude = 0.0, longitude = 170.0)),
      )

    assertEquals(setOf("s:west", "s:east"), elements.map { it.diffKey }.toSet())
  }

  @Test
  fun `a query past the antimeridian counts each marker once`() {
    // The query runs to 180.15 degrees. Both halves of the index's wrapped column range clamp to
    // the dataset's single column, so it used to be read twice.
    val nearTheAntimeridian = LatLngBounds(LatLng(-1.0, 177.5), LatLng(1.0, 179.5))

    val cluster =
      clustersIn(
        nearTheAntimeridian,
        marker(id = "a", coordinate = Coordinate(latitude = 0.0, longitude = 179.4)),
        marker(id = "b", coordinate = Coordinate(latitude = 0.0, longitude = 179.4)),
      )

    assertEquals(listOf("a", "b"), (cluster.single() as ClusterElement.Cluster).memberIds)
  }

  @Test
  fun `a marker that opts out of clustering is dropped off screen too`() {
    val elements =
      clustersIn(
        street,
        marker(id = "on-street", coordinate = point(0.1)),
        marker(id = "opted-out", coordinate = point(0.18)).copy(clusterable = false),
        outlier,
      )

    assertEquals(listOf("s:on-street"), elements.map { it.diffKey })
  }

  @Test
  fun `panning shows the same clusters on screen with and without the trim`() {
    val markers = placed(*city)
    val index = MarkerSpatialIndex(markers)

    // 1% of the street per step.
    for (step in 0 until 20) {
      val offset = step * 0.0002
      val view = LatLngBounds(LatLng(0.09 + offset, 0.09 + offset), LatLng(0.11 + offset, 0.11 + offset))

      val trimmed = MarkerClusterEngine.viewportClusters(index, view, VIEW_WIDTH_PX, VIEW_HEIGHT_PX, DENSITY)
      // Two spans past every edge stands in for no trim: far beyond where any merge reaches.
      val everything = MarkerClusterEngine.grid(view, VIEW_WIDTH_PX, VIEW_HEIGHT_PX, DENSITY, padding = 2.0)
      val untrimmed =
        MarkerClusterEngine.clusters(markers.toList(), view, VIEW_WIDTH_PX, VIEW_HEIGHT_PX, DENSITY, everything)

      assertEquals("step $step", counts(untrimmed.onScreen(view)), counts(trimmed.onScreen(view)))
    }
  }

  private fun clusters(vararg markers: MarkerDescriptor): List<ClusterElement> = clustersIn(viewport, *markers)

  /** The path [MapOverlayController] takes for one refresh. */
  private fun clustersIn(
    bounds: LatLngBounds,
    vararg markers: MarkerDescriptor,
  ): List<ClusterElement> =
    MarkerClusterEngine.viewportClusters(MarkerSpatialIndex(placed(*markers)), bounds, VIEW_WIDTH_PX, VIEW_HEIGHT_PX, DENSITY)

  private fun placed(vararg markers: MarkerDescriptor): Array<MarkerDescriptor> {
    val state = MarkerRenderState()
    state.attachMap()
    state.setClusteringEnabled(true)
    state.setMarkers(arrayOf(*markers))
    return state.descriptors
  }

  private fun counts(elements: List<ClusterElement>): Map<String, Int> =
    elements.associate { element ->
      element.diffKey to
        when (element) {
          is ClusterElement.Single -> 1
          is ClusterElement.Cluster -> element.count
        }
    }

  private fun List<ClusterElement>.onScreen(view: LatLngBounds): List<ClusterElement> =
    filter { element ->
      val position =
        when (element) {
          is ClusterElement.Single -> LatLng(element.descriptor.coordinate.latitude, element.descriptor.coordinate.longitude)
          is ClusterElement.Cluster -> element.position
        }
      view.contains(position)
    }

  private fun point(degrees: Double): Coordinate = Coordinate(latitude = degrees, longitude = degrees)

  private companion object {
    const val VIEW_WIDTH_PX = 1080
    const val VIEW_HEIGHT_PX = 1920
    const val DENSITY = 2.75f
  }
}
