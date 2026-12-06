import Foundation

/// The geographic grid marker clustering buckets into for one camera, and the
/// cells a refresh keeps.
///
/// Cells are anchored to (0, 0) and their sides snapped to a power of two
/// degrees, so they stay fixed to the ground while the map pans and only
/// re-form when the zoom crosses an octave.
///
/// A refresh keeps the cells that overlap the visible region grown by
/// `padding` of its span on each side. Without that, a dataset that reaches far
/// beyond the view - one marker on another continent is enough - hands the
/// clustering every marker of the spatial-index cells around the view, and the
/// map thousands of off-screen clusters. Cells are kept whole, so a cluster on
/// screen still counts every one of its markers.
///
/// `ClusterGridTest.kt` checks the same cases on Android.
struct ClusterGrid: Equatable {
  /// Cell height in degrees.
  let cellLatitude: Double
  /// Cell width in degrees.
  let cellLongitude: Double
  /// The cells a refresh keeps, or nil to keep every cell: for a view more
  /// than 180 degrees wide, or one whose kept area would wrap the globe.
  let window: Window?

  struct Window: Equatable {
    let rows: ClosedRange<Int>
    /// One range, or two when the kept area crosses the antimeridian.
    let columns: [ClosedRange<Int>]
    /// The area that holds every kept cell, for the spatial-index query.
    /// Longitudes may run past ±180; the index wraps them.
    let south: Double
    let north: Double
    let west: Double
    let east: Double

    func contains(row: Int, column: Int) -> Bool {
      rows.contains(row) && columns.contains { $0.contains(column) }
    }
  }

  /// - Parameters:
  ///   - viewWidth: Map view width, in the unit of `cellPoints`.
  ///   - viewHeight: Map view height, in the unit of `cellPoints`.
  ///   - cellPoints: Target cell side on screen.
  ///   - padding: How far past each visible edge cells are kept, as a fraction
  ///     of the span; the same margin the spatial-index query and the
  ///     unclustered viewport filter use.
  ///   - longitudeDomainStart: Where the longitudes the caller buckets with
  ///     start; they run over 360 degrees from here. -180 for raw longitudes.
  init(
    centerLatitude: Double,
    centerLongitude: Double,
    latitudeDelta: Double,
    longitudeDelta: Double,
    viewWidth: Double,
    viewHeight: Double,
    cellPoints: Double,
    padding: Double = 0.2,
    longitudeDomainStart: Double = -180
  ) {
    let cellSide = max(1, cellPoints)
    let columnCount = max(1, Int(viewWidth / cellSide))
    let rowCount = max(1, Int(viewHeight / cellSide))
    cellLatitude = Self.quantize(latitudeDelta / Double(rowCount))
    cellLongitude = Self.quantize(longitudeDelta / Double(columnCount))
    window = Self.window(
      centerLatitude: centerLatitude,
      centerLongitude: centerLongitude,
      latitudeDelta: latitudeDelta,
      longitudeDelta: longitudeDelta,
      cellLatitude: cellLatitude,
      cellLongitude: cellLongitude,
      padding: padding,
      longitudeDomainStart: longitudeDomainStart
    )
  }

  /// The grid cell `value` falls in, along one axis.
  static func cell(_ value: Double, side: Double) -> Int {
    Int((value / side).rounded(.down))
  }

  /// Snaps a cell size (degrees) to the nearest power of two so small zoom
  /// changes keep the same absolute grid.
  private static func quantize(_ value: Double) -> Double {
    guard value > 0, value.isFinite else {
      return 1
    }
    return pow(2, log2(value).rounded())
  }

  private static func window(
    centerLatitude: Double,
    centerLongitude: Double,
    latitudeDelta: Double,
    longitudeDelta: Double,
    cellLatitude: Double,
    cellLongitude: Double,
    padding: Double,
    longitudeDomainStart: Double
  ) -> Window? {
    let inputs = [centerLatitude, centerLongitude, latitudeDelta, longitudeDelta, padding]
    guard inputs.allSatisfy(\.isFinite), longitudeDelta <= 180 else {
      return nil
    }

    let south = centerLatitude - latitudeDelta * (0.5 + padding)
    let north = centerLatitude + latitudeDelta * (0.5 + padding)
    let west = centerLongitude - longitudeDelta * (0.5 + padding)
    let east = centerLongitude + longitudeDelta * (0.5 + padding)
    // Every kept cell lies within one cell of the padded region.
    let queryWest = west - cellLongitude
    let queryEast = east + cellLongitude
    guard queryEast - queryWest < 360 else {
      return nil
    }

    // The padded region, shifted by a whole turn either way, clipped to the
    // longitudes the caller buckets with: the parts that cross the
    // antimeridian land at the other end of that range.
    let domainEnd = longitudeDomainStart + 360
    var columns: [ClosedRange<Int>] = []
    for turn in [-360.0, 0, 360] {
      let low = max(west + turn, longitudeDomainStart)
      let high = min(east + turn, domainEnd)
      if low <= high {
        columns.append(cell(low, side: cellLongitude)...cell(high, side: cellLongitude))
      }
    }

    return Window(
      rows: cell(south, side: cellLatitude)...cell(north, side: cellLatitude),
      columns: columns,
      south: south - cellLatitude,
      north: north + cellLatitude,
      west: queryWest,
      east: queryEast
    )
  }
}
