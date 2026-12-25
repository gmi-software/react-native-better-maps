#if canImport(GoogleMaps)
import CoreLocation
import GoogleMaps
import MapKit
import NitroModules
import QuartzCore
import UIKit

final class GoogleMapProviderAdapter: NSObject, MapProviderAdapter {
  private static let liveGestureRefreshInterval: CFTimeInterval = 0.18
  private static let liveGestureAnimationBudget = 24
  private static let defaultAnimationDuration: TimeInterval = 0.25

  private let cameraMoves = CameraMoveTracker()
  private let unsupportedProps = UnsupportedPropWarnings()
  private lazy var regionChanges = RegionChangeTracker<CameraPlacement, Region>(
    position: { [unowned self] in view.camera.placement },
    region: { [unowned self] in view.currentNitroRegion() },
    onBegin: { [unowned self] region, isGesture in
      onRegionChange?(region, RegionChangeDetails(isGesture: isGesture))
    },
    onComplete: { [unowned self] region, isGesture in
      onRegionChangeComplete?(region, RegionChangeDetails(isGesture: isGesture))
    }
  )

  private var isMapReady = false
  private var hasDeliveredMapReady = false
  private var isUserGestureMoving = false
  private var lastLiveMarkerRefreshTime: CFTimeInterval = 0
  private var myLocationObservation: NSKeyValueObservation?
  private weak var followedLocationMapView: GMSMapView?
  private var _googleMapId: String?
  private var lastAppliedRegion: Region?
  private var lastAppliedRegionCamera: GMSCameraPosition?
  /// Projections waiting for the map's first idle, in call order - see `promiseAfterFirstIdle`.
  private var projectionsAwaitingFirstIdle: [(Result<GMSMapView, Error>) -> Void] = []

  fileprivate lazy var overlayController: GoogleMapOverlayController = {
    let controller = GoogleMapOverlayController(mapView: view)
    controller.animateToClusterRegion = { [weak self] region in
      self?.animateToClusterRegion(region)
    }
    return controller
  }()

  var contentView: UIView {
    view
  }

  lazy var view: GMSMapView = {
    // The map is created from the stored prop directly, so it is checked here
    // too: `updateMapCamera` never runs for the camera the map starts with.
    let initialCamera =
      self.camera.flatMap { $0.isValid ? $0.toGMSCameraPosition() : nil }
      ?? GMSCameraPosition(latitude: 0, longitude: 0, zoom: 10)
    let mapView: GMSMapView
    if let googleMapId = _googleMapId?.trimmingCharacters(in: .whitespacesAndNewlines),
      !googleMapId.isEmpty
    {
      mapView = GMSMapView(
        frame: .zero,
        mapID: GMSMapID(identifier: googleMapId),
        camera: initialCamera
      )
    } else {
      mapView = GMSMapView(frame: .zero, camera: initialCamera)
    }

    mapView.delegate = self
    mapView.mapType = mapType.toGMSMapViewType()
    applyGestureSettings(to: mapView)
    applyUserLocationSettings(to: mapView)
    applyControlSettings(to: mapView)
    applyMapPadding(to: mapView)
    applyCustomMapStyle(to: mapView)
    return mapView
  }()

  init(googleMapId: String?) throws {
    try GoogleMapsAPIKey.configureIfNeeded()
    _googleMapId = googleMapId
    super.init()
  }

  deinit {
    stopFollowingUserLocation()
    settleProjectionsAwaitingFirstIdle(with: .failure(Self.releasedBeforeFirstIdleError()))
  }

  var mapType: MapType = .standard {
    didSet {
      view.mapType = mapType.toGMSMapViewType()
    }
  }

  var region: Region? {
    didSet {
      guard let region, !isUserGestureMoving, camera == nil else {
        return
      }
      applyRegion(region)
    }
  }

  var camera: Camera? {
    didSet {
      guard let camera, !isUserGestureMoving else {
        return
      }
      updateMapCamera(camera, animated: false)
    }
  }

  var scrollEnabled: Bool? {
    didSet {
      applyGestureSettings(to: view)
    }
  }

  var zoomEnabled: Bool? {
    didSet {
      applyGestureSettings(to: view)
    }
  }

  var rotateEnabled: Bool? {
    didSet {
      applyGestureSettings(to: view)
    }
  }

  var pitchEnabled: Bool? {
    didSet {
      applyGestureSettings(to: view)
    }
  }

  var showsUserLocation: Bool? {
    didSet {
      applyUserLocationSettings(to: view)
    }
  }

  var followsUserLocation: Bool? {
    didSet {
      applyUserLocationSettings(to: view)
    }
  }

  var showsCompass: Bool? {
    didSet {
      applyControlSettings(to: view)
    }
  }

  var showsScale: Bool?

  /// Android only; the Google Maps SDK for iOS has no map toolbar.
  var toolbarEnabled: Bool? {
    didSet {
      // Warn for `false` too: the toolbar is on by default, so `false` is the value apps set.
      unsupportedProps.onSet(
        "toolbarEnabled", toolbarEnabled != nil, reason: "Google Maps on iOS has no map toolbar.")
    }
  }

  /// Apple MapKit only; the Google Maps SDK has no native POI detail surface.
  var applePoiDetailPresentation: ApplePoiDetailPresentation?

  var customMapStyle: String? {
    didSet {
      applyCustomMapStyle(to: view)
    }
  }

  /// Apple MapKit only; Google Maps gets `pointsOfInterest` as style rules in `customMapStyle`.
  var applePoiFilter: NativePoiFilter?

  var googleMapId: String? {
    get { _googleMapId }
    set { _googleMapId = newValue }
  }

  var clusteringEnabled: Bool? {
    didSet {
      overlayController.setClusteringEnabled(clusteringEnabled == true)
    }
  }

  var customClusterViews: Bool? {
    didSet {
      overlayController.setCustomClusterViews(customClusterViews == true)
    }
  }

  var onMarkerViewRenderState: ((NativeMarkerViewRenderState) -> Void)? {
    didSet {
      overlayController.onMarkerViewRenderState = onMarkerViewRenderState
    }
  }

  var onCameraMoved: (() -> Void)?

  /// One `GMSProjection` per camera frame, shared by every live marker.
  func makeMarkerProjection() -> MarkerProjection? {
    let projection = view.projection
    return { coordinate in
      projection.point(for: coordinate.toCLLocationCoordinate2D())
    }
  }

  var clusterPressBehavior: ClusterPressBehavior?

  var mapPadding: EdgePadding? {
    didSet {
      // Padding changes the camera that a region fit produces, so drop the
      // skip-cache and let the next same-region apply recompute.
      lastAppliedRegion = nil
      lastAppliedRegionCamera = nil
      applyMapPadding(to: view)
    }
  }

  var markerEnteringAnimation: OverlayEnteringAnimationDescriptor? {
    didSet {
      overlayController.markerEnteringAnimation = markerEnteringAnimation
    }
  }

  var clusterEnteringAnimation: OverlayEnteringAnimationDescriptor? {
    didSet {
      overlayController.clusterEnteringAnimation = clusterEnteringAnimation
    }
  }

  var clusterStyle: ClusterStyleDescriptor? {
    didSet {
      overlayController.setClusterStyle(clusterStyle)
    }
  }

  var onRegionChange: ((Region, RegionChangeDetails) -> Void)?
  var onRegionChangeComplete: ((Region, RegionChangeDetails) -> Void)?
  var onMapReady: (() -> Void)? {
    didSet {
      deliverMapReadyIfPossible()
    }
  }
  var onPress: ((Coordinate) -> Void)?
  var onPoiPress: ((NativePoiPressEvent) -> Void)?
  var onLongPress: ((Coordinate) -> Void)?

  var markers: [MarkerDescriptor]? {
    didSet {
      overlayController.setMarkers(markers)
    }
  }

  var polylines: [PolylineDescriptor]? {
    didSet {
      overlayController.updatePolylines(polylines)
    }
  }

  var polygons: [PolygonDescriptor]? {
    didSet {
      overlayController.updatePolygons(polygons)
    }
  }

  var circles: [CircleDescriptor]? {
    didSet {
      overlayController.updateCircles(circles)
    }
  }

  var onMarkerPress: ((String) -> Void)? {
    didSet { overlayController.onMarkerPress = onMarkerPress }
  }
  var onMarkerDragEnd: ((String, Coordinate) -> Void)? {
    didSet { overlayController.onMarkerDragEnd = onMarkerDragEnd }
  }
  var onPolylinePress: ((String) -> Void)? {
    didSet { overlayController.onPolylinePress = onPolylinePress }
  }
  var onPolygonPress: ((String) -> Void)? {
    didSet { overlayController.onPolygonPress = onPolygonPress }
  }
  var onCirclePress: ((String) -> Void)? {
    didSet { overlayController.onCirclePress = onCirclePress }
  }
  var onClusterPress: (([String], Coordinate) -> Void)? {
    didSet { overlayController.onClusterPress = onClusterPress }
  }

  func fetchCamera() throws -> Promise<Camera> {
    Promise.resolved(withResult: view.camera.toCamera())
  }

  func applyCamera(camera: Camera) throws -> Promise<Void> {
    updateMapCamera(camera, animated: false)
    return Promise.resolved()
  }

  func animateCamera(camera: Camera, duration: TimeInterval) throws -> Promise<Void> {
    let animated = duration > 0
    guard updateMapCamera(camera, animated: animated, duration: duration), animated else {
      return Promise.resolved()
    }

    return trackCameraMove(duration: duration)
  }

  func animateToRegion(region: Region, duration: TimeInterval) throws -> Promise<Void> {
    let animated = duration > 0
    guard applyRegion(region, animated: animated, duration: duration), animated else {
      return Promise.resolved()
    }

    return trackCameraMove(duration: duration)
  }

  func getVisibleRegion() throws -> Promise<VisibleRegion> {
    Promise.resolved(withResult: view.toNitroVisibleRegion())
  }

  func fitToCoordinates(
    coordinates: [Coordinate],
    padding: EdgePadding?,
    animated: Bool?
  ) throws -> Promise<Void> {
    let validCoordinates = coordinates.filter { $0.isValid }
    guard let arc = LongitudeArc.smallest(containing: validCoordinates.map(\.longitude)) else {
      return Promise.resolved()
    }

    // `includingCoordinate` grows the bounds the shorter way round, one point at a
    // time, so taken from west to east the points end up spanning exactly `arc`.
    // In any other order the bounds can come out wider.
    var bounds = GMSCoordinateBounds()
    for coordinate in validCoordinates.sorted(by: {
      arc.offset(of: $0.longitude) < arc.offset(of: $1.longitude)
    }) {
      bounds = bounds.includingCoordinate(coordinate.toCLLocationCoordinate2D())
    }
    let edgePadding = padding?.toUIEdgeInsets() ?? .zero
    let update = GMSCameraUpdate.fit(bounds, with: edgePadding)
    let shouldAnimate = animated ?? true
    applyCameraUpdate(update, animated: shouldAnimate, duration: nil)

    guard shouldAnimate else {
      return Promise.resolved()
    }

    return trackCameraMove(duration: Self.defaultAnimationDuration)
  }

  func pointForCoordinate(coordinate: Coordinate) throws -> Promise<Point> {
    promiseAfterFirstIdle { mapView in
      try MapProjection.point(for: coordinate) { mapView.projection.point(for: $0) }
    }
  }

  func coordinateForPoint(point: Point) throws -> Promise<Coordinate> {
    promiseAfterFirstIdle { mapView in
      try MapProjection.coordinate(at: point) { mapView.projection.coordinate(for: $0) }
    }
  }

  func prepareForRecycle() {
    cameraMoves.settleAll()
    regionChanges.reset()
    isUserGestureMoving = false
    lastLiveMarkerRefreshTime = 0
    lastAppliedRegion = nil
    lastAppliedRegionCamera = nil
    isMapReady = false
    hasDeliveredMapReady = false
    view.delegate = nil
    settleProjectionsAwaitingFirstIdle(with: .failure(Self.releasedBeforeFirstIdleError()))
    onCameraMoved = nil
    onMarkerViewRenderState = nil
    overlayController.reset()
    onRegionChange = nil
    onRegionChangeComplete = nil
    onMapReady = nil
    onPress = nil
    onPoiPress = nil
    onLongPress = nil
    onMarkerPress = nil
    onMarkerDragEnd = nil
    onPolylinePress = nil
    onPolygonPress = nil
    onCirclePress = nil
    onClusterPress = nil
    markers = nil
    polylines = nil
    polygons = nil
    circles = nil
    mapType = .standard
    region = nil
    camera = nil
    scrollEnabled = nil
    zoomEnabled = nil
    rotateEnabled = nil
    pitchEnabled = nil
    showsUserLocation = nil
    followsUserLocation = nil
    showsCompass = nil
    showsScale = nil
    toolbarEnabled = nil
    applePoiDetailPresentation = nil
    customMapStyle = nil
    applePoiFilter = nil
    googleMapId = nil
    clusteringEnabled = nil
    customClusterViews = nil
    clusterPressBehavior = nil
    mapPadding = nil
    markerEnteringAnimation = nil
    clusterEnteringAnimation = nil
    clusterStyle = nil
  }

  /// Frames `region`, and reports whether anything was handed to the Google SDK: nothing
  /// is for an invalid region, or for one the map already shows.
  @discardableResult
  private func applyRegion(
    _ region: Region,
    animated: Bool = false,
    duration: TimeInterval? = nil
  ) -> Bool {
    guard region.isValid else {
      return false
    }

    if let lastAppliedRegion,
       let lastAppliedRegionCamera,
       region.approximatelyEquals(lastAppliedRegion),
       view.camera.approximatelyEquals(lastAppliedRegionCamera) {
      // Same region as last time and the camera has not moved since, so the
      // fit would land on the camera the map already shows.
      return false
    }

    // What the map already shows is exactly what an `onRegionChangeComplete` consumer
    // hands back as the next `region` prop. Fitting it again must not move the camera,
    // or the echo would answer every move with another one.
    guard !view.currentNitroRegion().approximatelyEquals(region) else {
      return false
    }

    // No insets of its own: Google Maps already fits bounds inside the area
    // `GMSMapView.padding` leaves over, so passing `mapPadding` here as well would
    // inset the region twice. `.zero` rather than `fit(_:)`, which pads by 64 pt.
    applyCameraUpdate(
      GMSCameraUpdate.fit(region.toGMSCoordinateBounds(), with: .zero),
      animated: animated,
      duration: duration
    )
    self.lastAppliedRegion = region
    // `moveCamera` updates `camera` synchronously; an animation does not, so
    // there is nothing reliable to remember until it settles.
    lastAppliedRegionCamera = animated ? nil : view.camera
    return true
  }

  /// Moves the camera, and reports whether anything was handed to the Google SDK:
  /// nothing is for an invalid camera, or for the one the map is already at.
  @discardableResult
  private func updateMapCamera(
    _ camera: Camera,
    animated: Bool,
    duration: Double? = nil
  ) -> Bool {
    guard camera.isValid else {
      return false
    }

    let target = camera.toGMSCameraPosition(current: view.camera)
    guard !view.camera.approximatelyEquals(target) else {
      return false
    }

    let update = GMSCameraUpdate.setCamera(target)
    applyCameraUpdate(update, animated: animated, duration: duration)
    return true
  }

  /// `GMSMapView.animate(with:)` takes no completion handler, so an animated move is
  /// settled by `mapView(_:idleAt:)`. Called after the hand-over, as
  /// `CameraMoveTracker` requires.
  private func trackCameraMove(duration: TimeInterval) -> Promise<Void> {
    let promise = Promise<Void>()
    cameraMoves.track(promise, duration: duration)
    return promise
  }

  private func applyCameraUpdate(
    _ update: GMSCameraUpdate,
    animated: Bool,
    duration: Double?
  ) {
    if animated {
      if let duration {
        CATransaction.begin()
        CATransaction.setAnimationDuration(duration)
        view.animate(with: update)
        CATransaction.commit()
      } else {
        view.animate(with: update)
      }
    } else {
      view.moveCamera(update)
    }
  }

  private func refreshVisibleMarkers() {
    overlayController.scheduleViewportRefresh(immediate: true)
  }

  private func refreshVisibleMarkersForInitialRenderIfNeeded() {
    guard !isMapReady else {
      return
    }
    refreshVisibleMarkers()
  }

  private func startGestureMarkerRefresh() {
    isUserGestureMoving = true
    lastLiveMarkerRefreshTime = 0
    refreshGestureMarkersIfNeeded()
  }

  private func refreshGestureMarkersIfNeeded() {
    guard isUserGestureMoving else {
      return
    }

    let now = CACurrentMediaTime()
    guard now - lastLiveMarkerRefreshTime >= Self.liveGestureRefreshInterval else {
      return
    }

    lastLiveMarkerRefreshTime = now
    overlayController.refreshViewportMarkers(
      animateEntering: true,
      animationBudget: Self.liveGestureAnimationBudget
    )
  }

  private func stopGestureMarkerRefresh() {
    isUserGestureMoving = false
    lastLiveMarkerRefreshTime = 0
  }

  private func animateToClusterRegion(_ region: MKCoordinateRegion) {
    // Spelled out: a bare `.none` would compare against `nil`, the default.
    guard clusterPressBehavior != ClusterPressBehavior.none else {
      return
    }

    let bounds = region.toRegion().toGMSCoordinateBounds()
    view.animate(with: GMSCameraUpdate.fit(bounds, withPadding: 72))
  }

  private func notifyMapReadyIfNeeded() {
    isMapReady = true
    settleProjectionsAwaitingFirstIdle(with: .success(view))
    deliverMapReadyIfPossible()
  }

  /// Resolves with what `work` returns once the map has been idle once, and rejects if the
  /// adapter is released before that.
  ///
  /// Until then the SDK can still be showing the camera the map was created with: the `region`
  /// prop's fit and the safe-area padding that shifts the camera both land later, a few hundred
  /// milliseconds after mount. A projection taken in between describes a map that never appears
  /// on screen. MapKit applies both at once, so the Apple adapter converts straight away.
  private func promiseAfterFirstIdle<T>(
    _ work: @escaping (GMSMapView) throws -> T
  ) -> Promise<T> {
    let promise = Promise<T>()
    let settle: (Result<GMSMapView, Error>) -> Void = { mapView in
      do {
        promise.resolve(withResult: try work(mapView.get()))
      } catch {
        promise.reject(withError: error)
      }
    }

    if isMapReady {
      settle(.success(view))
    } else {
      projectionsAwaitingFirstIdle.append(settle)
    }
    return promise
  }

  private func settleProjectionsAwaitingFirstIdle(with mapView: Result<GMSMapView, Error>) {
    let waiting = projectionsAwaitingFirstIdle
    projectionsAwaitingFirstIdle = []
    for settle in waiting {
      settle(mapView)
    }
  }

  private static func releasedBeforeFirstIdleError() -> Error {
    RuntimeError.error(withMessage: "MapView was released before the map was first idle")
  }

  private func deliverMapReadyIfPossible() {
    guard isMapReady, !hasDeliveredMapReady, let onMapReady else {
      return
    }

    hasDeliveredMapReady = true
    onMapReady()
  }

  private func applyGestureSettings(to mapView: GMSMapView) {
    mapView.settings.scrollGestures = scrollEnabled ?? true
    mapView.settings.zoomGestures = zoomEnabled ?? true
    mapView.settings.rotateGestures = rotateEnabled ?? true
    mapView.settings.tiltGestures = pitchEnabled ?? true
  }

  private func applyUserLocationSettings(to mapView: GMSMapView) {
    let shouldShowUserLocation = showsUserLocation ?? false
    let shouldFollowUserLocation = followsUserLocation == true && shouldShowUserLocation

    mapView.isMyLocationEnabled = shouldShowUserLocation
    mapView.settings.myLocationButton = shouldFollowUserLocation

    if shouldFollowUserLocation {
      startFollowingUserLocation(on: mapView)
      animateToCurrentUserLocation(on: mapView)
    } else {
      stopFollowingUserLocation()
    }
  }

  private func startFollowingUserLocation(on mapView: GMSMapView) {
    if followedLocationMapView !== mapView {
      stopFollowingUserLocation()
    }

    guard myLocationObservation == nil else {
      return
    }

    followedLocationMapView = mapView
    myLocationObservation = mapView.observe(\.myLocation, options: [.new]) { [weak self, weak mapView] _, change in
      guard let self,
        self.followsUserLocation == true,
        self.showsUserLocation == true,
        let mapView,
        let location = change.newValue ?? mapView.myLocation
      else {
        return
      }

      self.animateToUserLocation(location, on: mapView)
    }
  }

  private func stopFollowingUserLocation() {
    myLocationObservation?.invalidate()
    myLocationObservation = nil
    followedLocationMapView = nil
  }

  private func animateToCurrentUserLocation(on mapView: GMSMapView) {
    guard let location = mapView.myLocation else {
      return
    }

    animateToUserLocation(location, on: mapView)
  }

  private func animateToUserLocation(_ location: CLLocation, on mapView: GMSMapView) {
    mapView.animate(with: GMSCameraUpdate.setTarget(location.coordinate))
  }

  private func applyControlSettings(to mapView: GMSMapView) {
    mapView.settings.compassButton = showsCompass ?? true
  }

  private func applyMapPadding(to mapView: GMSMapView) {
    mapView.padding = mapPadding?.toUIEdgeInsets() ?? .zero
  }

  private func applyCustomMapStyle(to mapView: GMSMapView) {
    guard let customMapStyle, !customMapStyle.isEmpty else {
      mapView.mapStyle = nil
      return
    }

    mapView.mapStyle = try? GMSMapStyle(jsonString: customMapStyle)
  }
}

extension GoogleMapProviderAdapter: GMSMapViewDelegate {
  func mapView(_ mapView: GMSMapView, willMove gesture: Bool) {
    regionChanges.moveStarted(isGesture: gesture)
    if gesture {
      startGestureMarkerRefresh()
    }
  }

  func mapView(_ mapView: GMSMapView, didChange position: GMSCameraPosition) {
    onCameraMoved?()
    refreshGestureMarkersIfNeeded()
    regionChanges.cameraMoved()
  }

  func mapView(_ mapView: GMSMapView, idleAt position: GMSCameraPosition) {
    onCameraMoved?()
    refreshVisibleMarkers()
    stopGestureMarkerRefresh()
    cameraMoves.settleAll()
    regionChanges.cameraStopped()
    notifyMapReadyIfNeeded()
  }

  func mapView(_ mapView: GMSMapView, didTapAt coordinate: CLLocationCoordinate2D) {
    guard !mapView.touchStartedOnLiveMarker else {
      return
    }
    onPress?(Coordinate(latitude: coordinate.latitude, longitude: coordinate.longitude))
  }

  func mapView(
    _ mapView: GMSMapView,
    didTapPOIWithPlaceID placeID: String,
    name: String,
    location: CLLocationCoordinate2D
  ) {
    guard !mapView.touchStartedOnLiveMarker else {
      return
    }
    onPoiPress?(
      NativePoiPressEvent(
        provider: .google,
        coordinate: Coordinate(latitude: location.latitude, longitude: location.longitude),
        name: name,
        category: nil,
        rawCategory: nil,
        placeId: placeID
      )
    )
  }

  func mapView(_ mapView: GMSMapView, didLongPressAt coordinate: CLLocationCoordinate2D) {
    guard !mapView.touchStartedOnLiveMarker else {
      return
    }
    onLongPress?(Coordinate(latitude: coordinate.latitude, longitude: coordinate.longitude))
  }

  func mapView(_ mapView: GMSMapView, didTap marker: GMSMarker) -> Bool {
    // True also keeps the SDK from selecting the marker under a live one.
    guard !mapView.touchStartedOnLiveMarker else {
      return true
    }
    return overlayController.handleMarkerTap(marker)
  }

  func mapView(_ mapView: GMSMapView, didEndDragging marker: GMSMarker) {
    overlayController.handleMarkerDragEnd(marker)
  }

  func mapView(_ mapView: GMSMapView, didTap overlay: GMSOverlay) {
    guard !mapView.touchStartedOnLiveMarker else {
      return
    }
    overlayController.handleOverlayTap(overlay)
  }

  func mapViewSnapshotReady(_ mapView: GMSMapView) {
    refreshVisibleMarkersForInitialRenderIfNeeded()
    notifyMapReadyIfNeeded()
  }
}
#endif
