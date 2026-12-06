package com.margelo.nitro.nitromaps

import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.atomic.AtomicInteger

/**
 * [MarkerDisplayBudget] and the refresh it drives without clustering: [MarkerSpatialIndex],
 * [MarkerViewportFilter] and [computeMarkerRenderDiff] in the order [MapOverlayController] runs
 * them. `MarkerDisplayBudgetTests.swift` checks the budget's cases on iOS.
 */
class MarkerDisplayBudgetTest {
  private fun kept(
    displayed: List<String>,
    shown: Set<String> = emptySet(),
    room: Int,
    distances: Map<String, Double>,
  ): List<String> = MarkerDisplayBudget.keptKeys(displayed, shown, room) { distances[it] }

  @Test
  fun `holds fewer markers the more latitude is in view`() {
    assertEquals(2_000, MarkerDisplayBudget.maxMarkers(0.05))
    assertEquals(800, MarkerDisplayBudget.maxMarkers(0.08))
    assertEquals(350, MarkerDisplayBudget.maxMarkers(0.5))
    assertEquals(200, MarkerDisplayBudget.maxMarkers(2.0))
    assertEquals(200, MarkerDisplayBudget.maxMarkers(120.0))
  }

  @Test
  fun `keeps every marker that left the view while there is room`() {
    val keys = kept(listOf("s:a", "s:b", "s:c"), shown = setOf("s:a"), room = 10, distances = mapOf("s:b" to 4.0, "s:c" to 1.0))

    assertEquals(setOf("s:b", "s:c"), keys.toSet())
  }

  @Test
  fun `keeps the nearest when the room runs out`() {
    val keys = kept(listOf("s:far", "s:near", "s:middle"), room = 2, distances = mapOf("s:far" to 9.0, "s:near" to 1.0, "s:middle" to 4.0))

    assertEquals(listOf("s:near", "s:middle"), keys)
  }

  @Test
  fun `keeps nothing without room`() {
    assertTrue(kept(listOf("s:a"), room = 0, distances = mapOf("s:a" to 1.0)).isEmpty())
    assertTrue(kept(listOf("s:a"), room = -3, distances = mapOf("s:a" to 1.0)).isEmpty())
  }

  @Test
  fun `drops keys with no marker behind them`() {
    // A marker the new markers no longer have, or a cluster badge left from clustering.
    val keys = kept(listOf("s:deleted", "c:12:7", "s:kept"), room = 10, distances = mapOf("s:kept" to 1.0))

    assertEquals(listOf("s:kept"), keys)
  }

  @Test
  fun `drops markers whose distance is not a number`() {
    assertTrue(kept(listOf("s:a"), room = 10, distances = mapOf("s:a" to Double.NaN)).isEmpty())
  }

  @Test
  fun `breaks distance ties by key`() {
    val keys = kept(listOf("s:d", "s:b", "s:c", "s:a"), room = 2, distances = mapOf("s:a" to 1.0, "s:b" to 1.0, "s:c" to 1.0, "s:d" to 1.0))

    assertEquals(listOf("s:a", "s:b"), keys)
  }

  @Test
  fun `measures longitude the short way round the antimeridian`() {
    assertEquals(1.0, MarkerDisplayBudget.squaredDistance(0.0, 179.5, 0.0, -179.5), 1e-9)
  }

  @Test
  fun `shrinks longitude towards the poles`() {
    // At 60 degrees a degree of longitude is half a degree of latitude long.
    assertEquals(0.25, MarkerDisplayBudget.squaredDistance(60.0, 0.0, 60.0, 1.0), 1e-9)
    assertEquals(1.0, MarkerDisplayBudget.squaredDistance(60.0, 0.0, 61.0, 0.0), 1e-9)
  }

  @Test
  fun `a marker's single diff key is the one its cluster element diffs by`() {
    val descriptor = marker(id = "abc")

    assertEquals(ClusterElement.Single(descriptor).diffKey, descriptor.singleDiffKey)
  }

  @Test
  fun `an empty diff is empty`() {
    assertTrue(computeMarkerRenderDiff(emptyList(), emptyMap()).isEmpty)
    assertTrue(!computeMarkerRenderDiff(emptyList(), mapOf("s:a" to 1L)).isEmpty)
  }

  // The refresh itself, over a city of 1,000 markers 0.06 degrees across.

  /** 1,000 markers on a 40 x 25 grid, 0.0015 degrees apart, south-west corner at (52.2, 21.0). */
  private val city =
    Array(1_000) { index ->
      marker(id = "m$index", coordinate = Coordinate(latitude = 52.2 + (index / 40) * 0.0015, longitude = 21.0 + (index % 40) * 0.0015))
    }

  /** The whole city in view: under 0.08 degrees of latitude, so up to 2,000 markers. */
  private val wholeCity = LatLngBounds(LatLng(52.195, 20.995), LatLng(52.245, 21.065))

  /** Zoomed in on the north-east corner, where a few dozen markers are in view. */
  private val northEastCorner = LatLngBounds(LatLng(52.23, 21.05), LatLng(52.236, 21.058))

  /** The diff keys and versions on the map after applying a refresh's diff to [displayed]. */
  private fun applied(
    displayed: Map<String, Long>,
    diff: MarkerRenderDiff,
  ): Map<String, Long> {
    val next = HashMap(displayed)
    diff.removedKeys.forEach { next.remove(it) }
    (diff.added + diff.retained).forEach { next[it.diffKey] = it.renderVersion }
    return next
  }

  private fun refresh(
    markers: Array<MarkerDescriptor>,
    bounds: LatLngBounds,
    displayed: Map<String, Long>,
    lookup: MarkerKeyLookup = MarkerKeyLookup(),
    generation: Int = 1,
  ): MarkerRenderDiff {
    val latitudeSpan = bounds.northeast.latitude - bounds.southwest.latitude
    val shown = MarkerViewportFilter.displaySubset(MarkerSpatialIndex(markers).candidates(bounds), bounds, latitudeSpan)
    val kept =
      MarkerViewportFilter.keptMarkers(
        displayed.keys,
        shown,
        bounds,
        latitudeSpan,
      ) { lookup.markers(generation, markers.asList()) }
    return computeMarkerRenderDiff((shown + kept).map { ClusterElement.Single(it) }, displayed)
  }

  @Test
  fun `zooming in and back out removes and adds nothing while the markers fit`() {
    val mounted = applied(emptyMap(), refresh(city, wholeCity, emptyMap()))
    assertEquals(city.size, mounted.size)

    val zoomedIn = refresh(city, northEastCorner, mounted)
    assertTrue("$zoomedIn", zoomedIn.isEmpty)

    val zoomedOut = refresh(city, wholeCity, applied(mounted, zoomedIn))
    assertTrue("$zoomedOut", zoomedOut.isEmpty)
  }

  @Test
  fun `a marker moved while off screen moves on the map`() {
    val mounted = applied(emptyMap(), refresh(city, wholeCity, emptyMap()))
    // m0 is in the south-west corner, far from the view.
    val moved = city.copyOf().also { it[0] = marker(id = "m0", coordinate = Coordinate(latitude = 52.201, longitude = 21.001)) }

    val diff = refresh(moved, northEastCorner, mounted, generation = 2)

    assertTrue(diff.removedKeys.isEmpty())
    assertTrue(diff.added.isEmpty())
    val retained = diff.retained.single() as ClusterElement.Single
    assertEquals("m0", retained.descriptor.id)
    assertEquals(52.201, retained.descriptor.coordinate.latitude, 0.0)
  }

  @Test
  fun `a marker deleted while off screen leaves the map`() {
    val mounted = applied(emptyMap(), refresh(city, wholeCity, emptyMap()))
    val withoutFirst = city.copyOfRange(1, city.size)

    val diff = refresh(withoutFirst, northEastCorner, mounted, generation = 2)

    assertEquals(setOf("s:m0"), diff.removedKeys)
    assertTrue(diff.added.isEmpty())
    assertTrue(diff.retained.isEmpty())
  }

  @Test
  fun `a live marker view does not stay off screen`() {
    val withLive = city.copyOf().also { it[0] = marker(id = "m0", coordinate = it[0].coordinate, liveView = true) }
    val mounted = applied(emptyMap(), refresh(withLive, wholeCity, emptyMap()))

    val diff = refresh(withLive, northEastCorner, mounted)

    assertEquals(setOf("s:m0"), diff.removedKeys)
  }

  @Test
  fun `a refresh with nothing to keep does not look markers up`() {
    var lookups = 0
    val bounds = wholeCity
    val latitudeSpan = bounds.northeast.latitude - bounds.southwest.latitude
    val shown = MarkerViewportFilter.displaySubset(MarkerSpatialIndex(city).candidates(bounds), bounds, latitudeSpan)
    val displayed = shown.map { it.singleDiffKey }

    val kept =
      MarkerViewportFilter.keptMarkers(displayed, shown, bounds, latitudeSpan) {
        lookups += 1
        emptyMap()
      }

    assertTrue(kept.isEmpty())
    assertEquals(0, lookups)
  }

  @Test
  fun `the view shows what it would show without markers kept from before`() {
    // 0.3 degrees of latitude allows 800 markers: the 1,000 in view are thinned to one per cell,
    // and the markers the thinning drops must not stay just because they were on the map.
    val wide = LatLngBounds(LatLng(52.05, 20.85), LatLng(52.35, 21.2))
    val mounted = applied(emptyMap(), refresh(city, wholeCity, emptyMap()))

    val zoomedOut = applied(mounted, refresh(city, wide, mounted))
    val fresh = applied(emptyMap(), refresh(city, wide, emptyMap()))

    assertTrue("${fresh.size} markers", fresh.size < city.size)
    assertEquals(fresh.keys, zoomedOut.keys)
  }

  @Test
  fun `the lookup is built once per dataset`() {
    val lookup = MarkerKeyLookup()
    val first = lookup.markers(1, city.asList())

    assertTrue(first === lookup.markers(1, city.asList()))
    val second = lookup.markers(2, city.copyOfRange(0, 10).asList())
    assertEquals(10, second.size)
  }

  @Test
  fun `a cleared lookup lets go of its markers`() {
    val lookup = MarkerKeyLookup()
    val first = lookup.markers(1, city.asList())

    lookup.clear()

    // Rebuilt rather than served from the cache, even for the same dataset.
    assertTrue(first !== lookup.markers(1, city.asList()))
  }

  @Test
  fun `two threads using one lookup each get their own dataset`() {
    // A compute task from before MapOverlayController.clear can run next to the new thread's.
    val lookup = MarkerKeyLookup()
    val start = CyclicBarrier(2)
    val failures = AtomicInteger()
    // Small datasets, so the two threads keep rebuilding the lookup over each other.
    val threads =
      listOf(1 to city.copyOfRange(0, 10).asList(), 2 to city.copyOfRange(10, 30).asList()).map { (generation, markers) ->
        Thread {
          start.await()
          repeat(20_000) {
            if (lookup.markers(generation, markers).size != markers.size) {
              failures.incrementAndGet()
            }
          }
        }
      }

    threads.forEach(Thread::start)
    threads.forEach(Thread::join)

    assertEquals(0, failures.get())
  }

  @Test
  fun `a repeated id looks up its first marker`() {
    val first = marker(id = "dup", coordinate = Coordinate(latitude = 1.0, longitude = 1.0))
    val second = marker(id = "dup", coordinate = Coordinate(latitude = 2.0, longitude = 2.0))

    val byKey = MarkerKeyLookup().markers(1, listOf(first, second))

    assertEquals(1.0, byKey.getValue("s:dup").coordinate.latitude, 0.0)
  }
}
