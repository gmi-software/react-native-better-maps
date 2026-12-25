import os

/// Logs, once per prop, that the map was given a prop its provider cannot honour. Such a prop
/// still type-checks and simply has no effect, so without this nothing would tell the developer
/// it was ignored. Silent outside debug builds.
///
/// `UnsupportedPropWarnings.kt` is the Android counterpart; change the two together.
final class UnsupportedPropWarnings {
  #if DEBUG
  static let isDebugBuild = true
  #else
  static let isDebugBuild = false
  #endif

  /// The category matches `NITRO_MAPS_LOG_TAG` on Android.
  private static let logger = Logger(subsystem: "com.nitromaps", category: "NitroMaps")

  private let enabled: Bool
  private let log: (String) -> Void
  private var warnedProps = Set<String>()

  init(
    enabled: Bool = UnsupportedPropWarnings.isDebugBuild,
    log: @escaping (String) -> Void = { message in
      UnsupportedPropWarnings.logger.warning("\(message, privacy: .public)")
    }
  ) {
    self.enabled = enabled
    self.log = log
  }

  /// Warns the first time `prop` is set to `true`. Absent and `false` are what the provider does
  /// anyway, so they never warn.
  func onSet(_ prop: String, _ value: Bool?, reason: String) {
    guard enabled, value == true, warnedProps.insert(prop).inserted else {
      return
    }
    log("Ignored \(prop): \(reason)")
  }
}
