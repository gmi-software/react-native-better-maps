import Testing

@testable import NitroMapsClusterGrid

// ClusterGridTest.kt checks the same cases on Android. The view is 1080 x 1920
// with 176-unit cells (64 dp at density 2.75), so a 2-degree region gets cells
// 0.25 degrees on a side.

private func grid(
  center: (latitude: Double, longitude: Double) = (0, 0),
  span: Double = 2,
  longitudeSpan: Double? = nil,
  viewWidth: Double = 1080,
  longitudeDomainStart: Double = -180
) -> ClusterGrid {
  ClusterGrid(
    centerLatitude: center.latitude,
    centerLongitude: center.longitude,
    latitudeDelta: span,
    longitudeDelta: longitudeSpan ?? span,
    viewWidth: viewWidth,
    viewHeight: 1920,
    cellPoints: 176,
    longitudeDomainStart: longitudeDomainStart
  )
}

private func keeps(_ grid: ClusterGrid, latitude: Double, longitude: Double) -> Bool {
  guard let window = grid.window else {
    return true
  }
  return window.contains(
    row: ClusterGrid.cell(latitude, side: grid.cellLatitude),
    column: ClusterGrid.cell(longitude, side: grid.cellLongitude)
  )
}

@Test
func sizesCellsToAPowerOfTwoDegrees() {
  let grid = grid()

  #expect(grid.cellLatitude == 0.25)
  #expect(grid.cellLongitude == 0.25)
}

@Test
func keepsTheCellsOverlappingTheRegionGrownByAFifthOfItsSpan() {
  let window = grid().window

  // ±1.4 degrees: cells -6 (from -1.5) through 5 (up to 1.5).
  #expect(window?.rows == -6...5)
  #expect(window?.columns == [-6...5])
}

@Test
func queriesAnAreaThatHoldsEveryKeptCell() {
  let window = grid().window

  #expect(window?.south == -1.65)
  #expect(window?.north == 1.65)
  #expect(window?.west == -1.65)
  #expect(window?.east == 1.65)
}

@Test
func dropsAMarkerOnAnotherContinent() {
  #expect(keeps(grid(), latitude: 0.1, longitude: 0.1))
  #expect(!keeps(grid(), latitude: 20, longitude: 20))
}

@Test
func keepsAWholeCellThatStraddlesThePaddedEdge() {
  // Cell 5 runs from 1.25 to 1.5; the padded region ends at 1.4.
  #expect(keeps(grid(), latitude: 1.49, longitude: 0))
  #expect(keeps(grid(), latitude: 0, longitude: 1.49))
  #expect(!keeps(grid(), latitude: 1.5, longitude: 0))
}

@Test
func keepsBothSidesOfTheAntimeridian() {
  let grid = grid(center: (0, 179))

  // 177.6 to 180.4: cells 710 through 720 east of it, and -720 through -719
  // past it.
  #expect(grid.window?.columns == [-720...(-719), 710...720])
  #expect(keeps(grid, latitude: 0, longitude: -179.8))
  #expect(keeps(grid, latitude: 0, longitude: 178))
  #expect(!keeps(grid, latitude: 0, longitude: 170))
}

@Test
func followsACallerThatBucketsWithLongitudesShiftedPastTheAntimeridian() {
  // Android buckets a view across the antimeridian with longitudes measured
  // from its west edge, 178 here, so -179.8 arrives as 180.2.
  let grid = grid(center: (0, 179), longitudeDomainStart: -2)

  #expect(grid.window?.columns == [710...721])
  #expect(keeps(grid, latitude: 0, longitude: 180.2))
}

@Test
func keepsEverythingInAViewWiderThanHalfTheGlobe() {
  #expect(grid(longitudeSpan: 200).window == nil)
}

@Test
func keepsEverythingWhenTheKeptAreaWouldWrapTheGlobe() {
  // A map narrower than one cell gets a single 128-degree column, and the kept
  // area would then be wider than the globe.
  #expect(grid(span: 150, viewWidth: 100).window == nil)
}

@Test
func keepsEverythingForARegionThatIsNotFinite() {
  #expect(grid(center: (.nan, 0)).window == nil)
}
