import Testing

@testable import NitroMapsMarkerDisplayBudget

// MarkerDisplayBudgetTest.kt checks the same cases on Android.

private func kept(
  displayed: [String],
  shown: Set<String> = [],
  room: Int,
  distances: [String: Double]
) -> [String] {
  MarkerDisplayBudget.keptKeys(displayed: displayed, shown: shown, room: room) { distances[$0] }
}

@Test
func holdsFewerMarkersTheMoreLatitudeIsInView() {
  #expect(MarkerDisplayBudget.maxMarkers(latitudeDelta: 0.05) == 2_000)
  #expect(MarkerDisplayBudget.maxMarkers(latitudeDelta: 0.08) == 800)
  #expect(MarkerDisplayBudget.maxMarkers(latitudeDelta: 0.5) == 350)
  #expect(MarkerDisplayBudget.maxMarkers(latitudeDelta: 2) == 200)
  #expect(MarkerDisplayBudget.maxMarkers(latitudeDelta: 120) == 200)
}

@Test
func keepsEveryMarkerThatLeftTheViewWhileThereIsRoom() {
  let keys = kept(
    displayed: ["s:a", "s:b", "s:c"],
    shown: ["s:a"],
    room: 10,
    distances: ["s:b": 4, "s:c": 1]
  )

  #expect(Set(keys) == ["s:b", "s:c"])
}

@Test
func keepsTheNearestWhenTheRoomRunsOut() {
  let keys = kept(
    displayed: ["s:far", "s:near", "s:middle"],
    room: 2,
    distances: ["s:far": 9, "s:near": 1, "s:middle": 4]
  )

  #expect(keys == ["s:near", "s:middle"])
}

@Test
func keepsNothingWithoutRoom() {
  #expect(kept(displayed: ["s:a"], room: 0, distances: ["s:a": 1]).isEmpty)
  #expect(kept(displayed: ["s:a"], room: -3, distances: ["s:a": 1]).isEmpty)
}

@Test
func dropsKeysWithNoMarkerBehindThem() {
  // A marker the new markers no longer have, or a cluster badge left from clustering.
  let keys = kept(
    displayed: ["s:deleted", "c:12:7", "s:kept"],
    room: 10,
    distances: ["s:kept": 1]
  )

  #expect(keys == ["s:kept"])
}

@Test
func dropsMarkersWhoseDistanceIsNotANumber() {
  #expect(kept(displayed: ["s:a"], room: 10, distances: ["s:a": .nan]).isEmpty)
}

@Test
func breaksDistanceTiesByKey() {
  let keys = kept(
    displayed: ["s:d", "s:b", "s:c", "s:a"],
    room: 2,
    distances: ["s:a": 1, "s:b": 1, "s:c": 1, "s:d": 1]
  )

  #expect(keys == ["s:a", "s:b"])
}

@Test
func measuresLongitudeTheShortWayRoundTheAntimeridian() {
  let across = MarkerDisplayBudget.squaredDistance(
    fromLatitude: 0,
    longitude: 179.5,
    toLatitude: 0,
    longitude: -179.5
  )

  #expect(abs(across - 1) < 1e-9)
}

@Test
func shrinksLongitudeTowardsThePoles() {
  // At 60 degrees a degree of longitude is half a degree of latitude long.
  let east = MarkerDisplayBudget.squaredDistance(
    fromLatitude: 60,
    longitude: 0,
    toLatitude: 60,
    longitude: 1
  )
  let north = MarkerDisplayBudget.squaredDistance(
    fromLatitude: 60,
    longitude: 0,
    toLatitude: 61,
    longitude: 0
  )

  #expect(abs(east - 0.25) < 1e-9)
  #expect(abs(north - 1) < 1e-9)
}
