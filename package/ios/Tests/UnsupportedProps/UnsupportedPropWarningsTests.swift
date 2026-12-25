import Testing

@testable import NitroMapsUnsupportedProps

// UnsupportedPropWarningsTest.kt checks the same cases on Android.

private final class MessageLog {
  var messages: [String] = []
}

private func makeWarnings(enabled: Bool = true, log: MessageLog) -> UnsupportedPropWarnings {
  UnsupportedPropWarnings(enabled: enabled, log: { log.messages.append($0) })
}

@Test
func warnsOnceWhenAPropIsSetToTrue() {
  let log = MessageLog()
  let warnings = makeWarnings(log: log)

  warnings.onSet("showsScale", true, reason: "no scale control.")
  warnings.onSet("showsScale", true, reason: "no scale control.")
  warnings.onSet("showsScale", false, reason: "no scale control.")
  warnings.onSet("showsScale", true, reason: "no scale control.")

  #expect(log.messages == ["Ignored showsScale: no scale control."])
}

@Test
func staysSilentWhenAPropIsAbsentOrFalse() {
  let log = MessageLog()
  let warnings = makeWarnings(log: log)

  warnings.onSet("showsScale", nil, reason: "no scale control.")
  warnings.onSet("showsScale", false, reason: "no scale control.")

  #expect(log.messages.isEmpty)
}

@Test
func warnsForEachPropSeparately() {
  let log = MessageLog()
  let warnings = makeWarnings(log: log)

  warnings.onSet("toolbarEnabled", true, reason: "no map toolbar.")
  warnings.onSet("showsScale", true, reason: "no scale control.")

  #expect(
    log.messages == [
      "Ignored toolbarEnabled: no map toolbar.",
      "Ignored showsScale: no scale control.",
    ])
}

@Test
func staysSilentWhenDisabled() {
  let log = MessageLog()
  let warnings = makeWarnings(enabled: false, log: log)

  warnings.onSet("toolbarEnabled", true, reason: "no map toolbar.")

  #expect(log.messages.isEmpty)
}
