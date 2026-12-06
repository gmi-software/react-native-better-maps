import MapKit
import QuartzCore
import UIKit

/// Records main-thread frames with a `CADisplayLink`.
///
/// The link fires once per display refresh while the main thread is free, so
/// the gap between two callbacks is the frame interval the user saw: a
/// blocked main thread shows up as one long interval. Timestamps are
/// `CACurrentMediaTime()` seconds, the clock `FrameStats.now()` reads, so JS can
/// line a recording up with the moment it mounted a map.
final class FrameRecorder {
  private var displayLink: CADisplayLink?
  private var startedAt: CFTimeInterval = 0
  private var timestampsMs: [Double] = []
  private var expectedMs: [Double] = []

  func start() -> Double {
    timestampsMs.reserveCapacity(4096)
    expectedMs.reserveCapacity(4096)

    let link = CADisplayLink(target: self, selector: #selector(step(_:)))
    let maximum = Float(UIScreen.main.maximumFramesPerSecond)
    // Ask for the display's full rate so a 120 Hz display is measured at 120 Hz.
    link.preferredFrameRateRange = CAFrameRateRange(
      minimum: 30,
      maximum: maximum,
      preferred: maximum
    )
    link.add(to: .main, forMode: .common)
    displayLink = link
    startedAt = CACurrentMediaTime()
    return startedAt * 1000
  }

  @objc private func step(_ link: CADisplayLink) {
    timestampsMs.append(link.timestamp * 1000)
    expectedMs.append((link.targetTimestamp - link.timestamp) * 1000)
  }

  func stop() -> [String: Any] {
    displayLink?.invalidate()
    displayLink = nil
    return [
      "startedAtMs": startedAt * 1000,
      "stoppedAtMs": CACurrentMediaTime() * 1000,
      "timestampsMs": timestampsMs,
      "expectedMs": expectedMs,
      "refreshRateHz": Double(UIScreen.main.maximumFramesPerSecond),
    ]
  }

  static func emptyRecording() -> [String: Any] {
    let now = CACurrentMediaTime() * 1000
    return [
      "startedAtMs": now,
      "stoppedAtMs": now,
      "timestampsMs": [Double](),
      "expectedMs": [Double](),
      "refreshRateHz": Double(UIScreen.main.maximumFramesPerSecond),
    ]
  }

  /// `phys_footprint`: the number Xcode's memory gauge and jetsam use; nil
  /// when `task_info` fails.
  static func memoryFootprintBytes() -> UInt64? {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(
      MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size
    )
    let result = withUnsafeMutablePointer(to: &info) { pointer in
      pointer.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
        task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
      }
    }
    return result == KERN_SUCCESS ? info.phys_footprint : nil
  }
}

/// Counts what every `MKMapView` on screen draws, independent of the library
/// that put it there.
enum AnnotationCensus {
  static func take() -> [String: Any] {
    var maps: [[String: Any]] = []
    for scene in UIApplication.shared.connectedScenes {
      guard let windowScene = scene as? UIWindowScene else { continue }
      for window in windowScene.windows {
        collectMaps(in: window, into: &maps)
      }
    }
    return ["maps": maps]
  }

  /// Annotation views that are in a window, not hidden and not transparent,
  /// over every map: cheap enough to poll during a measured window (no
  /// frame conversion, no class names). `atMs` is when the count was taken,
  /// on the main thread, which can be well after JS asked for it.
  static func visibleAnnotationViews() -> [String: Any] {
    var count = 0
    for scene in UIApplication.shared.connectedScenes {
      guard let windowScene = scene as? UIWindowScene else { continue }
      for window in windowScene.windows {
        countVisible(in: window, into: &count)
      }
    }
    return ["visible": count, "atMs": CACurrentMediaTime() * 1000]
  }

  private static func countVisible(in view: UIView, into count: inout Int) {
    for subview in view.subviews {
      if let annotationView = subview as? MKAnnotationView {
        if !annotationView.isHidden, annotationView.alpha > 0.01 {
          count += 1
        }
        continue
      }
      countVisible(in: subview, into: &count)
    }
  }

  /// Latitude, longitude, latitude, … of every non-cluster annotation on the
  /// first map, in MapKit's order; nil without a map. JS compares the set.
  static func coordinates() -> [Double]? {
    for scene in UIApplication.shared.connectedScenes {
      guard let windowScene = scene as? UIWindowScene else { continue }
      for window in windowScene.windows {
        guard let mapView = firstMap(in: window) else { continue }
        var flat: [Double] = []
        flat.reserveCapacity(mapView.annotations.count * 2)
        for annotation in mapView.annotations where isPoint(annotation) {
          flat.append(annotation.coordinate.latitude)
          flat.append(annotation.coordinate.longitude)
        }
        return flat
      }
    }
    return nil
  }

  private static func firstMap(in view: UIView) -> MKMapView? {
    if let mapView = view as? MKMapView {
      return mapView
    }
    for subview in view.subviews {
      if let mapView = firstMap(in: subview) {
        return mapView
      }
    }
    return nil
  }

  private static func isPoint(_ annotation: MKAnnotation) -> Bool {
    !(annotation is MKUserLocation || annotation is MKClusterAnnotation
      || String(describing: type(of: annotation)).contains("Cluster"))
  }

  private static func collectMaps(in view: UIView, into maps: inout [[String: Any]]) {
    if let mapView = view as? MKMapView {
      maps.append(census(of: mapView))
      return
    }
    for subview in view.subviews {
      collectMaps(in: subview, into: &maps)
    }
  }

  private static func census(of mapView: MKMapView) -> [String: Any] {
    var views: [MKAnnotationView] = []
    collectAnnotationViews(in: mapView, into: &views)

    let bounds = mapView.bounds
    var onScreen = 0
    var clusterViews = 0
    var byClass: [String: Int] = [:]
    for annotationView in views {
      byClass[String(describing: type(of: annotationView)), default: 0] += 1
      guard !annotationView.isHidden, annotationView.alpha > 0.01,
        annotationView.window != nil
      else { continue }
      let frame = annotationView.convert(annotationView.bounds, to: mapView)
      guard frame.intersects(bounds) else { continue }
      onScreen += 1
      if annotationView.annotation is MKClusterAnnotation
        || String(describing: type(of: annotationView)).contains("Cluster")
      {
        clusterViews += 1
      }
    }

    // Sum of the coordinates of every non-cluster annotation, a quick look at
    // which marker state MapKit holds; `coordinates()` tells states apart.
    var pointAnnotations = 0
    var coordinateSum = 0.0
    for annotation in mapView.annotations where isPoint(annotation) {
      pointAnnotations += 1
      coordinateSum += annotation.coordinate.latitude + annotation.coordinate.longitude
    }

    let region = mapView.region
    return [
      "annotations": mapView.annotations.count,
      "pointAnnotations": pointAnnotations,
      "coordinateSum": coordinateSum,
      "annotationViews": views.count,
      "onScreen": onScreen,
      "clusterViewsOnScreen": clusterViews,
      "byClass": byClass,
      "latitudeDelta": region.span.latitudeDelta,
      "longitudeDelta": region.span.longitudeDelta,
      "width": Double(bounds.width),
      "height": Double(bounds.height),
    ]
  }

  private static func collectAnnotationViews(in view: UIView, into views: inout [MKAnnotationView]) {
    for subview in view.subviews {
      if let annotationView = subview as? MKAnnotationView {
        views.append(annotationView)
        continue
      }
      collectAnnotationViews(in: subview, into: &views)
    }
  }
}
