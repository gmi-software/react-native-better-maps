import Testing

@testable import NitroMapsGeometry

@Suite
struct LongitudeArcTests {
  @Test
  func wrapsALongitudePastTheAntimeridianBackIntoTheWorld() {
    #expect(Swift.abs(LongitudeArc.wrapped(180.1) + 179.9) < 1e-9)
    #expect(Swift.abs(LongitudeArc.wrapped(-180.1) - 179.9) < 1e-9)
    #expect(LongitudeArc.wrapped(540) == -180)
    #expect(LongitudeArc.wrapped(21) == 21)
  }

  @Test
  func crossesTheAntimeridianWhenThatIsTheShortWay() throws {
    let arc = try #require(LongitudeArc.smallest(containing: [179.9, -179.9]))
    #expect(Swift.abs(arc.west - 179.9) < 1e-9)
    #expect(Swift.abs(arc.span - 0.2) < 1e-9)
  }

  @Test
  func keepsPlainBoundsWhenTheyAreTheShortWay() throws {
    let arc = try #require(LongitudeArc.smallest(containing: [21.2, 21, 20.9]))
    #expect(arc.west == 20.9)
    #expect(Swift.abs(arc.span - 0.3) < 1e-9)
  }

  @Test
  func leavesOutTheWidestGapWhateverTheOrder() {
    #expect(LongitudeArc.smallest(containing: [0, 170, -100]) == LongitudeArc(west: 170, span: 190))
  }

  @Test
  func keepsPlainBoundsWhenTheGapAcrossTheAntimeridianTies() {
    #expect(LongitudeArc.smallest(containing: [-90, 90]) == LongitudeArc(west: -90, span: 180))
  }

  @Test
  func reads180AndMinus180AsOneMeridian() {
    #expect(LongitudeArc.smallest(containing: [180, -180]) == LongitudeArc(west: -180, span: 0))
  }

  @Test
  func measuresHowFarEastOfTheWestEdgeAPointLies() {
    let arc = LongitudeArc(west: 179.9, span: 0.2)
    #expect(Swift.abs(arc.offset(of: -179.9) - 0.2) < 1e-9)
    #expect(arc.offset(of: 179.9) == 0)
  }

  @Test
  func noPointsGiveNoArc() {
    #expect(LongitudeArc.smallest(containing: []) == nil)
  }
}

@Suite
struct LongitudeNormalizationTests {
  @Test
  func leavesTheWorldsEdgesAsTheyAre() {
    #expect(LongitudeArc.normalized(180) == 180)
    #expect(LongitudeArc.normalized(-180) == -180)
    #expect(LongitudeArc.normalized(21) == 21)
  }

  @Test
  func bringsALongitudePastAnEdgeBack() {
    #expect(Swift.abs(LongitudeArc.normalized(180.16) + 179.84) < 1e-9)
    #expect(Swift.abs(LongitudeArc.normalized(-180.16) - 179.84) < 1e-9)
  }

  @Test
  func returnsForAHugeLongitude() {
    #expect(LongitudeArc.normalized(-5e29).isFinite)
  }
}
