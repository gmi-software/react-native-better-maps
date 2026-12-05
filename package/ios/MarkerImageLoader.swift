import OSLog
import UIKit

/// Loads marker images from bundled assets or remote URLs with in-memory caching.
/// Local images decode off-thread; completions always land on main.
enum MarkerImageLoader {
  private static let maximumCachedImages = 256
  private static let maximumCacheBytes = 32 * 1024 * 1024
  private static let cache: NSCache<NSString, UIImage> = {
    let cache = NSCache<NSString, UIImage>()
    cache.countLimit = maximumCachedImages
    cache.totalCostLimit = maximumCacheBytes
    return cache
  }()
  /// Not `URLSession.shared`, which cannot carry a delegate: without one the policy would check
  /// the URL the app supplied and then follow a redirect anywhere, which is the cheapest way to
  /// defeat it — an attacker-controlled public host answering 302 to a private address.
  private static let session: URLSession = {
    URLSession(
      configuration: .default,
      delegate: RedirectPolicyDelegate(),
      delegateQueue: nil
    )
  }()
  private static let decodeQueue = DispatchQueue(
    label: "com.nitromaps.markerImageDecode",
    qos: .userInitiated
  )
  /// Resolving a host blocks, and a slow lookup must not hold up local decoding. Serial rather
  /// than concurrent so a screen full of markers cannot spawn a thread per lookup; the image
  /// cache means each distinct URI is resolved once.
  private static let policyQueue = DispatchQueue(
    label: "com.nitromaps.markerImagePolicy",
    qos: .userInitiated
  )
  /// The category matches `NITRO_MAPS_LOG_TAG` on Android, so a rejected image is found the same
  /// way on both platforms.
  private static let logger = Logger(subsystem: "com.nitromaps", category: "NitroMaps")
  /// A failed load is not cached, so every re-render retries it; the warning is logged once.
  private static let failureLogLock = NSLock()
  private static var loggedFailureKeys = Set<NSString>()

  static func cachedImage(for image: MarkerImage) -> UIImage? {
    cachedImage(for: image, maximumPixelSize: nil)
  }

  static func cachedImage(for image: MarkerImage, maximumPixelSize: CGFloat?) -> UIImage? {
    cache.object(forKey: cacheKey(for: image, maximumPixelSize: maximumPixelSize))
  }

  /// `maximumPixelSize` bounds the longest side of an image that declares no size, which is
  /// otherwise decoded and cached at its full resolution.
  static func load(
    _ image: MarkerImage,
    maximumPixelSize: CGFloat? = nil,
    completion: @escaping (UIImage?) -> Void
  ) {
    let cacheKey = cacheKey(for: image, maximumPixelSize: maximumPixelSize)
    if let cached = cache.object(forKey: cacheKey) {
      completion(cached)
      return
    }

    let uri = image.uri
    if RemoteMarkerUriPolicy.isRemoteUri(uri) {
      loadRemote(
        uri: uri,
        cacheKey: cacheKey,
        image: image,
        maximumPixelSize: maximumPixelSize,
        completion: completion
      )
      return
    }

    decodeQueue.async {
      let loaded = loadLocal(uri: uri, image: image, maximumPixelSize: maximumPixelSize)
      if let loaded {
        cache.setObject(loaded, forKey: cacheKey, cost: byteCost(of: loaded))
      } else {
        logLoadFailure(uri: uri, cacheKey: cacheKey, reason: "not found or not decodable")
      }
      DispatchQueue.main.async {
        completion(loaded)
      }
    }
  }

  static func cacheKey(for image: MarkerImage, maximumPixelSize: CGFloat? = nil) -> NSString {
    let width = image.width.map { String($0) } ?? ""
    let height = image.height.map { String($0) } ?? ""
    let scale = image.scale.map { String($0) } ?? ""
    // `origin` is part of the key so a bundled image cannot warm the cache for a user-supplied
    // one with the same URI, which would hand it a policy-free entry.
    let origin = image.origin.map { $0.stringValue } ?? ""
    let key = "\(image.uri)|\(width)|\(height)|\(scale)|\(origin)"
    guard let maximumPixelSize else {
      return key as NSString
    }
    return "\(key)|\(maximumPixelSize)" as NSString
  }

  private static func loadLocal(uri: String, image: MarkerImage, maximumPixelSize: CGFloat?) -> UIImage? {
    if uri.hasPrefix("file://"), let url = URL(string: uri) {
      if let data = try? Data(contentsOf: url), let uiImage = decode(data, image: image) {
        return resize(uiImage, image: image, maximumPixelSize: maximumPixelSize)
      }
    }

    if uri.hasPrefix("/"), let uiImage = UIImage(contentsOfFile: uri) {
      return resize(uiImage, image: image, maximumPixelSize: maximumPixelSize)
    }

    let name = (uri as NSString).lastPathComponent
    let baseName = (name as NSString).deletingPathExtension
    if let uiImage = UIImage(named: baseName) ?? UIImage(named: name) {
      return resize(uiImage, image: image, maximumPixelSize: maximumPixelSize)
    }

    if let uiImage = UIImage(named: uri) {
      return resize(uiImage, image: image, maximumPixelSize: maximumPixelSize)
    }

    return nil
  }

  private static func loadRemote(
    uri: String,
    cacheKey: NSString,
    image: MarkerImage,
    maximumPixelSize: CGFloat?,
    completion: @escaping (UIImage?) -> Void
  ) {
    // No policy applies to an image the app bundled, so it must not wait behind the host lookup
    // of an unrelated one: in a development build every `require()`d marker takes this path.
    if image.origin == .bundled {
      guard let url = URL(string: uri) else {
        completion(nil)
        return
      }
      startRemoteTask(
        url: url,
        cacheKey: cacheKey,
        image: image,
        maximumPixelSize: maximumPixelSize,
        completion: completion
      )
      return
    }

    // The pre-check classifies a numeric host literal without touching DNS, so the common
    // rejection costs nothing and never leaves the caller's thread.
    if let reason = RemoteMarkerUriPolicy.rejectReason(
      uri: uri,
      isBundled: false,
      resolveHostAddress: false
    ) {
      logRejected(uri: uri, reason: reason)
      completion(nil)
      return
    }

    policyQueue.async {
      if let reason = RemoteMarkerUriPolicy.rejectReason(
        uri: uri,
        isBundled: false,
        resolveHostAddress: true
      ) {
        logRejected(uri: uri, reason: reason)
        DispatchQueue.main.async { completion(nil) }
        return
      }

      guard let url = URL(string: uri) else {
        DispatchQueue.main.async { completion(nil) }
        return
      }

      // URLSession resolves the host again to connect, and it has no hook between that lookup and
      // the request. So unlike Android, which checks the address it connected to, an answer that
      // changes after the check above (DNS rebinding) is not re-checked. Reaching the network the
      // device itself is on still needs the user's Local Network permission.
      startRemoteTask(
        url: url,
        cacheKey: cacheKey,
        image: image,
        maximumPixelSize: maximumPixelSize,
        completion: completion
      )
    }
  }

  /// Logged twice on purpose. A rejected URI can carry the very thing that got it rejected —
  /// `user:password@` is one of the reasons — and a query string can hold a signed token, so the
  /// public half is stripped of both. The full URI follows as private: the unified log keeps it
  /// out of a shipped app's logs, and a developer attached to the simulator or a debugger still
  /// sees it. That matters because Metro puts the asset's identity in the query string, so the
  /// stripped form alone does not say which image was refused.
  private static func logRejected(uri: String, reason: String) {
    logger.warning(
      """
      Rejected remote marker image URI (\(reason, privacy: .public)): \
      \(RemoteMarkerUriPolicy.loggableURI(uri), privacy: .public) \
      [full: \(uri, privacy: .private)]
      """
    )
  }

  /// Logged like `logRejected`: the public half drops the query string and credentials.
  private static func logLoadFailure(uri: String, cacheKey: NSString, reason: String) {
    failureLogLock.lock()
    // Bounded like the image cache: URIs that differ per request would otherwise grow it forever.
    if loggedFailureKeys.count >= maximumCachedImages {
      loggedFailureKeys.removeAll()
    }
    let isFirst = loggedFailureKeys.insert(cacheKey).inserted
    failureLogLock.unlock()
    guard isFirst else {
      return
    }
    logger.warning(
      """
      Failed to load marker image (\(reason, privacy: .public)): \
      \(RemoteMarkerUriPolicy.loggableURI(uri), privacy: .public) \
      [full: \(uri, privacy: .private)]
      """
    )
  }

  private static func startRemoteTask(
    url: URL,
    cacheKey: NSString,
    image: MarkerImage,
    maximumPixelSize: CGFloat?,
    completion: @escaping (UIImage?) -> Void
  ) {
    let task = session.dataTask(with: url) { data, response, error in
      let uiImage: UIImage?
      let statusCode = (response as? HTTPURLResponse)?.statusCode
      if let statusCode, !(200..<300).contains(statusCode) {
        // An error page can still decode as an image; it must not be cached or shown.
        uiImage = nil
        logLoadFailure(uri: image.uri, cacheKey: cacheKey, reason: "HTTP \(statusCode)")
      } else if let data, let decoded = decode(data, image: image) {
        let resized = resize(decoded, image: image, maximumPixelSize: maximumPixelSize)
        cache.setObject(resized, forKey: cacheKey, cost: byteCost(of: resized))
        uiImage = resized
      } else {
        uiImage = nil
        let status = statusCode.map { " (HTTP \($0))" } ?? ""
        logLoadFailure(
          uri: image.uri,
          cacheKey: cacheKey,
          reason: error == nil ? "not decodable\(status)" : "request failed"
        )
      }

      DispatchQueue.main.async {
        completion(uiImage)
      }
    }
    // The delegate sees tasks, not images, so the exemption has to travel with the task.
    task.taskDescription = image.origin == .bundled ? bundledTaskDescription : nil
    task.resume()
  }

  private static let bundledTaskDescription = "com.nitromaps.bundledMarkerImage"

  /// Re-runs the host policy on every redirect destination. Without it the policy would only ever
  /// see the URL the app supplied.
  private final class RedirectPolicyDelegate: NSObject, URLSessionTaskDelegate {
    func urlSession(
      _ session: URLSession,
      task: URLSessionTask,
      willPerformHTTPRedirection response: HTTPURLResponse,
      newRequest request: URLRequest,
      completionHandler: @escaping (URLRequest?) -> Void
    ) {
      guard let destination = request.url else {
        completionHandler(nil)
        return
      }

      if let source = response.url,
        let reason = RemoteMarkerUriPolicy.redirectRejectReason(from: source, to: destination)
      {
        MarkerImageLoader.logRejected(uri: destination.absoluteString, reason: reason)
        completionHandler(nil)
        return
      }

      if task.taskDescription == MarkerImageLoader.bundledTaskDescription {
        completionHandler(request)
        return
      }

      let uri = destination.absoluteString

      // Off the delegate queue: resolving blocks, and this queue also delivers completions.
      MarkerImageLoader.policyQueue.async {
        if let reason = RemoteMarkerUriPolicy.rejectReason(
          uri: uri,
          isBundled: false,
          resolveHostAddress: true
        ) {
          MarkerImageLoader.logRejected(uri: uri, reason: "redirect: \(reason)")
          // `nil` stops the redirect; the task completes with the redirect response body.
          completionHandler(nil)
          return
        }
        completionHandler(request)
      }
    }
  }

  /// Decoded size in bytes, so the cache evicts by memory rather than by count.
  private static func byteCost(of image: UIImage) -> Int {
    let pixelWidth = Int(image.size.width * image.scale)
    let pixelHeight = Int(image.size.height * image.scale)
    return max(1, pixelWidth * pixelHeight * 4)
  }

  /// Decodes at `MarkerImage.scale`, so `size` is already in points and `resize` has nothing to
  /// redraw unless an explicit width and height ask for another size.
  private static func decode(_ data: Data, image: MarkerImage) -> UIImage? {
    UIImage(data: data, scale: MarkerImageDisplaySize.decodeScale(image.scale))
  }

  /// The display-size `resize`, then, for an image that declares no width and height,
  /// `maximumPixelSize` bounds its longest side.
  private static func resize(_ uiImage: UIImage, image: MarkerImage, maximumPixelSize: CGFloat?) -> UIImage {
    let resized = resize(uiImage, image: image)
    let hasExplicitSize = (image.width ?? 0) > 0 && (image.height ?? 0) > 0
    guard !hasExplicitSize, let maximumPixelSize else {
      return resized
    }
    return downsample(resized, toFit: maximumPixelSize)
  }

  private static func resize(_ uiImage: UIImage, image: MarkerImage) -> UIImage {
    let targetSize = MarkerImageDisplaySize.points(
      size: uiImage.size,
      imageScale: uiImage.scale,
      width: image.width,
      height: image.height,
      scale: image.scale
    )

    if uiImage.size == targetSize {
      return uiImage
    }

    // A `scale` alone only changes how many pixels make a point: retag the bitmap instead of
    // redrawing it at a larger size.
    let hasExplicitSize = (image.width ?? 0) > 0 && (image.height ?? 0) > 0
    if !hasExplicitSize, let cgImage = uiImage.cgImage {
      return UIImage(
        cgImage: cgImage,
        scale: MarkerImageDisplaySize.decodeScale(image.scale),
        orientation: uiImage.imageOrientation
      )
    }

    let format = UIGraphicsImageRendererFormat.preferred()
    format.scale = MarkerImageDisplaySize.rasterScale(points: targetSize, screenScale: format.scale)
    let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
    return renderer.image { _ in
      uiImage.draw(in: CGRect(origin: .zero, size: targetSize))
    }
  }

  /// `uiImage` decoded at no more than `maximumPixelSize` on its longest side; a smaller one is
  /// returned as is.
  private static func downsample(_ uiImage: UIImage, toFit maximumPixelSize: CGFloat) -> UIImage {
    let pixelWidth = uiImage.size.width * uiImage.scale
    let pixelHeight = uiImage.size.height * uiImage.scale
    let longestSide = max(pixelWidth, pixelHeight)
    guard longestSide > maximumPixelSize else {
      return uiImage
    }
    let factor = maximumPixelSize / longestSide
    let targetSize = CGSize(
      width: max(1, (pixelWidth * factor).rounded()),
      height: max(1, (pixelHeight * factor).rounded())
    )
    if let thumbnail = uiImage.preparingThumbnail(of: targetSize) {
      return thumbnail
    }
    // preparingThumbnail can fail; redraw at the bounded size so the full image is never kept.
    let format = UIGraphicsImageRendererFormat.preferred()
    format.scale = 1
    return UIGraphicsImageRenderer(size: targetSize, format: format).image { _ in
      uiImage.draw(in: CGRect(origin: .zero, size: targetSize))
    }
  }
}
