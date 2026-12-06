import ExpoModulesCore
import QuartzCore
import UIKit

/// Exposes `FrameRecorder` and `AnnotationCensus` to the benchmark. Recording
/// starts and stops on the main thread, the thread whose frames it measures.
public final class FrameStatsModule: Module {
  private var recorder: FrameRecorder?

  public func definition() -> ModuleDefinition {
    Name("FrameStats")

    /// `CACurrentMediaTime()` in ms, read synchronously on the JS thread: the
    /// clock of the recorder's timestamps.
    Function("now") { () -> Double in
      CACurrentMediaTime() * 1000
    }

    AsyncFunction("start") { () -> Double in
      _ = self.recorder?.stop()
      let recorder = FrameRecorder()
      let startedAt = recorder.start()
      self.recorder = recorder
      return startedAt
    }.runOnQueue(.main)

    AsyncFunction("stop") { () -> [String: Any] in
      guard let recorder = self.recorder else {
        return FrameRecorder.emptyRecording()
      }
      self.recorder = nil
      return recorder.stop()
    }.runOnQueue(.main)

    // Not `.map(Double.init)`: that picks `init(bitPattern:)`.
    Function("memoryFootprint") { () -> Double? in
      guard let bytes = FrameRecorder.memoryFootprintBytes() else { return nil }
      return Double(bytes)
    }

    /// Writes a result file into `Documents/bench-results`, where the host
    /// runner reads it through `simctl get_app_container`.
    AsyncFunction("writeResult") { (name: String, contents: String) -> String in
      let directory = FileManager.default
        .urls(for: .documentDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("bench-results", isDirectory: true)
      try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
      let file = directory.appendingPathComponent(name)
      try contents.write(to: file, atomically: true, encoding: .utf8)
      return file.path
    }

    AsyncFunction("visibleAnnotationViews") { () -> [String: Any] in
      AnnotationCensus.visibleAnnotationViews()
    }.runOnQueue(.main)

    AsyncFunction("annotationCensus") { () -> [String: Any] in
      AnnotationCensus.take()
    }.runOnQueue(.main)

    AsyncFunction("annotationCoordinates") { () -> [Double]? in
      AnnotationCensus.coordinates()
    }.runOnQueue(.main)

    // A recording JS never stopped (a reload mid-window) would keep its
    // display link, and its callbacks on the main thread, for the life of
    // the process: the run loop holds the link until it is invalidated.
    // `recorder` belongs to the main queue, like `start` and `stop`.
    OnDestroy {
      DispatchQueue.main.async {
        _ = self.recorder?.stop()
        self.recorder = nil
      }
    }
  }
}
