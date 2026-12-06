import MapKit

/// Selects a zoom-appropriate marker subset for large datasets.
enum MarkerViewportFilter {
  /// How far past each edge of the view markers are shown, as a fraction of the span.
  private static let padding = 0.2

  /// Precise viewport filter + spatial subsample over pre-narrowed candidates.
  ///
  /// The caller (spatial index) has already restricted `candidates` to cells
  /// near the region, so this runs over a small set and is safe to call off the
  /// main thread.
  static func displaySubset(
    candidates: [MarkerDescriptor],
    region: MKCoordinateRegion
  ) -> [MarkerDescriptor] {
    let maxCount = MarkerDisplayBudget.maxMarkers(latitudeDelta: region.span.latitudeDelta)
    let visible = candidates.filter { region.contains($0.coordinate, padding: padding) }

    guard visible.count > maxCount else {
      return visible
    }

    return spatialSubsample(visible, maxCount: maxCount, region: region)
  }

  /// Picks at most one marker per geographic cell so subsampling stays visually even.
  private static func spatialSubsample(
    _ markers: [MarkerDescriptor],
    maxCount: Int,
    region: MKCoordinateRegion
  ) -> [MarkerDescriptor] {
    let columns = Int(ceil(sqrt(Double(maxCount))))
    let rows = Int(ceil(Double(maxCount) / Double(columns)))

    let latMin = region.center.latitude - region.span.latitudeDelta * 0.6
    let latMax = region.center.latitude + region.span.latitudeDelta * 0.6
    let lonMin = region.center.longitude - region.span.longitudeDelta * 0.6
    let lonMax = region.center.longitude + region.span.longitudeDelta * 0.6

    let latStep = max(1e-9, (latMax - latMin) / Double(rows))
    let lonStep = max(1e-9, (lonMax - lonMin) / Double(columns))

    var buckets: [String: [MarkerDescriptor]] = [:]
    buckets.reserveCapacity(maxCount)

    for marker in markers {
      let row = min(rows - 1, max(0, Int((marker.coordinate.latitude - latMin) / latStep)))
      let column = min(columns - 1, max(0, Int((marker.coordinate.longitude - lonMin) / lonStep)))
      buckets["\(row)-\(column)", default: []].append(marker)
    }

    return buckets.values.map { cell in
      cell[cell.count / 2]
    }
  }

  /// The markers on the map that `displaySubset` left out but that stay while the map has
  /// room for them - see `MarkerDisplayBudget`. Only markers outside the area
  /// `displaySubset` covers are kept, so the map shows the same markers in and around the
  /// view as without them. Live `MarkerView`s are not kept: each one is a React view that
  /// follows the camera.
  ///
  /// - Parameters:
  ///   - displayedKeys: Diff keys of what the map shows now.
  ///   - shown: What `displaySubset` returned for `region`.
  ///   - markersByKey: The current markers by diff key. Called only when there is something
  ///     to keep, so a refresh that keeps nothing does not build it.
  static func keptMarkers(
    displayedKeys: some Collection<String>,
    shown: [MarkerDescriptor],
    region: MKCoordinateRegion,
    markersByKey: () -> [String: MarkerDescriptor]
  ) -> [MarkerDescriptor] {
    let room = MarkerDisplayBudget.maxMarkers(latitudeDelta: region.span.latitudeDelta) - shown.count
    guard room > 0, !displayedKeys.isEmpty else {
      return []
    }

    let shownKeys = Set(shown.map { MarkerClusterEngine.Element.single($0).diffKey })
    var lookup: [String: MarkerDescriptor]?
    let keys = MarkerDisplayBudget.keptKeys(displayed: displayedKeys, shown: shownKeys, room: room) { key in
      if lookup == nil {
        lookup = markersByKey()
      }
      guard
        let marker = lookup?[key],
        marker.liveView != true,
        !region.contains(marker.coordinate, padding: padding)
      else {
        return nil
      }
      return MarkerDisplayBudget.squaredDistance(
        fromLatitude: region.center.latitude,
        longitude: region.center.longitude,
        toLatitude: marker.coordinate.latitude,
        longitude: marker.coordinate.longitude
      )
    }
    return keys.compactMap { lookup?[$0] }
  }
}

extension MKCoordinateRegion {
  fileprivate func contains(_ coordinate: Coordinate, padding: Double) -> Bool {
    let latPadding = span.latitudeDelta * padding
    let lonPadding = span.longitudeDelta * padding
    let minLat = center.latitude - span.latitudeDelta / 2 - latPadding
    let maxLat = center.latitude + span.latitudeDelta / 2 + latPadding
    let minLon = center.longitude - span.longitudeDelta / 2 - lonPadding
    let maxLon = center.longitude + span.longitudeDelta / 2 + lonPadding

    let lonInRegion: Bool
    if minLon <= maxLon {
      lonInRegion = coordinate.longitude >= minLon && coordinate.longitude <= maxLon
    } else {
      lonInRegion = coordinate.longitude >= minLon || coordinate.longitude <= maxLon
    }

    return coordinate.latitude >= minLat
      && coordinate.latitude <= maxLat
      && lonInRegion
  }
}
