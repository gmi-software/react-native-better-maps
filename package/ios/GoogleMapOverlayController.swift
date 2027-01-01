#if canImport(GoogleMaps)
import GoogleMaps
import MapKit
import UIKit

/// Reconciles overlay descriptors with Google Maps objects.
final class GoogleMapOverlayController {
  private static let clusterCellPoints: Double = 96
  // GMSMarker entering animations are main-thread work; cap them per diff so
  // bulk viewport refreshes do not block active Google Maps gestures.
  private static let maximumAnimatedMarkersPerDiff = 96

  private static func nativeZIndex(_ value: Double?) -> Int32 {
    guard let value, value.isFinite else {
      return 0
    }
    let clamped = min(Double(Int32.max), max(Double(Int32.min), value))
    return Int32(clamped)
  }

  private enum MarkerPayload {
    case marker(String)
    case cluster(count: Int, memberIds: [String], region: MKCoordinateRegion)
  }

  private struct MarkerAnimationBatch {
    let animation: ResolvedOverlayEnteringAnimation
    var markers: [GMSMarker]
  }

  private weak var mapView: GMSMapView?
  private var markers: [String: GMSMarker] = [:]
  private var markerVersions: [String: Int] = [:]
  private var polylines: [String: GMSPolyline] = [:]
  private var polygons: [String: GMSPolygon] = [:]
  private var circles: [String: GMSCircle] = [:]
  private var polylineVersions: [String: ShapeRenderVersion] = [:]
  private var polygonVersions: [String: ShapeRenderVersion] = [:]
  private var circleVersions: [String: ShapeRenderVersion] = [:]
  private let markerPipeline: MarkerRenderPipeline
  private let markerViews = MarkerViewRenderRegistry()
  private let visualApplier = GoogleMarkerVisualApplier()
  private let clusterBadges = ClusterBadgeStyleState()

  var onMarkerPress: ((String) -> Void)?
  var onMarkerDragEnd: ((String, Coordinate) -> Void)?
  var onPolylinePress: ((String) -> Void)?
  var onPolygonPress: ((String) -> Void)?
  var onCirclePress: ((String) -> Void)?
  var onClusterPress: (([String], Coordinate) -> Void)?
  var animateToClusterRegion: ((MKCoordinateRegion) -> Void)?
  var markerEnteringAnimation: OverlayEnteringAnimationDescriptor?
  var clusterEnteringAnimation: OverlayEnteringAnimationDescriptor?

  init(mapView: GMSMapView) {
    self.mapView = mapView
    markerPipeline = MarkerRenderPipeline(clusterCellPoints: Self.clusterCellPoints)
    clusterBadges.onChange = { [weak self] in
      self?.refreshClusterIcons()
    }
  }

  func setClusterStyle(_ style: ClusterStyleDescriptor?) {
    clusterBadges.setStyle(style)
  }

  /// Redraws the clusters on the map in place.
  private func refreshClusterIcons() {
    for marker in markers.values {
      if case .cluster(let count, _, _) = marker.userData as? MarkerPayload {
        marker.icon = clusterBadges.image(count: count)
      }
    }
  }

  private var usesViewportPipeline: Bool {
    markerPipeline.usesViewportPipeline
  }

  /// What the pipeline diffs against: the SDK markers and the live hosts.
  private var displayedVersions: [String: Int] {
    markerViews.displayedVersions(merging: markerVersions)
  }

  var onMarkerViewRenderState: ((NativeMarkerViewRenderState) -> Void)? {
    get { markerViews.onChange }
    set { markerViews.onChange = newValue }
  }

  /// Switching who draws clusters redraws the clusters: one on screen belongs
  /// to the SDK or to JS, and the diff cannot move it between them. Markers
  /// stay, so live ones keep their React state.
  func setCustomClusterViews(_ enabled: Bool) {
    guard markerViews.setCustomClusters(enabled) else {
      return
    }
    for (key, marker) in markers {
      guard case .cluster = marker.userData as? MarkerPayload else {
        continue
      }
      marker.map = nil
      markers.removeValue(forKey: key)
      markerVersions.removeValue(forKey: key)
    }
    reapplyMarkers()
  }

  func reset() {
    markerPipeline.reset()
    clearMarkers()
    clearShapes()
  }

  func setClusteringEnabled(_ enabled: Bool) {
    clusterBadges.clusteringEnabled = enabled
    guard markerPipeline.setClusteringEnabled(enabled) else {
      return
    }
    reapplyMarkers()
  }

  func setMarkers(_ descriptors: [MarkerDescriptor]?) {
    guard markerPipeline.setMarkers(descriptors) else {
      return
    }
    reapplyMarkers()
  }

  func refreshViewportMarkers(
    animateEntering: Bool = true,
    animationBudget: Int = maximumAnimatedMarkersPerDiff
  ) {
    guard let mapView, usesViewportPipeline else {
      return
    }

    markerPipeline.refreshNow(
      displayedVersions: { [weak self] in self?.displayedVersions ?? [:] },
      region: mapView.currentNitroRegion().toMKCoordinateRegion(),
      viewSize: mapView.bounds.size,
      apply: { [weak self] diff in
        self?.applyDiff(
          diff,
          animateEntering: animateEntering,
          animationBudget: animationBudget
        )
      }
    )
  }

  func scheduleViewportRefresh(
    immediate: Bool = false,
    animateEntering: Bool = true,
    animationBudget: Int = maximumAnimatedMarkersPerDiff
  ) {
    guard let mapView, usesViewportPipeline else {
      return
    }

    markerPipeline.scheduleViewportRefresh(
      displayedVersions: { [weak self] in self?.displayedVersions ?? [:] },
      region: mapView.currentNitroRegion().toMKCoordinateRegion(),
      viewSize: mapView.bounds.size,
      immediate: immediate,
      apply: { [weak self] diff in
        self?.applyDiff(
          diff,
          animateEntering: animateEntering,
          animationBudget: animationBudget
        )
      }
    )
  }

  func handleMarkerTap(_ marker: GMSMarker) -> Bool {
    switch marker.userData as? MarkerPayload {
    case .marker(let id):
      onMarkerPress?(id)
      return marker.title == nil && marker.snippet == nil
    case .cluster(_, let memberIds, let region):
      onClusterPress?(
        memberIds,
        Coordinate(latitude: marker.position.latitude, longitude: marker.position.longitude)
      )
      animateToClusterRegion?(region)
      return true
    case .none:
      return false
    }
  }

  func handleMarkerDragEnd(_ marker: GMSMarker) {
    guard case .marker(let id) = marker.userData as? MarkerPayload else {
      return
    }

    onMarkerDragEnd?(
      id,
      Coordinate(latitude: marker.position.latitude, longitude: marker.position.longitude)
    )
  }

  func handleOverlayTap(_ overlay: GMSOverlay) {
    guard let id = overlay.userData as? String else {
      return
    }

    if overlay is GMSPolyline {
      onPolylinePress?(id)
    } else if overlay is GMSPolygon {
      onPolygonPress?(id)
    } else if overlay is GMSCircle {
      onCirclePress?(id)
    }
  }

  func updatePolylines(_ descriptors: [PolylineDescriptor]?) {
    reconcile(
      current: &polylines,
      versions: &polylineVersions,
      next: descriptors ?? [],
      make: makePolyline,
      reshape: reshapePolyline,
      restyle: restylePolyline
    )
  }

  func updatePolygons(_ descriptors: [PolygonDescriptor]?) {
    reconcile(
      current: &polygons,
      versions: &polygonVersions,
      next: descriptors ?? [],
      make: makePolygon,
      reshape: reshapePolygon,
      restyle: restylePolygon
    )
  }

  func updateCircles(_ descriptors: [CircleDescriptor]?) {
    reconcile(
      current: &circles,
      versions: &circleVersions,
      next: descriptors ?? [],
      make: makeCircle,
      reshape: reshapeCircle,
      restyle: restyleCircle
    )
  }

  private func reapplyMarkers() {
    guard let mapView else {
      return
    }

    markerPipeline.reapply(
      displayedVersions: { [weak self] in self?.displayedVersions ?? [:] },
      region: mapView.currentNitroRegion().toMKCoordinateRegion(),
      viewSize: mapView.bounds.size,
      apply: { [weak self] diff in
        self?.applyDiff(diff)
      }
    )
  }

  private func applyDiff(
    _ pipelineDiff: MarkerRenderDiff,
    animateEntering: Bool = true,
    animationBudget: Int = maximumAnimatedMarkersPerDiff
  ) {
    guard let mapView else {
      return
    }

    let diff = markerViews.consume(pipelineDiff)

    for key in diff.removedKeys {
      markers.removeValue(forKey: key)?.map = nil
      markerVersions.removeValue(forKey: key)
    }

    var animationBatches: [MarkerAnimationBatch] = []
    var remainingAnimationBudget = animateEntering ? max(0, animationBudget) : 0

    for entry in diff.added {
      let marker = GMSMarker()
      updateMarker(marker, with: entry.element)
      let animation = enteringAnimation(for: entry.element)
      let shouldAnimate =
        animateEntering
        && remainingAnimationBudget > 0
        && OverlayEnteringAnimationResolver.canAnimateGoogleMarker(animation)

      if shouldAnimate {
        OverlayEnteringAnimationResolver.prepareGoogleMarker(marker, animation: animation)
        if OverlayEnteringAnimationResolver.usesBatchedGoogleMarkerAnimation(animation) {
          append(marker, animation: animation, to: &animationBatches)
        }
        remainingAnimationBudget -= 1
      } else {
        OverlayEnteringAnimationResolver.showGoogleMarkerWithoutAnimation(marker)
      }
      marker.map = mapView
      markers[entry.key] = marker
      markerVersions[entry.key] = entry.version
    }

    for batch in animationBatches {
      OverlayEnteringAnimationResolver.animateGoogleMarkers(batch.markers, animation: batch.animation)
    }

    for entry in diff.retained {
      guard let marker = markers[entry.key] else {
        continue
      }
      updateMarker(marker, with: entry.element)
      markerVersions[entry.key] = entry.version
    }
  }

  private func append(
    _ marker: GMSMarker,
    animation: ResolvedOverlayEnteringAnimation,
    to batches: inout [MarkerAnimationBatch]
  ) {
    for index in batches.indices where batches[index].animation == animation {
      batches[index].markers.append(marker)
      return
    }
    batches.append(MarkerAnimationBatch(animation: animation, markers: [marker]))
  }

  private func enteringAnimation(
    for element: MarkerClusterEngine.Element
  ) -> ResolvedOverlayEnteringAnimation {
    switch element {
    case .single(let descriptor):
      return OverlayEnteringAnimationResolver.resolve(
        descriptor.enteringAnimation,
        fallback: markerEnteringAnimation
      )
    case .cluster:
      return OverlayEnteringAnimationResolver.resolve(clusterEnteringAnimation)
    }
  }

  private func updateMarker(_ marker: GMSMarker, with element: MarkerClusterEngine.Element) {
    switch element {
    case .single(let descriptor):
      marker.position = descriptor.coordinate.toCLLocationCoordinate2D()
      marker.title = descriptor.title
      marker.snippet = descriptor.subtitle
      marker.isDraggable = descriptor.draggable == true
      marker.zIndex = Self.nativeZIndex(descriptor.zIndex)
      marker.userData = MarkerPayload.marker(descriptor.id)
      visualApplier.apply(descriptor, to: marker)
    case .cluster(_, let coordinate, let count, let memberIds, let region):
      marker.position = coordinate
      marker.title = nil
      marker.snippet = nil
      marker.isDraggable = false
      marker.zIndex = 0
      let icon = clusterBadges.image(count: count)
      if marker.icon !== icon {
        marker.icon = icon
      }
      marker.groundAnchor = CGPoint(x: 0.5, y: 0.5)
      marker.userData = MarkerPayload.cluster(count: count, memberIds: memberIds, region: region)
    }
  }

  private func clearMarkers() {
    markerViews.reset()
    for marker in markers.values {
      marker.map = nil
    }
    markers.removeAll()
    markerVersions.removeAll()
  }

  private func clearShapes() {
    for overlay in polylines.values {
      overlay.map = nil
    }
    for overlay in polygons.values {
      overlay.map = nil
    }
    for overlay in circles.values {
      overlay.map = nil
    }
    polylines.removeAll()
    polygons.removeAll()
    circles.removeAll()
    polylineVersions.removeAll()
    polygonVersions.removeAll()
    circleVersions.removeAll()
  }

  private func makePolyline(_ descriptor: PolylineDescriptor) -> GMSPolyline {
    let polyline = GMSPolyline()
    polyline.userData = descriptor.id
    reshapePolyline(polyline, descriptor)
    restylePolyline(polyline, descriptor)
    return polyline
  }

  private func reshapePolyline(_ polyline: GMSPolyline, _ descriptor: PolylineDescriptor) {
    polyline.path = descriptor.coordinates.toGMSPath()
  }

  private func restylePolyline(_ polyline: GMSPolyline, _ descriptor: PolylineDescriptor) {
    polyline.strokeColor = descriptor.strokeColor?.toUIColor(fallback: .systemBlue) ?? .systemBlue
    polyline.strokeWidth = CGFloat(descriptor.strokeWidth ?? 4)
    polyline.zIndex = Self.nativeZIndex(descriptor.zIndex)
    polyline.isTappable = descriptor.tappable ?? false
  }

  private func makePolygon(_ descriptor: PolygonDescriptor) -> GMSPolygon {
    let polygon = GMSPolygon()
    polygon.userData = descriptor.id
    reshapePolygon(polygon, descriptor)
    restylePolygon(polygon, descriptor)
    return polygon
  }

  private func reshapePolygon(_ polygon: GMSPolygon, _ descriptor: PolygonDescriptor) {
    polygon.path = descriptor.coordinates.toGMSPath()
    polygon.holes = descriptor.holes?.map { $0.toGMSPath() }
  }

  private func restylePolygon(_ polygon: GMSPolygon, _ descriptor: PolygonDescriptor) {
    polygon.strokeColor = descriptor.strokeColor?.toUIColor(fallback: .systemBlue) ?? .systemBlue
    polygon.fillColor =
      descriptor.fillColor?.toUIColor(
        fallback: UIColor.systemBlue.withAlphaComponent(0.2)
      ) ?? UIColor.systemBlue.withAlphaComponent(0.2)
    polygon.strokeWidth = CGFloat(descriptor.strokeWidth ?? 2)
    polygon.zIndex = Self.nativeZIndex(descriptor.zIndex)
    polygon.isTappable = descriptor.tappable ?? false
  }

  private func makeCircle(_ descriptor: CircleDescriptor) -> GMSCircle {
    let circle = GMSCircle()
    circle.userData = descriptor.id
    reshapeCircle(circle, descriptor)
    restyleCircle(circle, descriptor)
    return circle
  }

  private func reshapeCircle(_ circle: GMSCircle, _ descriptor: CircleDescriptor) {
    circle.position = descriptor.center.toCLLocationCoordinate2D()
    circle.radius = descriptor.radius
  }

  private func restyleCircle(_ circle: GMSCircle, _ descriptor: CircleDescriptor) {
    circle.strokeColor = descriptor.strokeColor?.toUIColor(fallback: .systemBlue) ?? .systemBlue
    circle.fillColor =
      descriptor.fillColor?.toUIColor(
        fallback: UIColor.systemBlue.withAlphaComponent(0.2)
      ) ?? UIColor.systemBlue.withAlphaComponent(0.2)
    circle.strokeWidth = CGFloat(descriptor.strokeWidth ?? 2)
    circle.zIndex = Self.nativeZIndex(descriptor.zIndex)
    circle.isTappable = descriptor.tappable ?? false
  }

  /// Applies `computeShapeRenderDiff` to one shape kind: an unchanged shape
  /// costs no SDK call, and a changed one is updated in place - its geometry
  /// only when that changed, its style only when that did.
  private func reconcile<Descriptor, Overlay: GMSOverlay>(
    current: inout [String: Overlay],
    versions: inout [String: ShapeRenderVersion],
    next descriptors: [Descriptor],
    make: (Descriptor) -> Overlay,
    reshape: (Overlay, Descriptor) -> Void,
    restyle: (Overlay, Descriptor) -> Void
  ) where Descriptor: IdentifiedOverlayDescriptor {
    guard let mapView else {
      return
    }

    let diff = computeShapeRenderDiff(
      descriptors,
      displayed: versions,
      id: { $0.id },
      version: { $0.renderVersion() }
    )

    for id in diff.removedIds {
      current.removeValue(forKey: id)?.map = nil
      versions.removeValue(forKey: id)
    }

    for change in diff.updated {
      guard let overlay = current[change.id] else {
        continue
      }
      if change.geometryChanged {
        reshape(overlay, change.descriptor)
      }
      if change.styleChanged {
        restyle(overlay, change.descriptor)
      }
      versions[change.id] = change.version
    }

    for change in diff.added {
      let overlay = make(change.descriptor)
      overlay.map = mapView
      current[change.id] = overlay
      versions[change.id] = change.version
    }
  }
}

private protocol IdentifiedOverlayDescriptor {
  var id: String { get }
  func renderVersion() -> ShapeRenderVersion
}

extension PolylineDescriptor: IdentifiedOverlayDescriptor {}
extension PolygonDescriptor: IdentifiedOverlayDescriptor {}
extension CircleDescriptor: IdentifiedOverlayDescriptor {}

extension Array where Element == Coordinate {
  fileprivate func toGMSPath() -> GMSPath {
    let path = GMSMutablePath()
    for coordinate in self {
      path.add(coordinate.toCLLocationCoordinate2D())
    }
    return path
  }
}
#endif
