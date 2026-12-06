package com.margelo.nitro.nitromaps

/**
 * The markers of one dataset by diff key, for the refreshes that keep markers which left the view
 * (see [MarkerViewportFilter.keptMarkers]). Built the first time a refresh needs it, then reused.
 * [MapOverlayController] makes a new one for each dataset, so a replaced dataset's markers go with
 * the last refresh that holds them.
 *
 * Refreshes use it on the compute thread. It is synchronized all the same: a task already running
 * when [MapOverlayController.clear] replaces that thread can still take a later refresh, and then
 * runs next to the new thread's.
 */
internal class MarkerKeyLookup {
  private var datasetGeneration: Int? = null
  private var markersByKey: Map<String, MarkerDescriptor> = emptyMap()

  /** [markers], the dataset numbered [generation], by diff key. A repeated id maps to its first marker, the one the diff shows. */
  @Synchronized
  fun markers(
    generation: Int,
    markers: List<MarkerDescriptor>,
  ): Map<String, MarkerDescriptor> {
    if (generation != datasetGeneration) {
      val byKey = HashMap<String, MarkerDescriptor>(markers.size * 2)
      for (marker in markers) {
        byKey.putIfAbsent(marker.singleDiffKey, marker)
      }
      markersByKey = byKey
      datasetGeneration = generation
    }
    return markersByKey
  }
}

/**
 * The key [ClusterElement.Single] diffs this marker by, without the render version a
 * [ClusterElement.Single] computes as it is made.
 */
internal val MarkerDescriptor.singleDiffKey: String
  get() = "s:$id"
