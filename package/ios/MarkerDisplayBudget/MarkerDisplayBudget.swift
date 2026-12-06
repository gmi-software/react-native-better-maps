import Foundation

/// How many unclustered markers the map holds at once above the viewport pipeline's
/// threshold, and which markers already on the map it keeps when the camera moves.
///
/// A refresh shows the markers in and around the view, one per grid cell when they are
/// more than `maxMarkers(latitudeDelta:)`. Markers that leave that area stay on the map
/// while the map holds fewer than `maxMarkers` markers in all: removing them and adding
/// them back a moment later, when the camera returns, is what costs the map's main thread
/// during camera moves. Markers the view needs come first; the kept ones only fill the
/// room left, nearest to the view first.
///
/// `MarkerDisplayBudget.kt` is the Android counterpart; change the two together.
enum MarkerDisplayBudget {
  /// The most markers the map holds with `latitudeDelta` degrees of latitude in view.
  static func maxMarkers(latitudeDelta: Double) -> Int {
    if latitudeDelta < 0.08 {
      return 2_000
    }
    if latitudeDelta < 0.5 {
      return 800
    }
    if latitudeDelta < 2.0 {
      return 350
    }
    return 200
  }

  /// The markers on the map to keep although the refresh does not show them.
  ///
  /// - Parameters:
  ///   - displayed: Keys of what the map shows now.
  ///   - shown: Keys of what the refresh shows anyway.
  ///   - room: How many more markers the map may hold.
  ///   - distance: How far the marker behind a key is from the view, in any unit that
  ///     orders, or nil for a key that cannot be kept: one that names no marker of the
  ///     current markers, a cluster, or a marker that must not stay off screen.
  /// - Returns: The keys of `displayed` that `shown` lacks and that can be kept, or the
  ///   `room` nearest of them when they are more. Equal distances are ordered by key, so
  ///   a refresh keeps the same ones every time.
  static func keptKeys(
    displayed: some Sequence<String>,
    shown: Set<String>,
    room: Int,
    distance: (String) -> Double?
  ) -> [String] {
    guard room > 0 else {
      return []
    }

    var candidates: [(key: String, distance: Double)] = []
    for key in displayed where !shown.contains(key) {
      if let distance = distance(key), !distance.isNaN {
        candidates.append((key, distance))
      }
    }
    guard candidates.count > room else {
      return candidates.map(\.key)
    }

    candidates.sort { lhs, rhs in
      lhs.distance != rhs.distance ? lhs.distance < rhs.distance : lhs.key < rhs.key
    }
    return candidates.prefix(room).map(\.key)
  }

  /// Squared distance from a view's center to a coordinate, in degrees of latitude: the
  /// longitude difference is taken the short way round and shrunk by the cosine of the
  /// latitude, so the order matches the order on the ground.
  static func squaredDistance(
    fromLatitude centerLatitude: Double,
    longitude centerLongitude: Double,
    toLatitude latitude: Double,
    longitude: Double
  ) -> Double {
    var deltaLongitude = (longitude - centerLongitude).truncatingRemainder(dividingBy: 360)
    if deltaLongitude > 180 {
      deltaLongitude -= 360
    } else if deltaLongitude < -180 {
      deltaLongitude += 360
    }
    let deltaLatitude = latitude - centerLatitude
    let scaledLongitude = deltaLongitude * cos(centerLatitude * .pi / 180)
    return deltaLatitude * deltaLatitude + scaledLongitude * scaledLongitude
  }
}
