package com.margelo.nitro.nitromaps

import android.content.ComponentCallbacks
import android.content.res.Configuration
import android.util.Log
import android.view.View
import androidx.annotation.Keep
import com.facebook.proguard.annotations.DoNotStrip
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.uimanager.ThemedReactContext
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.GoogleMapOptions
import com.google.android.gms.maps.MapView
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.MapStyleOptions
import com.margelo.nitro.core.Promise

private const val MAP_RELEASED_BEFORE_LAYOUT_MESSAGE = "MapView was released before it was laid out"

private const val INVALID_COORDINATE_MESSAGE =
  "Coordinate rejected: latitude and longitude must be finite and within ±90 / ±180"

private const val INVALID_POINT_MESSAGE = "Point rejected: x and y must be finite"

private const val NO_COORDINATE_AT_POINT_MESSAGE =
  "No coordinate at that point: the map shows no ground there, such as above the horizon of a steeply tilted map"

@Keep
@DoNotStrip
class GoogleMapProviderAdapter(
  private val context: ThemedReactContext,
  initialGoogleMapId: String?,
) : MapProviderAdapter,
  LifecycleEventListener {
  private var googleMap: GoogleMap? = null
  private val regionChanges =
    RegionChangeTracker(
      position = { googleMap?.cameraPosition },
      region = { currentRegion() },
      onBegin = { region, details -> onRegionChange?.invoke(region, details) },
      onComplete = { region, details -> onRegionChangeComplete?.invoke(region, details) },
    )
  private var hasFiredMapReady = false
  private val overlayController = MapOverlayController(context)
  private val locationSource = FusedLocationSource(context)
  private val unsupportedProps = UnsupportedPropWarnings(enabled = context.isDebuggable)
  private val density: Float = context.resources.displayMetrics.density
  private val deferredMap = DeferredGoogleMap()
  private val cameraAnimations = CameraAnimations()
  private var lastAppliedRegion: Region? = null
  private var lastAppliedRegionCamera: CameraPosition? = null

  private val googleMapIdAtCreation: String? = normalizeGoogleMapId(initialGoogleMapId)

  override val view: MapView =
    MapView(
      context,
      GoogleMapOptions().apply {
        googleMapIdAtCreation?.let { mapId ->
          mapId(mapId)
        }
      },
    )

  private val lifecycle = MapViewLifecycleOwner(view)
  private val deferredLayout = DeferredLayout(view)

  private var isAttachedToWindow = false

  /** React only mounts views while the host runs; [onHostPause] corrects this. */
  private var isHostResumed = true

  private val attachStateListener =
    object : View.OnAttachStateChangeListener {
      override fun onViewAttachedToWindow(v: View) {
        isAttachedToWindow = true
        syncLifecycleState()
      }

      override fun onViewDetachedFromWindow(v: View) {
        isAttachedToWindow = false
        syncLifecycleState()
      }
    }

  private val memoryCallbacks =
    object : ComponentCallbacks {
      override fun onConfigurationChanged(newConfig: Configuration) = Unit

      override fun onLowMemory() {
        lifecycle.onLowMemory()
      }
    }

  init {
    context.addLifecycleEventListener(this)
    context.registerComponentCallbacks(memoryCallbacks)
    view.addOnAttachStateChangeListener(attachStateListener)

    view.getMapAsync { map ->
      googleMap = map
      configureMap(map)
      onCameraMoved?.invoke()
    }

    installViewportSizeListener(view)
  }

  private var _mapType = MapType.STANDARD
  override var mapType: MapType
    get() = _mapType
    set(value) {
      _mapType = value
      googleMap?.mapType = value.toGoogleMapType()
    }

  private var _region: Region? = null
  override var region: Region?
    get() = _region
    set(value) {
      _region = value
      if (value != null && !regionChanges.isGesture && _camera == null) {
        applyRegion(value)
      }
    }

  private var _camera: Camera? = null
  override var camera: Camera?
    get() = _camera
    set(value) {
      _camera = value
      if (value != null && !regionChanges.isGesture) {
        applyCameraProp(value)
      }
    }

  override var scrollEnabled: Boolean? = true
    set(value) {
      field = value
      applyUiSettings()
    }

  override var zoomEnabled: Boolean? = true
    set(value) {
      field = value
      applyUiSettings()
    }

  override var rotateEnabled: Boolean? = true
    set(value) {
      field = value
      applyUiSettings()
    }

  override var pitchEnabled: Boolean? = true
    set(value) {
      field = value
      applyUiSettings()
    }

  private var _showsUserLocation: Boolean? = null
  override var showsUserLocation: Boolean?
    get() = _showsUserLocation
    set(value) {
      _showsUserLocation = value
      applyUserLocationSettings()
    }

  private var _followsUserLocation: Boolean? = null
  override var followsUserLocation: Boolean?
    get() = _followsUserLocation
    set(value) {
      _followsUserLocation = value
      unsupportedProps.onSet(
        "followsUserLocation",
        value,
        "Google Maps on Android has no follow mode. Call animateCamera from a location listener instead.",
      )
    }

  private var _showsCompass: Boolean? = null
  override var showsCompass: Boolean?
    get() = _showsCompass
    set(value) {
      _showsCompass = value
      applyUiSettings()
    }

  private var _showsScale: Boolean? = null
  override var showsScale: Boolean?
    get() = _showsScale
    set(value) {
      _showsScale = value
      unsupportedProps.onSet("showsScale", value, "the Google Maps SDK has no scale control.")
    }

  private var _toolbarEnabled: Boolean? = null
  override var toolbarEnabled: Boolean?
    get() = _toolbarEnabled
    set(value) {
      _toolbarEnabled = value
      applyUiSettings()
    }

  private var _customMapStyle: String? = null
  override var customMapStyle: String?
    get() = _customMapStyle
    set(value) {
      _customMapStyle = value
      applyCustomMapStyle()
    }

  override var googleMapId: String?
    get() = googleMapIdAtCreation
    set(value) {
      check(normalizeGoogleMapId(value) == googleMapIdAtCreation) {
        "googleMapId is applied when the Google MapView is created. Recreate the adapter to change it."
      }
    }

  override var onCameraMoved: (() -> Unit)? = null

  /** One `Projection` per camera frame, shared by every live marker. */
  override fun makeMarkerProjection(): MarkerProjection? {
    val projection = googleMap?.projection ?: return null
    return { coordinate -> projection.toScreenLocation(LatLng(coordinate.latitude, coordinate.longitude)) }
  }

  override var customClusterViews: Boolean? = null
    set(value) {
      field = value
      overlayController.setCustomClusterViews(value == true)
    }

  override var onMarkerViewRenderState: ((NativeMarkerViewRenderState) -> Unit)? = null
    set(value) {
      field = value
      overlayController.onMarkerViewRenderState = value
    }

  private var _clusteringEnabled: Boolean? = null
  override var clusteringEnabled: Boolean?
    get() = _clusteringEnabled
    set(value) {
      _clusteringEnabled = value
      updateOverlayViewportSize()
      overlayController.setClusteringEnabled(value == true)
      googleMap?.let { map ->
        if (value == true) {
          map.setOnMarkerClickListener { marker ->
            overlayController.onMarkerClick(marker)
          }
        } else {
          map.setOnMarkerClickListener { marker ->
            val id = marker.tag as? String
            if (id != null) {
              onMarkerPress?.invoke(id)
            }
            false
          }
        }
      }
      // Without a map the markers are parked, not drawn, so they must not be redelivered.
      if (googleMap != null) {
        overlayController.setMarkers(_markers)
      }
    }

  private var _mapPadding: EdgePadding? = null
  override var mapPadding: EdgePadding?
    get() = _mapPadding
    set(value) {
      // Padding changes the camera that a region fit produces, so drop the
      // skip-cache and let the next same-region apply recompute.
      if (value != _mapPadding) {
        lastAppliedRegion = null
        lastAppliedRegionCamera = null
      }
      _mapPadding = value
      applyMapPadding()
    }

  private var _markerEnteringAnimation: OverlayEnteringAnimationDescriptor? = null
  override var markerEnteringAnimation: OverlayEnteringAnimationDescriptor?
    get() = _markerEnteringAnimation
    set(value) {
      _markerEnteringAnimation = value
      overlayController.markerEnteringAnimation = value
    }

  override var clusterPressBehavior: ClusterPressBehavior?
    get() = overlayController.clusterPressBehavior
    set(value) {
      overlayController.clusterPressBehavior = value
    }

  private var _clusterEnteringAnimation: OverlayEnteringAnimationDescriptor? = null
  override var clusterEnteringAnimation: OverlayEnteringAnimationDescriptor?
    get() = _clusterEnteringAnimation
    set(value) {
      _clusterEnteringAnimation = value
      overlayController.clusterEnteringAnimation = value
    }

  private var _clusterStyle: ClusterStyleDescriptor? = null
  override var clusterStyle: ClusterStyleDescriptor?
    get() = _clusterStyle
    set(value) {
      _clusterStyle = value
      overlayController.setClusterStyle(value)
    }

  override var onRegionChange: ((region: Region, details: RegionChangeDetails) -> Unit)? = null
  override var onRegionChangeComplete: ((region: Region, details: RegionChangeDetails) -> Unit)? = null
  override var onMapReady: (() -> Unit)? = null
  override var onPress: ((coordinate: Coordinate) -> Unit)? = null
  override var onPoiPress: ((event: NativePoiPressEvent) -> Unit)? = null
  override var onLongPress: ((coordinate: Coordinate) -> Unit)? = null

  private var _markers: Array<MarkerDescriptor>? = null
  override var markers: Array<MarkerDescriptor>?
    get() = _markers
    set(value) {
      _markers = value
      if (googleMap != null) {
        updateOverlayViewportSize()
        overlayController.setMarkers(value)
      }
    }

  private var _polylines: Array<PolylineDescriptor>? = null
  override var polylines: Array<PolylineDescriptor>?
    get() = _polylines
    set(value) {
      _polylines = value
      if (googleMap != null) {
        overlayController.updatePolylines(value)
      }
    }

  private var _polygons: Array<PolygonDescriptor>? = null
  override var polygons: Array<PolygonDescriptor>?
    get() = _polygons
    set(value) {
      _polygons = value
      if (googleMap != null) {
        overlayController.updatePolygons(value)
      }
    }

  private var _circles: Array<CircleDescriptor>? = null
  override var circles: Array<CircleDescriptor>?
    get() = _circles
    set(value) {
      _circles = value
      if (googleMap != null) {
        overlayController.updateCircles(value)
      }
    }

  override var onMarkerPress: ((id: String) -> Unit)? = null
    set(value) {
      field = value
      syncMarkerPressHandlers()
    }

  override var onMarkerDragEnd: ((id: String, coordinate: Coordinate) -> Unit)? = null
  override var onPolylinePress: ((id: String) -> Unit)? = null
  override var onPolygonPress: ((id: String) -> Unit)? = null
  override var onCirclePress: ((id: String) -> Unit)? = null

  override var onClusterPress: ((markerIds: Array<String>, coordinate: Coordinate) -> Unit)? = null
    set(value) {
      field = value
      syncMarkerPressHandlers()
    }

  override fun fetchCamera(): Promise<Camera> = deferredMap.promise { map -> map.cameraPosition.toCamera() }

  override fun applyCamera(camera: Camera): Promise<Unit> =
    deferredMap.promise { map ->
      updateMapCamera(map, camera, animated = false)
    }

  override fun animateCamera(
    camera: Camera,
    duration: Double?,
  ): Promise<Unit> {
    val durationMs = cameraAnimationDurationMs(duration)
    return deferredMap.promiseCompletion { map, complete ->
      updateMapCamera(map, camera, animated = true, durationMs = durationMs) {
        complete(Result.success(Unit))
      }
    }
  }

  override fun animateToRegion(
    region: Region,
    duration: Double?,
  ): Promise<Unit> {
    // Skipped like an invalid `region` prop: `LatLngBounds` throws for a span that is not positive.
    if (!region.isValid()) {
      Log.w(NITRO_MAPS_LOG_TAG, "Ignored an invalid region: $region.")
      return Promise.resolved(Unit)
    }

    val durationMs = cameraAnimationDurationMs(duration)
    // Waits for the first layout pass, as `fitToCoordinates` does, and so does the promise.
    return promiseMoveWhenLaidOut { map, onEnd -> fitCamera(map, region, durationMs, onEnd) }
  }

  override fun getVisibleRegion(): Promise<VisibleRegion> = deferredMap.promise { map -> map.projection.toNitroVisibleRegion() }

  override fun fitToCoordinates(
    coordinates: Array<Coordinate>,
    padding: EdgePadding?,
    animated: Boolean?,
  ): Promise<Unit> {
    // Filtered up front: `LatLngBounds` throws on a coordinate outside the world,
    // and a skipped one deserves a warning rather than a rejected promise.
    val validCoordinates = coordinates.filter { it.isValid() }
    val skipped = coordinates.size - validCoordinates.size
    if (skipped > 0) {
      Log.w(NITRO_MAPS_LOG_TAG, "fitToCoordinates skipped $skipped coordinate(s) outside the world.")
    }
    val bounds =
      smallestBounds(validCoordinates.map { LatLng(it.latitude, it.longitude) })
        ?: return Promise.resolved(Unit)

    // `newLatLngBounds` throws on a map that has no size yet, so the camera update
    // waits for the first layout pass -- and so does the promise.
    return promiseMoveWhenLaidOut { map, onEnd ->
      // Converting the insets needs the size the map was laid out with.
      val target =
        bounds.expandedForEdgePadding(
          padding?.toPixels(density),
          _mapPadding?.toPixels(density),
          view.width,
          view.height,
        ) ?: bounds
      val update = CameraUpdateFactory.newLatLngBounds(target, 0)
      if (animated ?: true) {
        map.animateCamera(update, cameraAnimations.callback(onEnd))
      } else {
        map.moveCamera(update)
        onEnd()
      }
    }
  }

  override fun pointForCoordinate(coordinate: Coordinate): Promise<Point> {
    // `LatLng` would clamp the latitude and wrap the longitude, and answer for somewhere
    // else. The JS side rejects the same coordinate before a call is queued; this is the
    // backstop for a `hybridRef` call.
    if (!coordinate.isValid()) {
      return Promise.rejected(IllegalArgumentException(INVALID_COORDINATE_MESSAGE))
    }

    return promiseWhenLaidOut { map -> map.projection.pointFor(coordinate, density) }
  }

  override fun coordinateForPoint(point: Point): Promise<Coordinate> {
    if (!point.isValid()) {
      return Promise.rejected(IllegalArgumentException(INVALID_POINT_MESSAGE))
    }

    return promiseWhenLaidOut { map ->
      map.projection.coordinateAt(point, density) ?: throw IllegalStateException(NO_COORDINATE_AT_POINT_MESSAGE)
    }
  }

  override fun onHostResume() {
    isHostResumed = true
    syncLifecycleState()
    // Picks up a location permission granted while the host was paused - the system
    // permission dialog pauses it.
    applyUserLocationSettings()
    locationSource.refreshPriority()
  }

  override fun onHostPause() {
    isHostResumed = false
    syncLifecycleState()
  }

  override fun onHostDestroy() {
    destroyMapView()
  }

  /**
   * Brings the map to the state implied by whether it is on screen and whether the
   * host is in the foreground. Leaving the window stops the map, never destroys it.
   */
  private fun syncLifecycleState() {
    val target =
      when {
        !isAttachedToWindow -> MapViewLifecycleState.CREATED
        isHostResumed -> MapViewLifecycleState.RESUMED
        else -> MapViewLifecycleState.STARTED
      }

    lifecycle.moveTo(target)
  }

  private fun configureMap(map: GoogleMap) {
    map.mapType = _mapType.toGoogleMapType()
    applyUiSettings(map)
    map.setLocationSource(locationSource)
    applyUserLocationSettings(map)
    applyMapPadding(map)
    applyCustomMapStyle(map)
    overlayController.setGoogleMap(map)
    updateOverlayViewportSize()
    overlayController.setClusteringEnabled(_clusteringEnabled == true)
    syncMarkerPressHandlers()

    map.setOnCameraMoveStartedListener { reason ->
      regionChanges.moveStarted(
        isGesture = reason == GoogleMap.OnCameraMoveStartedListener.REASON_GESTURE,
      )
    }
    map.setOnCameraMoveListener {
      onCameraMoved?.invoke()
      overlayController.onCameraMove()
      regionChanges.cameraMoved()
    }
    map.setOnCameraIdleListener {
      onCameraMoved?.invoke()
      overlayController.onCameraIdle()
      regionChanges.cameraStopped()
    }
    map.setOnMapClickListener { latLng ->
      onPress?.invoke(latLng.toCoordinate())
    }
    map.setOnPoiClickListener { poi ->
      onPoiPress?.invoke(
        NativePoiPressEvent(
          provider = MapProvider.GOOGLE,
          coordinate = poi.latLng.toCoordinate(),
          name = poi.name,
          category = null,
          rawCategory = null,
          placeId = poi.placeId,
        ),
      )
    }
    map.setOnMapLongClickListener { latLng ->
      onLongPress?.invoke(latLng.toCoordinate())
    }
    map.setOnMapLoadedCallback {
      notifyMapReadyIfNeeded()
    }
    if (_clusteringEnabled != true) {
      map.setOnMarkerClickListener { marker ->
        val id = marker.tag as? String
        if (id != null) {
          onMarkerPress?.invoke(id)
        }
        false
      }
    } else {
      map.setOnMarkerClickListener { marker ->
        overlayController.onMarkerClick(marker)
      }
    }
    map.setOnMarkerDragListener(
      object : GoogleMap.OnMarkerDragListener {
        override fun onMarkerDragStart(marker: com.google.android.gms.maps.model.Marker) = Unit

        override fun onMarkerDrag(marker: com.google.android.gms.maps.model.Marker) = Unit

        override fun onMarkerDragEnd(marker: com.google.android.gms.maps.model.Marker) {
          val id = marker.tag as? String ?: return
          onMarkerDragEnd?.invoke(
            id,
            Coordinate(
              latitude = marker.position.latitude,
              longitude = marker.position.longitude,
            ),
          )
        }
      },
    )
    map.setOnPolylineClickListener { polyline ->
      val id = polyline.tag as? String
      if (id != null) {
        onPolylinePress?.invoke(id)
      }
    }
    map.setOnPolygonClickListener { polygon ->
      val id = polygon.tag as? String
      if (id != null) {
        onPolygonPress?.invoke(id)
      }
    }
    map.setOnCircleClickListener { circle ->
      val id = circle.tag as? String
      if (id != null) {
        onCirclePress?.invoke(id)
      }
    }

    // Overlay setters already stash values in _markers/_polylines/_polygons/_circles
    // before the map exists, so a second pending* copy was always redundant.
    overlayController.setMarkers(_markers)
    overlayController.updatePolylines(_polylines)
    overlayController.updatePolygons(_polygons)
    overlayController.updateCircles(_circles)

    _region?.let { region ->
      if (_camera == null) {
        applyRegion(region)
      }
    }
    _camera?.let { camera -> updateMapCamera(map, camera, animated = false) }

    // Last, so an imperative call made while the map was still loading wins over
    // the `region`/`camera` props it was issued after.
    deferredMap.attach(map)
  }

  private fun applyCameraProp(camera: Camera) {
    runOnMain {
      val map = googleMap ?: return@runOnMain
      updateMapCamera(map, camera, animated = false)
    }
  }

  private fun syncMarkerPressHandlers() {
    overlayController.setMarkerPressHandlers(
      onMarkerPress = onMarkerPress,
      onClusterPress =
        onClusterPress?.let { callback ->
          { ids, coordinate -> callback(ids.toTypedArray(), coordinate) }
        },
    )
  }

  private fun applyUiSettings(map: GoogleMap? = googleMap) {
    map?.uiSettings?.apply {
      isScrollGesturesEnabled = scrollEnabled ?: true
      isZoomGesturesEnabled = zoomEnabled ?: true
      isRotateGesturesEnabled = rotateEnabled ?: true
      isTiltGesturesEnabled = pitchEnabled ?: true
      isCompassEnabled = _showsCompass ?: true
      isMapToolbarEnabled = _toolbarEnabled ?: true
    }
  }

  private fun applyUserLocationSettings(map: GoogleMap? = googleMap) {
    val enabled = _showsUserLocation == true
    if (!enabled) {
      map?.isMyLocationEnabled = false
      return
    }

    if (context.hasFineLocationPermission || context.hasCoarseLocationPermission) {
      map?.isMyLocationEnabled = true
    }
  }

  private fun applyMapPadding(map: GoogleMap? = googleMap) {
    val padding = _mapPadding?.toPixels(density)
    if (padding == null) {
      map?.setPadding(0, 0, 0, 0)
      return
    }

    map?.setPadding(padding.left, padding.top, padding.right, padding.bottom)
  }

  private fun applyCustomMapStyle(map: GoogleMap? = googleMap) {
    val styleJson = _customMapStyle
    if (styleJson.isNullOrEmpty()) {
      map?.setMapStyle(null)
      return
    }

    map?.setMapStyle(MapStyleOptions(styleJson))
  }

  private fun applyRegion(region: Region) {
    if (!region.isValid()) {
      Log.w(NITRO_MAPS_LOG_TAG, "Ignored an invalid region: $region.")
      return
    }

    runOnMain {
      val map = googleMap ?: return@runOnMain
      runWhenMapViewLaidOut { fitCamera(map, region, durationMs = 0) }
    }
  }

  /**
   * Frames [region], animating over [durationMs] when it is positive and jumping there
   * otherwise: `animateCamera` throws for a duration that is not. Calls [onEnd] once the
   * camera has stopped - straight away when nothing had to move. Needs a laid-out map
   * view, since `newLatLngBounds` throws on one without a size.
   */
  private fun fitCamera(
    map: GoogleMap,
    region: Region,
    durationMs: Int,
    onEnd: () -> Unit = {},
  ) {
    val lastRegion = lastAppliedRegion
    val lastCamera = lastAppliedRegionCamera
    if (
      lastRegion != null &&
      lastCamera != null &&
      region.approximatelyEquals(lastRegion) &&
      map.cameraPosition.approximatelyEquals(lastCamera)
    ) {
      // Same region as last time and the camera has not moved since, so the
      // fit would land on the camera the map already shows.
      onEnd()
      return
    }

    // What the map already shows is exactly what an `onRegionChangeComplete` consumer
    // hands back as the next `region` prop. Fitting it again must not move the camera,
    // or the echo would answer every move with another one.
    if (currentRegion().approximatelyEquals(region)) {
      onEnd()
      return
    }

    // No padding argument: Google Maps already fits bounds inside the region `setPadding`
    // leaves over, so passing `mapPadding` here as well would inset the region twice.
    val update = CameraUpdateFactory.newLatLngBounds(region.toLatLngBounds(), 0)
    if (durationMs > 0) {
      map.animateCamera(update, durationMs, cameraAnimations.callback(onEnd))
      // The camera settles later; there is nothing reliable to remember yet.
      lastAppliedRegionCamera = null
    } else {
      map.moveCamera(update)
      lastAppliedRegionCamera = map.cameraPosition
      onEnd()
    }
    lastAppliedRegion = region
  }

  /**
   * Moves the camera to [camera], and calls [onEnd] once it has stopped: straight away
   * after a jump, or when nothing had to move, and otherwise when the animation finishes
   * or is cut short.
   */
  private fun updateMapCamera(
    map: GoogleMap,
    camera: Camera,
    animated: Boolean,
    durationMs: Int = 0,
    onEnd: () -> Unit = {},
  ) {
    // Every camera path ends here - the `camera` prop, its replay in `configureMap`, and
    // `applyCamera`/`animateCamera` - so this one check covers them all. An invalid camera is
    // skipped rather than thrown: the prop path has no promise to reject, so a throw out of
    // `CameraPosition` would surface as an uncaught main-thread exception. For the two
    // imperative calls it is only a backstop: `MapViewRef` rejects an invalid camera in JS
    // before the call is queued.
    if (!camera.isValid()) {
      Log.w(NITRO_MAPS_LOG_TAG, "Ignored an invalid camera: $camera.")
      onEnd()
      return
    }

    val target = camera.toCameraPosition(map.cameraPosition)
    if (map.cameraPosition.approximatelyEquals(target)) {
      onEnd()
      return
    }

    val update = CameraUpdateFactory.newCameraPosition(target)
    // A duration under a millisecond jumps, as it does on iOS: the timed `animateCamera` throws
    // for it, and the untimed one would animate for the SDK's own default duration.
    if (!animated || durationMs <= 0) {
      map.moveCamera(update)
      onEnd()
      return
    }

    map.animateCamera(update, durationMs, cameraAnimations.callback(onEnd))
  }

  private fun installViewportSizeListener(mapView: MapView) {
    val syncViewportSize = {
      if (mapView.width > 0 && mapView.height > 0) {
        overlayController.setViewportSize(mapView.width, mapView.height)
      }
    }

    mapView.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ ->
      syncViewportSize()
    }
    runWhenMapViewLaidOut(block = syncViewportSize)
  }

  /**
   * Resolves with what [block] returns once the map exists and its view has been laid
   * out, and rejects if the view is released before that layout pass comes.
   *
   * Before the pass the map has no size, and the `region` prop - applied in that same
   * pass - has not moved the camera yet, so neither a camera fit nor a projection taken
   * earlier would match the map that ends up on screen.
   */
  private fun <T> promiseWhenLaidOut(block: (GoogleMap) -> T): Promise<T> =
    deferredMap.promiseCompletion { map, complete ->
      runWhenMapViewLaidOut(
        onCancel = {
          complete(Result.failure(IllegalStateException(MAP_RELEASED_BEFORE_LAYOUT_MESSAGE)))
        },
      ) {
        complete(runCatching { block(map) })
      }
    }

  /**
   * Like [promiseWhenLaidOut], for a camera move that ends in a later SDK callback: the
   * promise settles when [block] calls the `onEnd` it is handed, not when it returns.
   */
  private fun promiseMoveWhenLaidOut(block: (GoogleMap, onEnd: () -> Unit) -> Unit): Promise<Unit> =
    deferredMap.promiseCompletion { map, complete ->
      runWhenMapViewLaidOut(
        onCancel = {
          complete(Result.failure(IllegalStateException(MAP_RELEASED_BEFORE_LAYOUT_MESSAGE)))
        },
      ) {
        runCatching { block(map) { complete(Result.success(Unit)) } }
          .onFailure { error -> complete(Result.failure(error)) }
      }
    }

  /**
   * Runs [block] once the map view has a size - see [DeferredLayout]. [onCancel] runs
   * instead if the map is destroyed before that.
   */
  private fun runWhenMapViewLaidOut(
    onCancel: () -> Unit = {},
    block: () -> Unit,
  ) {
    deferredLayout.run(onCancel) {
      updateOverlayViewportSize()
      block()
    }
  }

  private fun updateOverlayViewportSize() {
    overlayController.setViewportSize(view.width, view.height)
  }

  private fun currentRegion(): Region {
    val bounds = googleMap?.projection?.visibleRegion?.latLngBounds
    if (bounds != null) {
      return bounds.toRegion()
    }

    return _region ?: Region(
      latitude = 0.0,
      longitude = 0.0,
      latitudeDelta = 0.0,
      longitudeDelta = 0.0,
    )
  }

  private fun notifyMapReadyIfNeeded() {
    if (hasFiredMapReady) {
      return
    }

    hasFiredMapReady = true
    onMapReady?.invoke()
  }

  override fun release() {
    // Drop the JS callbacks first: a map event still in flight must not reach a
    // view that is already gone.
    onCameraMoved = null
    onMarkerViewRenderState = null
    onRegionChange = null
    onRegionChangeComplete = null
    onMapReady = null
    onPress = null
    onPoiPress = null
    onLongPress = null
    onMarkerPress = null
    onMarkerDragEnd = null
    onPolylinePress = null
    onPolygonPress = null
    onCirclePress = null
    onClusterPress = null

    overlayController.clear()
    destroyMapView()
  }

  /**
   * Tears the map down for good. Both call sites discard the adapter afterwards;
   * detaching from the window deliberately does not come here.
   */
  private fun destroyMapView() {
    deferredMap.release()
    deferredLayout.release()
    // A call that never reached the SDK rejects above. An animation already under way
    // ends here instead, like any other move cut short, and resolves.
    cameraAnimations.release()

    if (lifecycle.isDestroyed) {
      return
    }

    context.removeLifecycleEventListener(this)
    context.unregisterComponentCallbacks(memoryCallbacks)
    view.removeOnAttachStateChangeListener(attachStateListener)
    lifecycle.moveTo(MapViewLifecycleState.DESTROYED)
    googleMap = null
  }
}

private fun normalizeGoogleMapId(value: String?): String? = value?.trim()?.takeIf { it.isNotEmpty() }
