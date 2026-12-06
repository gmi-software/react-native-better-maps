import Testing

@testable import NitroMapsGeometry

@Suite
struct ClusterZoomSpanTests {
  @Test
  func padsTheMembersSpreadByAFactorOfOnePointSix() {
    #expect(abs(ClusterZoomSpan.delta(min: 52.0, max: 52.5) - 0.8) < 1e-9)
    #expect(abs(ClusterZoomSpan.delta(min: -0.25, max: 0.25) - 0.8) < 1e-9)
  }

  @Test
  func keepsAMinimumSpanForStackedMembers() {
    #expect(ClusterZoomSpan.delta(min: 52.2297, max: 52.2297) == 0.01)
  }

  @Test
  func keepsTheMinimumUntilThePaddedSpreadPassesIt() {
    #expect(ClusterZoomSpan.delta(min: 0, max: 0.006) == 0.01)
    #expect(abs(ClusterZoomSpan.delta(min: 0, max: 0.01) - 0.016) < 1e-12)
  }
}

@Suite
struct ClusterZoomCenterTests {
  @Test
  func centresAClusterAcrossTheAntimeridianOnIt() {
    // The engine measures a cluster that wraps eastward past 180 degrees.
    let center = ClusterZoomSpan.centerLongitude(min: 179.9, max: 180.1)
    #expect(Swift.abs(Swift.abs(center) - 180) < 1e-9)
    #expect(Swift.abs(ClusterZoomSpan.delta(min: 179.9, max: 180.1) - 0.32) < 1e-9)
  }

  @Test
  func keepsTheCentreOfAPlainCluster() {
    #expect(ClusterZoomSpan.centerLongitude(min: 21, max: 21.2) == 21.1)
  }
}
