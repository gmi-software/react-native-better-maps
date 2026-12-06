import Foundation

/// The markers of one dataset by diff key, for the refreshes that keep markers which left
/// the view (see `MarkerViewportFilter.keptMarkers`). Built the first time a refresh needs
/// it and rebuilt for each new dataset, never for a dataset it already holds.
///
/// Not thread-safe: `MarkerRenderPipeline` uses it from its serial compute queue only.
final class MarkerKeyLookup {
  private var datasetGeneration: Int?
  private var markersByKey: [String: MarkerDescriptor] = [:]

  /// `markers`, the dataset numbered `generation`, by diff key. A repeated id maps to its
  /// first marker, the one the diff shows.
  func markers(
    of generation: Int,
    from markers: [MarkerDescriptor]
  ) -> [String: MarkerDescriptor] {
    if generation != datasetGeneration {
      var byKey = [String: MarkerDescriptor](minimumCapacity: markers.count)
      for marker in markers {
        let key = MarkerClusterEngine.Element.single(marker).diffKey
        if byKey[key] == nil {
          byKey[key] = marker
        }
      }
      markersByKey = byKey
      datasetGeneration = generation
    }
    return markersByKey
  }

  /// Lets go of the markers, so a replaced dataset is not held until the next refresh that
  /// keeps one.
  func clear() {
    markersByKey = [:]
    datasetGeneration = nil
  }
}
