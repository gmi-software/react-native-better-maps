import Foundation

/// A stretch of longitude, read eastward from `west` for `span` degrees.
struct LongitudeArc: Equatable {
  let west: Double
  let span: Double

  /// The same meridian in [-180, 180).
  static func wrapped(_ longitude: Double) -> Double {
    if longitude >= -180 && longitude < 180 {
      return longitude
    }
    let shifted = (longitude + 180).truncatingRemainder(dividingBy: 360)
    return (shifted < 0 ? shifted + 360 : shifted) - 180
  }

  /// The same meridian in [-180, 180], leaving the edges as they are.
  static func normalized(_ longitude: Double) -> Double {
    Swift.abs(longitude) > 180 ? wrapped(longitude) : longitude
  }

  /// The shortest stretch of longitude that holds all of `longitudes`: the whole
  /// circle less the widest gap between neighbours. It crosses the antimeridian
  /// when that is the short way. When the gap across the antimeridian ties for the
  /// widest, the plain bounds win. The JS cluster press and Android's
  /// `fitToCoordinates` use the same rule.
  static func smallest(containing longitudes: [Double]) -> LongitudeArc? {
    let sorted = longitudes.map(wrapped).sorted()
    guard let first = sorted.first, let last = sorted.last else {
      return nil
    }
    var widestGap = first + 360 - last
    var arc = LongitudeArc(west: first, span: last - first)
    for index in sorted.indices.dropFirst() {
      let gap = sorted[index] - sorted[index - 1]
      if gap > widestGap {
        widestGap = gap
        arc = LongitudeArc(west: sorted[index], span: 360 - gap)
      }
    }
    return arc
  }

  /// How far east of `west` the meridian of `longitude` lies, in [0, 360).
  func offset(of longitude: Double) -> Double {
    let offset = Self.wrapped(longitude) - west
    return offset < 0 ? offset + 360 : offset
  }
}
