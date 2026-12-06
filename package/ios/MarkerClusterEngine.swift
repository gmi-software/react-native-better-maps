import MapKit

/// Grid-based marker clustering computed in geographic space.
///
/// Runs entirely off descriptor data (no `MKMapView` projection), so it is safe
/// to call from a background queue. Output is bounded by the number of grid
/// cells around the screen (see ``ClusterGrid``), however far the dataset
/// reaches, keeping per-frame MapKit work small and constant.
///
/// Every coordinate must be placeable: the grid cell comes from `Int(_:)`, which
/// traps on NaN and infinity. `MarkerRenderPipeline.setMarkers` drops those.
enum MarkerClusterEngine {
  /// A single display element: an individual marker or a cluster badge.
  enum Element {
    case single(MarkerDescriptor)
    case cluster(
      key: String,
      coordinate: CLLocationCoordinate2D,
      count: Int,
      memberIds: [String],
      region: MKCoordinateRegion
    )

    /// Stable identity for diffing. Count changes update the retained badge
    /// instead of removing and re-adding the native marker during gestures.
    var diffKey: String {
      switch self {
      case .single(let descriptor):
        return "s:" + descriptor.id
      case .cluster(let key, _, _, _, _):
        return "c:" + key
      }
    }

    var renderVersion: Int {
      switch self {
      case .single(let descriptor):
        return descriptor.displayedIdentityVersion()
      case .cluster(let key, let coordinate, let count, let memberIds, let region):
        var hasher = Hasher()
        hasher.combine("cluster")
        hasher.combine(key)
        hasher.combine(coordinate.latitude)
        hasher.combine(coordinate.longitude)
        hasher.combine(count)
        for id in memberIds.sorted() {
          hasher.combine(id)
        }
        hasher.combine(region.center.latitude)
        hasher.combine(region.center.longitude)
        hasher.combine(region.span.latitudeDelta)
        hasher.combine(region.span.longitudeDelta)
        return hasher.finalize()
      }
    }

    func makeAnnotation(
      markerEnteringAnimation: OverlayEnteringAnimationDescriptor?,
      clusterEnteringAnimation: OverlayEnteringAnimationDescriptor?
    ) -> MKAnnotation {
      switch self {
      case .single(let descriptor):
        return MapMarkerAnnotation(
          descriptor: descriptor,
          enteringAnimation: OverlayEnteringAnimationResolver.resolve(
            descriptor.enteringAnimation,
            fallback: markerEnteringAnimation
          )
        )
      case .cluster(let key, let coordinate, let count, let memberIds, let region):
        return MapClusterAnnotation(
          id: key,
          coordinate: coordinate,
          count: count,
          memberIds: memberIds,
          region: region,
          enteringAnimation: OverlayEnteringAnimationResolver.resolve(clusterEnteringAnimation)
        )
      }
    }
  }

  /// Target cluster cell size in points.
  static let defaultCellPoints: Double = 64

  private static func wrapsLongitude(in region: MKCoordinateRegion) -> Bool {
    region.span.longitudeDelta > 180
  }

  private static func normalizeLongitude(_ lon: Double, reference: Double) -> Double {
    var normalized = lon
    while normalized - reference > 180 {
      normalized -= 360
    }
    while normalized - reference < -180 {
      normalized += 360
    }
    return normalized
  }

  private static func wrapTo180(_ lon: Double) -> Double {
    var wrapped = lon
    while wrapped > 180 {
      wrapped -= 360
    }
    while wrapped < -180 {
      wrapped += 360
    }
    return wrapped
  }

  /// Approximate badge radius (points) per count — mirrors the annotation views
  /// so the overlap test matches what is actually drawn.
  private static func badgeRadius(for count: Int) -> Double {
    ClusterBadgeMetrics.badgeRadius(for: count)
  }

  /// Extra slack (points) so near-touching badges still merge.
  private static let mergeGap = ClusterBadgeMetrics.mergeGap

  private struct Bucket {
    let key: String
    var count = 0
    var sumLat = 0.0
    var sumLon = 0.0
    var minLat = Double.greatestFiniteMagnitude
    var maxLat = -Double.greatestFiniteMagnitude
    var minLon = Double.greatestFiniteMagnitude
    var maxLon = -Double.greatestFiniteMagnitude
    var memberIds: [String] = []
    var first: MarkerDescriptor?

    init(key: String) {
      self.key = key
    }

    /// Adds one marker. Called through `Dictionary.subscript(_:default:)` so
    /// the bucket is mutated in place and `memberIds` keeps a unique buffer.
    mutating func include(_ descriptor: MarkerDescriptor, lat: Double, lon: Double) {
      count += 1
      sumLat += lat
      sumLon += lon
      minLat = min(minLat, lat)
      maxLat = max(maxLat, lat)
      minLon = min(minLon, lon)
      maxLon = max(maxLon, lon)
      if first == nil {
        first = descriptor
      }
      memberIds.append(descriptor.id)
    }

    /// Folds another bucket's members in. The receiver keeps its own key/first,
    /// so callers should seed groups with the dominant (largest) bucket.
    mutating func absorb(_ other: Bucket) {
      count += other.count
      sumLat += other.sumLat
      sumLon += other.sumLon
      minLat = min(minLat, other.minLat)
      maxLat = max(maxLat, other.maxLat)
      minLon = min(minLon, other.minLon)
      maxLon = max(maxLon, other.maxLon)
      memberIds.append(contentsOf: other.memberIds)
    }
  }

  static func grid(
    region: MKCoordinateRegion,
    viewSize: CGSize,
    cellPoints: Double = defaultCellPoints
  ) -> ClusterGrid {
    ClusterGrid(
      centerLatitude: region.center.latitude,
      centerLongitude: region.center.longitude,
      latitudeDelta: region.span.latitudeDelta,
      longitudeDelta: region.span.longitudeDelta,
      viewWidth: Double(viewSize.width),
      viewHeight: Double(viewSize.height),
      cellPoints: cellPoints
    )
  }

  /// One clustering refresh: queries `index` for the cells the grid keeps and
  /// clusters what it returns.
  static func viewportClusters(
    index: MarkerSpatialIndex,
    region: MKCoordinateRegion,
    viewSize: CGSize,
    cellPoints: Double = defaultCellPoints
  ) -> [Element] {
    let grid = grid(region: region, viewSize: viewSize, cellPoints: cellPoints)
    let candidates: [MarkerDescriptor]
    if let window = grid.window {
      let kept = MKCoordinateRegion(
        center: CLLocationCoordinate2D(
          latitude: (window.south + window.north) / 2,
          longitude: (window.west + window.east) / 2
        ),
        span: MKCoordinateSpan(
          latitudeDelta: window.north - window.south,
          longitudeDelta: window.east - window.west
        )
      )
      candidates = index.candidates(in: kept, padding: 0)
    } else {
      candidates = index.candidates(in: region)
    }
    return clusters(candidates: candidates, region: region, viewSize: viewSize, grid: grid)
  }

  /// Buckets `candidates` into the cells of `grid`. Markers outside the cells
  /// `grid` keeps are dropped, those that opt out of clustering included.
  static func clusters(
    candidates: [MarkerDescriptor],
    region: MKCoordinateRegion,
    viewSize: CGSize,
    grid: ClusterGrid
  ) -> [Element] {
    guard !candidates.isEmpty else {
      return []
    }

    let wraps = wrapsLongitude(in: region)
    let referenceLon = region.center.longitude - region.span.longitudeDelta / 2
    let cellLat = grid.cellLatitude
    let cellLon = grid.cellLongitude

    var singles: [Element] = []
    var buckets: [String: Bucket] = [:]
    for descriptor in candidates {
      let lat = descriptor.coordinate.latitude
      let lon =
        wraps
        ? normalizeLongitude(descriptor.coordinate.longitude, reference: referenceLon)
        : descriptor.coordinate.longitude
      let row = ClusterGrid.cell(lat, side: cellLat)
      let col = ClusterGrid.cell(lon, side: cellLon)
      // Decided by the bucket's own cell, so a kept cell keeps all its markers.
      if let window = grid.window, !window.contains(row: row, column: col) {
        continue
      }
      if descriptor.clusterable == false {
        singles.append(.single(descriptor))
        continue
      }
      let key = "\(row):\(col)"

      // Copying the bucket out, appending, and writing it back shared the
      // member array with the dictionary's copy, so every append copied the
      // whole array (O(k²) per cell). The default subscript mutates in place.
      buckets[key, default: Bucket(key: key)].include(descriptor, lat: lat, lon: lon)
    }

    guard !buckets.isEmpty else {
      return singles
    }

    let merged = mergeOverlapping(
      Array(buckets.values),
      region: region,
      wraps: wraps,
      viewSize: viewSize
    )

    var elements = singles
    elements.reserveCapacity(merged.count + singles.count)
    for bucket in merged {
      if bucket.count == 1, let descriptor = bucket.first {
        elements.append(.single(descriptor))
      } else {
        elements.append(
          .cluster(
            key: bucket.key,
            coordinate: CLLocationCoordinate2D(
              latitude: bucket.sumLat / Double(bucket.count),
              longitude: bucket.sumLon / Double(bucket.count)
            ),
            count: bucket.count,
            memberIds: bucket.memberIds,
            region: expandedRegion(
              minLat: bucket.minLat,
              maxLat: bucket.maxLat,
              minLon: wrapTo180(bucket.minLon),
              maxLon: wrapTo180(bucket.maxLon)
            )
          ))
      }
    }
    return elements
  }

  /// Merges buckets whose badges would overlap on screen, so a zoomed-out view
  /// collapses neighbouring cells into one badge instead of stacking them.
  /// Uses union-find on screen-space centroid distance; groups are seeded by the
  /// largest bucket so the resulting cluster key is stable.
  private static func mergeOverlapping(
    _ buckets: [Bucket],
    region: MKCoordinateRegion,
    wraps: Bool,
    viewSize: CGSize
  ) -> [Bucket] {
    let n = buckets.count
    guard n > 1 else {
      return buckets
    }

    let width = Double(viewSize.width)
    let height = Double(viewSize.height)
    let centerLat = region.center.latitude
    let referenceLon = region.center.longitude - region.span.longitudeDelta / 2
    let spanLat = max(region.span.latitudeDelta, 1e-9)
    let spanLon = max(region.span.longitudeDelta, 1e-9)
    let centerLon =
      wraps
      ? normalizeLongitude(referenceLon + spanLon / 2, reference: referenceLon)
      : region.center.longitude

    var px = [Double](repeating: 0, count: n)
    var py = [Double](repeating: 0, count: n)
    for i in 0..<n {
      let bucket = buckets[i]
      let lat = bucket.sumLat / Double(bucket.count)
      let lon =
        wraps
        ? normalizeLongitude(bucket.sumLon / Double(bucket.count), reference: referenceLon)
        : bucket.sumLon / Double(bucket.count)
      px[i] = (lon - centerLon) / spanLon * width
      py[i] = (centerLat - lat) / spanLat * height
    }

    var parent = Array(0..<n)
    func find(_ value: Int) -> Int {
      var root = value
      while parent[root] != root {
        parent[root] = parent[parent[root]]
        root = parent[root]
      }
      return root
    }

    for i in 0..<n {
      let ri = badgeRadius(for: buckets[i].count)
      for j in (i + 1)..<n {
        let dx = px[i] - px[j]
        let dy = py[i] - py[j]
        let minDist = ri + badgeRadius(for: buckets[j].count) + mergeGap
        if dx * dx + dy * dy < minDist * minDist {
          let a = find(i)
          let b = find(j)
          if a != b {
            parent[b] = a
          }
        }
      }
    }

    var groups: [Int: Bucket] = [:]
    var order: [Int] = []
    for index in (0..<n).sorted(by: { buckets[$0].count > buckets[$1].count }) {
      let root = find(index)
      if groups[root] != nil {
        groups[root]?.absorb(buckets[index])
      } else {
        groups[root] = buckets[index]
        order.append(root)
      }
    }
    return order.compactMap { groups[$0] }
  }

  /// Region that snugly contains a cluster's members, padded so a tap-to-zoom
  /// reveals them with breathing room (and never zooms in absurdly far).
  private static func expandedRegion(
    minLat: Double,
    maxLat: Double,
    minLon: Double,
    maxLon: Double
  ) -> MKCoordinateRegion {
    let center = CLLocationCoordinate2D(
      latitude: (minLat + maxLat) / 2,
      longitude: (minLon + maxLon) / 2
    )
    let span = MKCoordinateSpan(
      latitudeDelta: ClusterZoomSpan.delta(min: minLat, max: maxLat),
      longitudeDelta: ClusterZoomSpan.delta(min: minLon, max: maxLon)
    )
    return MKCoordinateRegion(center: center, span: span)
  }
}

struct MarkerRenderEntry {
  let key: String
  let element: MarkerClusterEngine.Element
  let version: Int
}

struct MarkerRenderDiff {
  let removedKeys: Set<String>
  let added: [MarkerRenderEntry]
  let retained: [MarkerRenderEntry]

  var isEmpty: Bool {
    removedKeys.isEmpty && added.isEmpty && retained.isEmpty
  }
}

final class MarkerRenderPipeline {
  private static let asyncThreshold = 500
  static let liveRefreshInterval: TimeInterval = 0.1

  /// The inputs of one refresh: what to show for a viewport, diffed against
  /// what is shown, and where to deliver the result.
  private struct RefreshParameters {
    /// Read when each request is made: the index build replays the latest
    /// parameters, and an older snapshot misses what was applied since.
    let displayedVersions: () -> [String: Int]
    let region: MKCoordinateRegion
    let viewSize: CGSize
    let apply: (MarkerRenderDiff) -> Void
  }

  /// One viewport query, cluster or filter pass, and diff, computed off the
  /// main thread against an immutable spatial index.
  private struct ViewportRefreshRequest {
    let generation: Int
    let index: MarkerSpatialIndex
    /// The markers `index` holds, and their dataset's number, for the markers kept off
    /// screen.
    let markers: [MarkerDescriptor]
    let datasetGeneration: Int
    let clustering: Bool
    let displayedVersions: [String: Int]
    let parameters: RefreshParameters
  }

  /// Coalesces refresh requests between the main thread (producer) and the
  /// compute queue (consumer). At most one compute block is queued at a time; a
  /// request posted while one is queued replaces the pending request instead of
  /// adding another block, so a long gesture cannot build a backlog of stale
  /// work. The latest generations are mirrored here so queued work can bail
  /// out before computing.
  private final class RefreshInbox {
    private let lock = NSLock()
    private var pending: ViewportRefreshRequest?
    private var isComputeQueued = false
    private var latestDatasetGeneration = 0

    func record(datasetGeneration: Int) {
      lock.lock()
      latestDatasetGeneration = datasetGeneration
      lock.unlock()
    }

    func isCurrent(datasetGeneration: Int) -> Bool {
      lock.lock()
      defer { lock.unlock() }
      return datasetGeneration == latestDatasetGeneration
    }

    /// Stores `request` as the latest one. Returns true when the caller must
    /// enqueue a compute block, false when a queued block will pick it up.
    func post(_ request: ViewportRefreshRequest) -> Bool {
      lock.lock()
      defer { lock.unlock() }
      pending = request
      if isComputeQueued {
        return false
      }
      isComputeQueued = true
      return true
    }

    /// Hands the latest request to the compute block and frees the slot.
    func take() -> ViewportRefreshRequest? {
      lock.lock()
      defer { lock.unlock() }
      isComputeQueued = false
      let request = pending
      pending = nil
      return request
    }

    func discardPending() {
      lock.lock()
      pending = nil
      lock.unlock()
    }
  }

  private let clusterCellPoints: Double
  private var allMarkerDescriptors: [MarkerDescriptor] = []
  private var spatialIndex: MarkerSpatialIndex?
  private var viewportRefreshWorkItem: DispatchWorkItem?
  private var markersFingerprint = 0
  /// Invalidates in-flight refresh results (viewport diffs).
  private var refreshGeneration = 0
  /// Invalidates in-flight index builds. Kept apart from `refreshGeneration`
  /// so a burst of refreshes during a gesture cannot keep discarding the index
  /// build for a dataset that has not changed.
  private var datasetGeneration = 0
  private var latestRefreshParameters: RefreshParameters?
  private var clusteringEnabled = false
  private let refreshInbox = RefreshInbox()
  /// Read and written on `computeQueue` only.
  private let keyLookup = MarkerKeyLookup()
  private let computeQueue = DispatchQueue(
    label: "com.nitromaps.markerCompute",
    qos: .userInitiated
  )

  init(clusterCellPoints: Double = MarkerClusterEngine.defaultCellPoints) {
    self.clusterCellPoints = clusterCellPoints
  }

  var usesViewportPipeline: Bool {
    clusteringEnabled || allMarkerDescriptors.count > Self.asyncThreshold
  }

  func reset() {
    viewportRefreshWorkItem?.cancel()
    viewportRefreshWorkItem = nil
    refreshGeneration += 1
    advanceDatasetGeneration()
    refreshInbox.discardPending()
    latestRefreshParameters = nil
    allMarkerDescriptors.removeAll()
    spatialIndex = nil
    markersFingerprint = 0
    clusteringEnabled = false
  }

  func setClusteringEnabled(_ enabled: Bool) -> Bool {
    guard clusteringEnabled != enabled else {
      return false
    }

    clusteringEnabled = enabled
    return true
  }

  func setMarkers(_ descriptors: [MarkerDescriptor]?) -> Bool {
    let next = descriptors ?? []
    let fingerprint = next.markersFingerprint()
    guard fingerprint != markersFingerprint else {
      return false
    }

    markersFingerprint = fingerprint
    allMarkerDescriptors = Self.placeable(next)
    spatialIndex = nil
    advanceDatasetGeneration()
    return true
  }

  /// JS drops these already, but `hybridRef` reaches the native setter directly.
  private static func placeable(_ descriptors: [MarkerDescriptor]) -> [MarkerDescriptor] {
    // Filtering copies every C++-backed descriptor, so skip it when nothing is dropped.
    guard !descriptors.allSatisfy({ $0.coordinate.isValid }) else {
      return descriptors
    }
    return descriptors.filter { $0.coordinate.isValid }
  }

  func reapply(
    displayedVersions: @escaping () -> [String: Int],
    region: MKCoordinateRegion,
    viewSize: CGSize,
    apply: @escaping (MarkerRenderDiff) -> Void
  ) {
    let parameters = RefreshParameters(
      displayedVersions: displayedVersions,
      region: region,
      viewSize: viewSize,
      apply: apply
    )
    if usesViewportPipeline {
      rebuildIndexAndRefresh(parameters)
    } else {
      viewportRefreshWorkItem?.cancel()
      viewportRefreshWorkItem = nil
      refreshGeneration += 1
      refreshInbox.discardPending()
      latestRefreshParameters = parameters
      apply(
        Self.computeDiff(
          target: allMarkerDescriptors.map { .single($0) },
          displayed: displayedVersions()
        ))
    }
  }

  func scheduleViewportRefresh(
    displayedVersions: @escaping () -> [String: Int],
    region: MKCoordinateRegion,
    viewSize: CGSize,
    immediate: Bool = false,
    apply: @escaping (MarkerRenderDiff) -> Void
  ) {
    guard usesViewportPipeline else {
      return
    }

    viewportRefreshWorkItem?.cancel()
    refreshGeneration += 1
    let generation = refreshGeneration
    let work = DispatchWorkItem { [weak self] in
      guard let self, generation == self.refreshGeneration else {
        return
      }
      self.refreshNow(
        displayedVersions: displayedVersions,
        region: region,
        viewSize: viewSize,
        apply: apply
      )
    }
    viewportRefreshWorkItem = work

    if immediate {
      work.perform()
    } else {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.12, execute: work)
    }
  }

  func refreshNow(
    displayedVersions: @escaping () -> [String: Int],
    region: MKCoordinateRegion,
    viewSize: CGSize,
    apply: @escaping (MarkerRenderDiff) -> Void
  ) {
    guard usesViewportPipeline else {
      return
    }

    let parameters = RefreshParameters(
      displayedVersions: displayedVersions,
      region: region,
      viewSize: viewSize,
      apply: apply
    )
    guard let index = spatialIndex else {
      rebuildIndexAndRefresh(parameters)
      return
    }

    refreshNow(parameters, index: index)
  }

  private func refreshNow(_ parameters: RefreshParameters, index: MarkerSpatialIndex) {
    latestRefreshParameters = parameters
    refreshGeneration += 1
    let request = ViewportRefreshRequest(
      generation: refreshGeneration,
      index: index,
      markers: allMarkerDescriptors,
      datasetGeneration: datasetGeneration,
      clustering: clusteringEnabled,
      displayedVersions: parameters.displayedVersions(),
      parameters: parameters
    )
    guard refreshInbox.post(request) else {
      // A compute block is already queued and will pick this request up.
      return
    }

    let clusterCellPoints = self.clusterCellPoints
    computeQueue.async { [weak self] in
      guard let self, let request = self.refreshInbox.take() else {
        return
      }

      let diff = Self.computeViewportDiff(
        request,
        clusterCellPoints: clusterCellPoints,
        keyLookup: self.keyLookup
      )
      // Most refreshes while the camera moves change nothing; they need no main thread.
      guard !diff.isEmpty else {
        return
      }
      DispatchQueue.main.async { [weak self] in
        guard let self, request.generation == self.refreshGeneration else {
          return
        }
        request.parameters.apply(diff)
      }
    }
  }

  private func rebuildIndexAndRefresh(_ parameters: RefreshParameters) {
    latestRefreshParameters = parameters
    // Diffs computed against the previous index are stale from here on.
    refreshGeneration += 1
    let descriptors = allMarkerDescriptors
    let builtForDataset = datasetGeneration

    computeQueue.async { [weak self] in
      guard let self, self.refreshInbox.isCurrent(datasetGeneration: builtForDataset) else {
        // A newer dataset superseded this build before it started.
        return
      }

      let index = MarkerSpatialIndex(markers: descriptors)
      DispatchQueue.main.async { [weak self] in
        guard let self, builtForDataset == self.datasetGeneration else {
          return
        }
        self.spatialIndex = index
        // Refresh for the viewport that was requested most recently, not the
        // one that was current when the build was queued.
        if let latest = self.latestRefreshParameters, self.usesViewportPipeline {
          self.refreshNow(latest, index: index)
        }
      }
    }
  }

  private func advanceDatasetGeneration() {
    datasetGeneration += 1
    refreshInbox.record(datasetGeneration: datasetGeneration)
    // The lookup holds the previous dataset's markers, which a small or empty dataset, drawn
    // without the compute queue, would never replace.
    computeQueue.async { [keyLookup] in
      keyLookup.clear()
    }
  }

  private static func computeViewportDiff(
    _ request: ViewportRefreshRequest,
    clusterCellPoints: Double,
    keyLookup: MarkerKeyLookup
  ) -> MarkerRenderDiff {
    let parameters = request.parameters
    let elements: [MarkerClusterEngine.Element]
    if request.clustering {
      elements = MarkerClusterEngine.viewportClusters(
        index: request.index,
        region: parameters.region,
        viewSize: parameters.viewSize,
        cellPoints: clusterCellPoints
      )
    } else {
      let shown = MarkerViewportFilter.displaySubset(
        candidates: request.index.candidates(in: parameters.region),
        region: parameters.region
      )
      let kept = MarkerViewportFilter.keptMarkers(
        displayedKeys: request.displayedVersions.keys,
        shown: shown,
        region: parameters.region,
        markersByKey: { keyLookup.markers(of: request.datasetGeneration, from: request.markers) }
      )
      elements = (shown + kept).map { .single($0) }
    }

    return computeDiff(target: elements, displayed: request.displayedVersions)
  }

  private static func computeDiff(
    target: [MarkerClusterEngine.Element],
    displayed: [String: Int]
  ) -> MarkerRenderDiff {
    var nextKeys = Set<String>()
    nextKeys.reserveCapacity(target.count)
    var added: [MarkerRenderEntry] = []
    var retained: [MarkerRenderEntry] = []

    for element in target {
      let key = element.diffKey
      guard nextKeys.insert(key).inserted else {
        continue
      }
      let version = element.renderVersion
      if let displayedVersion = displayed[key] {
        if displayedVersion != version {
          retained.append(MarkerRenderEntry(key: key, element: element, version: version))
        }
      } else {
        added.append(MarkerRenderEntry(key: key, element: element, version: version))
      }
    }

    return MarkerRenderDiff(
      removedKeys: Set(displayed.keys).subtracting(nextKeys),
      added: added,
      retained: retained
    )
  }
}
