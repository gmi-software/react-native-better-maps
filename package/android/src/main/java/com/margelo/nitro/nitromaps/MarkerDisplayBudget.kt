package com.margelo.nitro.nitromaps

import kotlin.math.PI
import kotlin.math.cos

/**
 * How many unclustered markers the map holds at once above the viewport pipeline's threshold,
 * and which markers already on the map it keeps when the camera moves.
 *
 * A refresh shows the markers in and around the view, one per grid cell when they are more than
 * [maxMarkers]. Markers that leave that area stay on the map while the map holds fewer than
 * [maxMarkers] markers in all: removing them and adding them back a moment later, when the camera
 * returns, is what costs the map's main thread during camera moves. Markers the view needs come
 * first; the kept ones only fill the room left, nearest to the view first.
 *
 * `MarkerDisplayBudget.swift` is the iOS counterpart; change the two together.
 */
internal object MarkerDisplayBudget {
  /** The most markers the map holds with [latitudeDelta] degrees of latitude in view. */
  fun maxMarkers(latitudeDelta: Double): Int =
    when {
      latitudeDelta < 0.08 -> 2_000
      latitudeDelta < 0.5 -> 800
      latitudeDelta < 2.0 -> 350
      else -> 200
    }

  /**
   * The markers on the map to keep although the refresh does not show them: the keys of
   * [displayed] that [shown] lacks and that can be kept, or the [room] nearest of them when they
   * are more. Equal distances are ordered by key, so a refresh keeps the same ones every time.
   *
   * [distance] says how far the marker behind a key is from the view, in any unit that orders, or
   * null for a key that cannot be kept: one that names no marker of the current markers, a cluster,
   * or a marker that must not stay off screen.
   */
  fun keptKeys(
    displayed: Iterable<String>,
    shown: Set<String>,
    room: Int,
    distance: (String) -> Double?,
  ): List<String> {
    if (room <= 0) {
      return emptyList()
    }

    val candidates = ArrayList<Pair<String, Double>>()
    for (key in displayed) {
      if (key in shown) {
        continue
      }
      val keyDistance = distance(key) ?: continue
      if (!keyDistance.isNaN()) {
        candidates.add(key to keyDistance)
      }
    }
    if (candidates.size <= room) {
      return candidates.map { it.first }
    }

    candidates.sortWith(compareBy<Pair<String, Double>> { it.second }.thenBy { it.first })
    return candidates.take(room).map { it.first }
  }

  /**
   * Squared distance from a view's center to a coordinate, in degrees of latitude: the longitude
   * difference is taken the short way round and shrunk by the cosine of the latitude, so the order
   * matches the order on the ground.
   */
  fun squaredDistance(
    centerLatitude: Double,
    centerLongitude: Double,
    latitude: Double,
    longitude: Double,
  ): Double {
    var deltaLongitude = (longitude - centerLongitude) % 360.0
    if (deltaLongitude > 180.0) {
      deltaLongitude -= 360.0
    } else if (deltaLongitude < -180.0) {
      deltaLongitude += 360.0
    }
    val deltaLatitude = latitude - centerLatitude
    val scaledLongitude = deltaLongitude * cos(centerLatitude * PI / 180.0)
    return deltaLatitude * deltaLatitude + scaledLongitude * scaledLongitude
  }
}
