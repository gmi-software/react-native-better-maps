package com.margelo.nitro.nitromaps

import com.google.android.gms.maps.model.LatLng
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private const val TOLERANCE = 1e-9

class LongitudeArcTest {
  @Test
  fun crossesTheAntimeridianWhenThatIsTheShortWay() {
    val arc = smallestLongitudeArc(listOf(179.9, -179.9))!!

    assertEquals(179.9, arc.west, TOLERANCE)
    assertEquals(0.2, arc.span, TOLERANCE)
  }

  @Test
  fun keepsPlainBoundsWhenTheyAreTheShortWay() {
    val arc = smallestLongitudeArc(listOf(21.2, 21.0, 20.9))!!

    assertEquals(20.9, arc.west, 0.0)
    assertEquals(0.3, arc.span, TOLERANCE)
  }

  @Test
  fun leavesOutTheWidestGapWhateverTheOrder() {
    // `LatLngBounds.Builder` takes these in order and spans 260 degrees from 0 eastward.
    assertEquals(LongitudeArc(west = 170.0, span = 190.0), smallestLongitudeArc(listOf(0.0, 170.0, -100.0)))
  }

  @Test
  fun keepsPlainBoundsWhenTheGapAcrossTheAntimeridianTies() {
    assertEquals(LongitudeArc(west = -90.0, span = 180.0), smallestLongitudeArc(listOf(-90.0, 90.0)))
  }

  @Test
  fun reads180AndMinus180AsOneMeridian() {
    assertEquals(LongitudeArc(west = -180.0, span = 0.0), smallestLongitudeArc(listOf(180.0, -180.0)))
  }

  @Test
  fun noPointsGiveNoArc() {
    assertNull(smallestLongitudeArc(emptyList()))
  }

  @Test
  fun boundsAcrossTheAntimeridianKeepTheirWestEdgeEastOfTheirEastEdge() {
    val bounds = smallestBounds(listOf(LatLng(-17.0, 179.9), LatLng(-17.1, -179.9)))!!

    assertEquals(-17.1, bounds.southwest.latitude, TOLERANCE)
    assertEquals(-17.0, bounds.northeast.latitude, TOLERANCE)
    assertEquals(179.9, bounds.southwest.longitude, TOLERANCE)
    assertEquals(-179.9, bounds.northeast.longitude, TOLERANCE)
  }

  @Test
  fun boundsOfOnePointAreThatPoint() {
    val bounds = smallestBounds(listOf(LatLng(52.0, 21.0)))!!

    assertEquals(LatLng(52.0, 21.0), bounds.southwest)
    assertEquals(LatLng(52.0, 21.0), bounds.northeast)
  }
}
