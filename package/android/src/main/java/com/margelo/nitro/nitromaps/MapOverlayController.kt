package com.margelo.nitro.nitromaps

import android.animation.Animator
import android.animation.AnimatorListenerAdapter
import android.animation.ValueAnimator
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import com.facebook.react.uimanager.ThemedReactContext
import com.google.android.gms.maps.CameraUpdateFactory
import com.google.android.gms.maps.GoogleMap
import com.google.android.gms.maps.model.Circle
import com.google.android.gms.maps.model.LatLng
import com.google.android.gms.maps.model.LatLngBounds
import com.google.android.gms.maps.model.Marker
import com.google.android.gms.maps.model.MarkerOptions
import com.google.android.gms.maps.model.Polygon
import com.google.android.gms.maps.model.Polyline
import java.util.concurrent.Executors

/** Reconciles overlay descriptors with Google Maps overlay objects. */
internal class MapOverlayController(
  private val context: ThemedReactContext,
) {
  private var googleMap: GoogleMap? = null
  private val markers = HashMap<String, Marker>()
  private val mainHandler = Handler(Looper.getMainLooper())
  private val density: Float = context.resources.displayMetrics.density
  private val markerIconFactory = MarkerIconFactory(context, density) { markers }
  private val markerVersions = HashMap<String, Long>()
  private val markerViews = MarkerViewRenderRegistry()
  private val clusterByKey = HashMap<String, ClusterElement.Cluster>()
  private val polylines = LinkedHashMap<String, Polyline>()
  private val polygons = LinkedHashMap<String, Polygon>()
  private val circles = LinkedHashMap<String, Circle>()
  private val polylineVersions = HashMap<String, ShapeRenderVersion>()
  private val polygonVersions = HashMap<String, ShapeRenderVersion>()
  private val circleVersions = HashMap<String, ShapeRenderVersion>()
  private val markerEnterAnimators = HashMap<String, Animator>()
  private val renderState =
    MarkerRenderState { descriptor ->
      Log.w(NITRO_MAPS_LOG_TAG, "Skipped marker \"${descriptor.id}\": it cannot be drawn.")
    }
  private var onMarkerPress: ((String) -> Unit)? = null
  private var onClusterPress: ((List<String>, Coordinate) -> Unit)? = null
  private var spatialIndex: MarkerSpatialIndex? = null
  /** Invalidates in-flight refresh results (viewport diffs). */
  private var refreshGeneration: Int = 0

  /**
   * Invalidates in-flight index builds. Kept apart from [refreshGeneration] so
   * a burst of refreshes during a gesture cannot keep discarding the index
   * build for a dataset that has not changed.
   */
  private var datasetGeneration: Int = 0
  private val refreshInbox = RefreshInbox()

  /**
   * One per dataset, made in [advanceDatasetGeneration]. A refresh carries the one current when it
   * was asked for, so a task left over from a replaced dataset or compute thread can only fill a
   * lookup nothing else holds.
   */
  private var keyLookup = MarkerKeyLookup()
  private var viewWidthPx: Int = 0
  private var viewHeightPx: Int = 0
  private var idleRefreshRunnable: Runnable? = null
  private var liveRefreshRunnable: Runnable? = null
  private var lastLiveRefreshMs: Long = 0L
  private var computeExecutor = Executors.newSingleThreadExecutor()
  private val iconFactory =
    ClusterIconFactory(density, markerIconFactory).apply {
      onChange = { refreshClusterIcons() }
    }

  var markerEnteringAnimation: OverlayEnteringAnimationDescriptor? = null
  var clusterEnteringAnimation: OverlayEnteringAnimationDescriptor? = null
  var clusterPressBehavior: ClusterPressBehavior? = null

  fun setGoogleMap(map: GoogleMap?) {
    googleMap = map
    if (map == null) {
      renderState.detachMap()
      clear()
      return
    }

    // A fresh map needs a fresh index.
    spatialIndex = null
    if (renderState.attachMap()) {
      reapplyMarkers()
    }
  }

  /** Updates the cached map viewport size used to size the clustering grid. */
  fun setViewportSize(
    widthPx: Int,
    heightPx: Int,
  ) {
    if (viewWidthPx == widthPx && viewHeightPx == heightPx) {
      return
    }

    viewWidthPx = widthPx
    viewHeightPx = heightPx
    if (widthPx > 0 && heightPx > 0 && renderState.usesViewportPipeline) {
      refreshViewportMarkers()
    }
  }

  fun setClusterStyle(style: ClusterStyleDescriptor?) {
    iconFactory.setStyle(style)
  }

  /** Redraws the clusters on the map in place. */
  private fun refreshClusterIcons() {
    for ((key, cluster) in clusterByKey) {
      markers[key]?.setIcon(iconFactory.icon(cluster.count))
    }
  }

  fun setClusteringEnabled(enabled: Boolean) {
    iconFactory.clusteringEnabled = enabled
    if (renderState.setClusteringEnabled(enabled)) {
      reapplyMarkers()
    }
  }

  var onMarkerViewRenderState: ((NativeMarkerViewRenderState) -> Unit)?
    get() = markerViews.onChange
    set(value) {
      markerViews.onChange = value
    }

  /**
   * Switching who draws clusters redraws every marker: a cluster on screen belongs to the SDK or to
   * JS, and the diff cannot move it between them.
   */
  fun setCustomClusterViews(enabled: Boolean) {
    if (!markerViews.setCustomClusters(enabled)) {
      return
    }
    removeAllMarkers()
    reapplyMarkers()
  }

  private fun removeAllMarkers() {
    markerEnterAnimators.values.toSet().forEach { it.cancel() }
    markerEnterAnimators.clear()
    markers.values.forEach { it.remove() }
    markers.clear()
    markerVersions.clear()
    clusterByKey.clear()
    markerViews.reset()
  }

  /** What the pipeline diffs against: the SDK markers and the live hosts. */
  private fun displayedVersions(): HashMap<String, Long> = HashMap(markerViews.displayedVersions(markerVersions))

  fun setMarkerPressHandlers(
    onMarkerPress: ((String) -> Unit)?,
    onClusterPress: ((List<String>, Coordinate) -> Unit)?,
  ) {
    this.onMarkerPress = onMarkerPress
    this.onClusterPress = onClusterPress
  }

  fun clear() {
    markerViews.reset()
    markerEnterAnimators.values.toSet().forEach { it.cancel() }
    cancelIdleRefresh()
    cancelLiveRefresh()
    markerEnterAnimators.clear()
    markers.values.forEach { it.remove() }
    polylines.values.forEach { it.remove() }
    polygons.values.forEach { it.remove() }
    circles.values.forEach { it.remove() }
    markers.clear()
    markerVersions.clear()
    clusterByKey.clear()
    polylines.clear()
    polygons.clear()
    circles.clear()
    polylineVersions.clear()
    polygonVersions.clear()
    circleVersions.clear()
    renderState.reset()
    spatialIndex = null
    refreshGeneration += 1
    advanceDatasetGeneration()
    // Queued work would only be discarded by the generation checks, so drop it -
    // and with it the inbox slot a dropped refresh task would have released.
    refreshInbox.discardPending()
    computeExecutor.shutdownNow()
    computeExecutor = Executors.newSingleThreadExecutor()
  }

  fun setMarkers(descriptors: Array<MarkerDescriptor>?) {
    if (!renderState.setMarkers(descriptors)) {
      return
    }

    spatialIndex = null
    advanceDatasetGeneration()
    reapplyMarkers()
  }

  private fun reapplyMarkers() {
    googleMap ?: return
    if (renderState.usesViewportPipeline) {
      rebuildIndexAndRefresh()
    } else {
      applyMarkersSync(renderState.descriptors)
    }
  }

  fun refreshViewportMarkers(
    animateEntering: Boolean = true,
    maxAnimatedMarkers: Int = MAX_ANIMATED_MARKERS_PER_DIFF,
  ) {
    val map = googleMap ?: return
    val index = spatialIndex ?: return
    if (!renderState.usesViewportPipeline) {
      return
    }
    if (viewWidthPx <= 0 || viewHeightPx <= 0) {
      return
    }

    val bounds = map.projection.visibleRegion.latLngBounds
    refreshGeneration += 1
    val request = ViewportRefreshRequest(
      generation = refreshGeneration,
      index = index,
      // A view of the array, not a copy.
      markers = renderState.descriptors.asList(),
      datasetGeneration = datasetGeneration,
      keyLookup = keyLookup,
      bounds = bounds,
      latitudeSpan = bounds.northeast.latitude - bounds.southwest.latitude,
      clustering = renderState.clusteringEnabled,
      widthPx = viewWidthPx,
      heightPx = viewHeightPx,
      displayedVersions = displayedVersions(),
      animateEntering = animateEntering,
      maxAnimatedMarkers = maxAnimatedMarkers,
    )
    if (!refreshInbox.post(request)) {
      // A compute task is already queued and will pick this request up.
      return
    }

    executeCompute {
      val pending = refreshInbox.take() ?: return@executeCompute
      val diff = computeViewportDiff(pending)
      // Most refreshes while the camera moves change nothing; they need no main thread.
      if (diff.isEmpty) {
        return@executeCompute
      }

      mainHandler.post {
        if (pending.generation != refreshGeneration) {
          return@post
        }
        applyDiff(diff, pending.animateEntering, pending.maxAnimatedMarkers)
      }
    }
  }

  private fun rebuildIndexAndRefresh() {
    val descriptors = renderState.descriptors
    val builtForDataset = datasetGeneration
    // Diffs computed against the previous index are stale from here on.
    refreshGeneration += 1

    executeCompute {
      if (!refreshInbox.isCurrent(builtForDataset)) {
        // A newer dataset superseded this build before it started.
        return@executeCompute
      }

      val index = MarkerSpatialIndex(descriptors)
      mainHandler.post {
        if (builtForDataset != datasetGeneration) {
          return@post
        }
        spatialIndex = index
        refreshViewportMarkers()
      }
    }
  }

  private fun computeViewportDiff(request: ViewportRefreshRequest): MarkerRenderDiff {
    val elements: List<ClusterElement> = if (request.clustering) {
      MarkerClusterEngine.viewportClusters(
        request.index,
        request.bounds,
        request.widthPx,
        request.heightPx,
        density,
      )
    } else {
      val shown = MarkerViewportFilter.displaySubset(request.index.candidates(request.bounds), request.bounds, request.latitudeSpan)
      val kept =
        MarkerViewportFilter.keptMarkers(request.displayedVersions.keys, shown, request.bounds, request.latitudeSpan) {
          request.keyLookup.markers(request.datasetGeneration, request.markers)
        }
      (shown + kept).map { ClusterElement.Single(it) }
    }

    return computeMarkerRenderDiff(elements, request.displayedVersions)
  }

  private fun advanceDatasetGeneration() {
    datasetGeneration += 1
    refreshInbox.recordDataset(datasetGeneration)
    // A new lookup rather than clearing the old one: a task from before the change can still be
    // building it, and would fill it again with the previous dataset's markers.
    keyLookup = MarkerKeyLookup()
  }

  /**
   * An exception escaping a [computeExecutor] task would reach the thread's uncaught exception
   * handler and kill the app; a failed refresh just leaves the markers on screen as they are.
   */
  private fun executeCompute(task: () -> Unit) {
    computeExecutor.execute {
      try {
        task()
      } catch (error: Exception) {
        Log.e(NITRO_MAPS_LOG_TAG, "Marker computation failed; the markers on screen were left as they are.", error)
      }
    }
  }

  private fun applyDiff(
    pipelineDiff: MarkerRenderDiff,
    animateEntering: Boolean = true,
    maxAnimatedMarkers: Int = MAX_ANIMATED_MARKERS_PER_DIFF,
  ) {
    val map = googleMap ?: return
    val diff = markerViews.consume(pipelineDiff)

    for (key in diff.removedKeys) {
      cancelEnteringAnimation(key)
      markers.remove(key)?.remove()
      markerVersions.remove(key)
      clusterByKey.remove(key)
    }

    var remainingAnimationBudget = maxAnimatedMarkers.coerceAtLeast(0)
    val addedMarkers = ArrayList<AddedMarker>(minOf(diff.added.size, remainingAnimationBudget))
    for (element in diff.added) {
      val key = element.diffKey
      when (element) {
        is ClusterElement.Single -> {
          val animation = enteringAnimation(element)
          val shouldAnimate =
            animateEntering &&
              remainingAnimationBudget > 0 &&
              OverlayEnteringAnimationResolver.shouldRun(animation)
          val options = element.descriptor.toMarkerOptions()
          if (shouldAnimate) {
            options.alpha(0f)
          }
          map.addMarker(options)?.also { marker ->
            marker.tag = element.descriptor.id
            markers[key] = marker
            markerIconFactory.applyVisualProps(element.descriptor, marker, key)
            markerVersions[key] = element.renderVersion
            if (shouldAnimate) {
              val targetAlpha = element.descriptor.opacity?.toFloat() ?: 1f
              addedMarkers.add(AddedMarker(key, marker, animation, targetAlpha))
              remainingAnimationBudget -= 1
            }
          }
        }

        is ClusterElement.Cluster -> {
          val animation = enteringAnimation(element)
          val shouldAnimate =
            animateEntering &&
              remainingAnimationBudget > 0 &&
              OverlayEnteringAnimationResolver.shouldRun(animation)
          val options =
            MarkerOptions()
              .position(element.position)
              .icon(iconFactory.icon(element.count))
              .anchor(0.5f, 0.5f)
              .title(element.accessibilityLabel(context.resources))
          if (shouldAnimate) {
            options.alpha(0f)
          }
          map.addMarker(options)?.also { marker ->
            marker.tag = key
            markers[key] = marker
            markerVersions[key] = element.renderVersion
            clusterByKey[key] = element
            if (shouldAnimate) {
              addedMarkers.add(AddedMarker(key, marker, animation, targetAlpha = 1f))
              remainingAnimationBudget -= 1
            }
          }
        }
      }
    }

    for (element in diff.retained) {
      val key = element.diffKey
      val marker = markers[key] ?: continue
      cancelEnteringAnimation(key)
      when (element) {
        is ClusterElement.Single -> {
          marker.tag = element.descriptor.id
          marker.position =
            LatLng(
              element.descriptor.coordinate.latitude,
              element.descriptor.coordinate.longitude,
            )
          marker.title = element.descriptor.title
          marker.snippet = element.descriptor.subtitle
          marker.isDraggable = element.descriptor.draggable == true
          markerIconFactory.applyVisualProps(element.descriptor, marker, key)
          clusterByKey.remove(key)
        }

        is ClusterElement.Cluster -> {
          marker.alpha = 1f
          marker.position = element.position
          marker.setIcon(iconFactory.icon(element.count))
          marker.title = element.accessibilityLabel(context.resources)
          clusterByKey[key] = element
        }
      }
      markerVersions[key] = element.renderVersion
    }

    animateEntering(addedMarkers)
  }

  /** Applies entering animations to newly added markers via a single shared animator. */
  private fun animateEntering(added: List<AddedMarker>) {
    if (added.isEmpty()) {
      return
    }

    val animated =
      added.mapNotNull { addedMarker ->
        if (!OverlayEnteringAnimationResolver.shouldRun(addedMarker.animation)) {
          return@mapNotNull null
        }
        cancelEnteringAnimation(addedMarker.key)
        addedMarker.marker.alpha = 0f
        addedMarker
      }

    if (animated.isEmpty()) {
      return
    }

    val startDelayMs = animated.minOf { it.animation.delayMs }
    val totalDurationMs =
      animated.maxOf {
        it.animation.delayMs + it.animation.durationMs
      } - startDelayMs

    val animator = ValueAnimator.ofFloat(0f, 1f)
    animator.duration = totalDurationMs
    animator.startDelay = startDelayMs
    animator.apply {
      addUpdateListener { animator ->
        val elapsed = (animator.animatedFraction * duration).toLong()
        animated.forEach { animatedMarker ->
          val localElapsed = elapsed - (animatedMarker.animation.delayMs - startDelay)
          val progress =
            (localElapsed.toFloat() / animatedMarker.animation.durationMs.toFloat())
              .coerceIn(0f, 1f)
          animatedMarker.marker.alpha = progress * animatedMarker.targetAlpha
        }
      }
      addListener(
        object : AnimatorListenerAdapter() {
          override fun onAnimationEnd(animation: Animator) {
            revealAnimatedMarkers(animated)
            clearCompletedAnimator(animation, animated)
          }

          override fun onAnimationCancel(animation: Animator) {
            revealAnimatedMarkers(animated)
            clearCompletedAnimator(animation, animated)
          }
        },
      )
    }
    animated.forEach { markerEnterAnimators[it.key] = animator }
    animator.start()
  }

  private fun revealAnimatedMarkers(animated: List<AddedMarker>) {
    animated.forEach { animatedMarker ->
      animatedMarker.marker.alpha = animatedMarker.targetAlpha
    }
  }

  private fun cancelEnteringAnimation(key: String) {
    markerEnterAnimators.remove(key)?.cancel()
  }

  private fun clearCompletedAnimator(
    animator: Animator,
    animated: List<AddedMarker>,
  ) {
    animated.forEach { animatedMarker ->
      if (markerEnterAnimators[animatedMarker.key] === animator) {
        markerEnterAnimators.remove(animatedMarker.key)
      }
    }
  }

  private fun enteringAnimation(element: ClusterElement): ResolvedOverlayEnteringAnimation {
    return when (element) {
      is ClusterElement.Single -> {
        OverlayEnteringAnimationResolver.resolve(
          element.descriptor.enteringAnimation,
          markerEnteringAnimation,
        )
      }

      is ClusterElement.Cluster -> {
        OverlayEnteringAnimationResolver.resolve(clusterEnteringAnimation)
      }
    }
  }

  private fun applyMarkersSync(descriptors: Array<MarkerDescriptor>) {
    val map = googleMap ?: return
    refreshGeneration += 1
    cancelIdleRefresh()
    cancelLiveRefresh()
    if (markerViews.hasEntries || descriptors.any { it.liveView == true }) {
      // Live markers go through the diff, which takes them out before the SDK sees it.
      applyDiff(computeMarkerRenderDiff(descriptors.map { ClusterElement.Single(it) }, displayedVersions()))
      return
    }
    markerVersions.clear()
    clusterByKey.clear()
    reconcile(
      current = markers,
      next = descriptors.associate { ("s:" + it.id) to it },
      remove = { marker ->
        (marker.tag as? String)?.let { cancelEnteringAnimation(it) }
        marker.remove()
      },
      add = { descriptor ->
        val element = ClusterElement.Single(descriptor)
        val key = "s:" + descriptor.id
        val animation = enteringAnimation(element)
        val options = descriptor.toMarkerOptions()
        if (OverlayEnteringAnimationResolver.shouldRun(animation)) {
          options.alpha(0f)
        }
        map.addMarker(options)?.also { marker ->
          marker.tag = descriptor.id
          markers[key] = marker
          markerIconFactory.applyVisualProps(descriptor, marker, key)
          markerVersions[key] = element.renderVersion
          val targetAlpha = descriptor.opacity?.toFloat() ?: 1f
          animateEntering(listOf(AddedMarker(key, marker, animation, targetAlpha)))
        }
      },
      update = { marker, descriptor ->
        val element = ClusterElement.Single(descriptor)
        val key = "s:" + descriptor.id
        (marker.tag as? String)?.let { cancelEnteringAnimation(it) }
        marker.tag = descriptor.id
        marker.position =
          LatLng(
            descriptor.coordinate.latitude,
            descriptor.coordinate.longitude,
          )
        marker.title = descriptor.title
        marker.snippet = descriptor.subtitle
        marker.isDraggable = descriptor.draggable == true
        markerIconFactory.applyVisualProps(descriptor, marker, key)
        markerVersions[key] = element.renderVersion
        marker
      },
    )
  }

  fun onCameraIdle() {
    if (renderState.usesViewportPipeline) {
      scheduleIdleRefresh()
    }
  }

  /** Runs a lightweight live pass while deferring exact marker updates to idle. */
  fun onCameraMove() {
    cancelIdleRefresh()
    scheduleLiveRefresh()
  }

  private fun scheduleIdleRefresh() {
    cancelLiveRefresh()
    cancelIdleRefresh()
    val runnable =
      Runnable {
        idleRefreshRunnable = null
        if (renderState.usesViewportPipeline) {
          refreshViewportMarkers()
        }
      }
    idleRefreshRunnable = runnable
    mainHandler.postDelayed(runnable, IDLE_REFRESH_DEBOUNCE_MS)
  }

  private fun scheduleLiveRefresh() {
    if (!renderState.usesViewportPipeline || liveRefreshRunnable != null) {
      return
    }

    val now = SystemClock.uptimeMillis()
    val elapsed = now - lastLiveRefreshMs
    if (lastLiveRefreshMs == 0L || elapsed >= LIVE_REFRESH_THROTTLE_MS) {
      runLiveRefresh()
      return
    }

    val runnable =
      Runnable {
        liveRefreshRunnable = null
        runLiveRefresh()
      }
    liveRefreshRunnable = runnable
    mainHandler.postDelayed(runnable, LIVE_REFRESH_THROTTLE_MS - elapsed)
  }

  private fun runLiveRefresh() {
    lastLiveRefreshMs = SystemClock.uptimeMillis()
    if (renderState.usesViewportPipeline) {
      refreshViewportMarkers(
        animateEntering = true,
        maxAnimatedMarkers = MAX_LIVE_ANIMATED_MARKERS_PER_DIFF,
      )
    }
  }

  private fun cancelIdleRefresh() {
    idleRefreshRunnable?.let(mainHandler::removeCallbacks)
    idleRefreshRunnable = null
  }

  private fun cancelLiveRefresh() {
    liveRefreshRunnable?.let(mainHandler::removeCallbacks)
    liveRefreshRunnable = null
    lastLiveRefreshMs = 0L
  }

  fun onMarkerClick(marker: Marker): Boolean {
    val key = marker.tag as? String ?: return false
    val cluster = clusterByKey[key]
    if (cluster != null) {
      onClusterPress?.invoke(
        cluster.memberIds,
        Coordinate(
          latitude = cluster.position.latitude,
          longitude = cluster.position.longitude,
        ),
      )
      if (clusterPressBehavior != ClusterPressBehavior.NONE) {
        googleMap?.animateCamera(
          CameraUpdateFactory.newLatLngBounds(
            cluster.bounds.expandedForClusterZoom(),
            (72 * density).toInt(),
          ),
        )
      }
      return true
    }

    onMarkerPress?.invoke(key)
    return false
  }

  fun updatePolylines(descriptors: Array<PolylineDescriptor>?) {
    val map = googleMap ?: return
    reconcileShapes(
      kind = "polyline",
      current = polylines,
      versions = polylineVersions,
      next =
        validDescriptorsById(
          descriptors = descriptors,
          kind = "polyline",
          id = { it.id },
          isValid = { it.isValid() },
        ),
      version = { it.renderVersion() },
      remove = { it.remove() },
      add = { descriptor ->
        map.addPolyline(descriptor.toPolylineOptions()).also { polyline ->
          polyline.tag = descriptor.id
        }
      },
      applyGeometry = { polyline, descriptor -> descriptor.applyGeometryTo(polyline) },
      applyStyle = { polyline, descriptor -> descriptor.applyStyleTo(polyline) },
    )
  }

  fun updatePolygons(descriptors: Array<PolygonDescriptor>?) {
    val map = googleMap ?: return
    reconcileShapes(
      kind = "polygon",
      current = polygons,
      versions = polygonVersions,
      next =
        validDescriptorsById(
          descriptors = descriptors,
          kind = "polygon",
          id = { it.id },
          isValid = { it.isValid() },
        ),
      version = { it.renderVersion() },
      remove = { it.remove() },
      add = { descriptor ->
        map.addPolygon(descriptor.toPolygonOptions()).also { polygon ->
          polygon.tag = descriptor.id
        }
      },
      applyGeometry = { polygon, descriptor -> descriptor.applyGeometryTo(polygon) },
      applyStyle = { polygon, descriptor -> descriptor.applyStyleTo(polygon) },
    )
  }

  fun updateCircles(descriptors: Array<CircleDescriptor>?) {
    val map = googleMap ?: return
    reconcileShapes(
      kind = "circle",
      current = circles,
      versions = circleVersions,
      next =
        validDescriptorsById(
          descriptors = descriptors,
          kind = "circle",
          id = { it.id },
          isValid = { it.isValid() },
        ),
      version = { it.renderVersion() },
      remove = { it.remove() },
      add = { descriptor ->
        map.addCircle(descriptor.toCircleOptions()).also { circle ->
          circle.tag = descriptor.id
        }
      },
      applyGeometry = { circle, descriptor -> descriptor.applyGeometryTo(circle) },
      applyStyle = { circle, descriptor -> descriptor.applyStyleTo(circle) },
    )
  }

  /**
   * Applies [computeShapeRenderDiff] to one shape kind: an unchanged shape
   * costs no SDK call, and a changed one is updated in place - its points only
   * when they changed, its style only when that did - so it keeps its place in
   * the draw order. An update the SDK rejects removes the overlay, which is
   * what a rejected re-add would have left behind.
   */
  private fun <T, Descriptor> reconcileShapes(
    kind: String,
    current: MutableMap<String, T>,
    versions: MutableMap<String, ShapeRenderVersion>,
    next: Map<String, Descriptor>,
    version: (Descriptor) -> ShapeRenderVersion,
    remove: (T) -> Unit,
    add: (Descriptor) -> T,
    applyGeometry: (T, Descriptor) -> Unit,
    applyStyle: (T, Descriptor) -> Unit,
  ) {
    val diff = computeShapeRenderDiff(next, versions, version)

    for (removedId in diff.removedIds) {
      current.remove(removedId)?.let(remove)
      versions.remove(removedId)
    }

    for (change in diff.added) {
      addedOrNull(kind = kind, id = change.id) { add(change.descriptor) }?.let { created ->
        current[change.id] = created
        versions[change.id] = change.version
      }
    }

    for (change in diff.updated) {
      val shape = current[change.id] ?: continue
      val applied =
        addedOrNull(kind = kind, id = change.id) {
          if (change.geometryChanged) {
            applyGeometry(shape, change.descriptor)
          }
          if (change.styleChanged) {
            applyStyle(shape, change.descriptor)
          }
        }
      if (applied != null) {
        versions[change.id] = change.version
      } else {
        current.remove(change.id)?.let(remove)
        versions.remove(change.id)
      }
    }
  }

  /** Dropping the id also removes what it used to render, since reconciling treats a missing id as a removal. */
  private fun <Descriptor> validDescriptorsById(
    descriptors: Array<Descriptor>?,
    kind: String,
    id: (Descriptor) -> String,
    isValid: (Descriptor) -> Boolean,
  ): Map<String, Descriptor> {
    if (descriptors == null) {
      return emptyMap()
    }

    val valid = LinkedHashMap<String, Descriptor>(descriptors.size)
    for (descriptor in descriptors) {
      if (!isValid(descriptor)) {
        Log.w(NITRO_MAPS_LOG_TAG, "Skipped $kind \"${id(descriptor)}\": it cannot be drawn.")
        continue
      }

      valid[id(descriptor)] = descriptor
    }

    return valid
  }

  /**
   * The pre-filter only models what the descriptors declare; `GoogleMap.add*`
   * - and the setters behind an in-place shape update - can still reject a
   * value for a reason of their own, and reconciling runs inside a view prop
   * setter, where an escaping throw aborts the whole mount transaction.
   */
  private fun <T> addedOrNull(
    kind: String,
    id: String,
    add: () -> T,
  ): T? =
    try {
      add()
    } catch (error: IllegalArgumentException) {
      Log.w(NITRO_MAPS_LOG_TAG, "Skipped $kind \"$id\": the Google Maps SDK rejected it.", error)
      null
    }

  private fun <T, Descriptor> reconcile(
    current: MutableMap<String, T>,
    next: Map<String, Descriptor>,
    remove: (T) -> Unit,
    add: (Descriptor) -> T?,
    update: (T, Descriptor) -> T?,
  ) {
    val nextIds = next.keys
    val existingIds = current.keys

    for (removedId in existingIds - nextIds) {
      current.remove(removedId)?.let(remove)
    }

    for ((id, descriptor) in next) {
      val existing = current[id]
      if (existing == null) {
        add(descriptor)?.let { created ->
          current[id] = created
        }
      } else {
        val updated = update(existing, descriptor)
        if (updated == null) {
          current.remove(id)
        } else {
          current[id] = updated
        }
      }
    }
  }

  /**
   * One viewport query, cluster or filter pass, and diff, computed off the UI
   * thread against an immutable spatial index.
   */
  private data class ViewportRefreshRequest(
    val generation: Int,
    val index: MarkerSpatialIndex,
    /** The markers [index] holds, and their dataset's number, for the markers kept off screen. */
    val markers: List<MarkerDescriptor>,
    val datasetGeneration: Int,
    val keyLookup: MarkerKeyLookup,
    val bounds: LatLngBounds,
    val latitudeSpan: Double,
    val clustering: Boolean,
    val widthPx: Int,
    val heightPx: Int,
    val displayedVersions: Map<String, Long>,
    val animateEntering: Boolean,
    val maxAnimatedMarkers: Int,
  )

  /**
   * Coalesces refresh requests between the UI thread (producer) and the
   * compute executor (consumer). At most one compute task is queued at a time;
   * a request posted while one is queued replaces the pending request instead
   * of adding another task, so a long gesture cannot build a backlog of stale
   * work. The latest dataset generation is mirrored here so a queued index
   * build can bail out before computing.
   */
  private class RefreshInbox {
    private val lock = Any()
    private var pending: ViewportRefreshRequest? = null
    private var isComputeQueued = false
    private var latestDatasetGeneration = 0

    fun recordDataset(generation: Int) {
      synchronized(lock) {
        latestDatasetGeneration = generation
      }
    }

    fun isCurrent(datasetGeneration: Int): Boolean {
      return synchronized(lock) { datasetGeneration == latestDatasetGeneration }
    }

    /** Returns true when the caller must enqueue a compute task. */
    fun post(request: ViewportRefreshRequest): Boolean {
      return synchronized(lock) {
        pending = request
        if (isComputeQueued) {
          false
        } else {
          isComputeQueued = true
          true
        }
      }
    }

    /** Hands the latest request to the compute task and frees the slot. */
    fun take(): ViewportRefreshRequest? {
      return synchronized(lock) {
        isComputeQueued = false
        val request = pending
        pending = null
        request
      }
    }

    /**
     * Drops the pending request and frees the slot. Only for when the queued
     * compute task is dropped too (`shutdownNow`): that task would have freed
     * the slot in [take], and without it every later [post] would wait on a
     * task that never runs.
     */
    fun discardPending() {
      synchronized(lock) {
        pending = null
        isComputeQueued = false
      }
    }
  }

  private companion object {
    /** Main-thread marker animations are capped so bulk refreshes do not block gestures. */
    const val MAX_ANIMATED_MARKERS_PER_DIFF = 96

    /** Live refresh keeps entrance motion visible without animating every marker during gestures. */
    const val MAX_LIVE_ANIMATED_MARKERS_PER_DIFF = 24

    /** Coalesces rapid Google Maps idle callbacks produced by repeated short pans. */
    const val IDLE_REFRESH_DEBOUNCE_MS = 120L

    /** Minimum delay between lightweight viewport updates while the camera moves. */
    const val LIVE_REFRESH_THROTTLE_MS = 180L
  }

  private data class AddedMarker(
    val key: String,
    val marker: Marker,
    val animation: ResolvedOverlayEnteringAnimation,
    val targetAlpha: Float,
  )
}
