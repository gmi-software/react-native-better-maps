import MapKit
import UIKit

/// Cluster badge on Apple Maps: the image `ClusterBadgeRenderer` draws for every provider.
final class NitroClusterAnnotationView: MKAnnotationView {
  static let reuseIdentifier = "NitroCluster"

  private let badge = UIImageView()
  private var count = 0
  private var assignedAccessibilityLabel: String?

  override init(annotation: MKAnnotation?, reuseIdentifier: String?) {
    super.init(annotation: annotation, reuseIdentifier: reuseIdentifier)
    setUp()
  }

  @available(*, unavailable)
  required init?(coder: NSCoder) {
    fatalError("init(coder:) has not been implemented")
  }

  private func setUp() {
    canShowCallout = false
    displayPriority = .required
    collisionMode = .circle
    centerOffset = .zero

    isAccessibilityElement = true
    accessibilityTraits = .button
    accessibilityHint = NSLocalizedString("Double tap to zoom in", comment: "Map marker cluster hint")
    badge.isAccessibilityElement = false

    badge.isUserInteractionEnabled = false
    addSubview(badge)
  }

  /// `image` is the badge `ClusterBadgeRenderer` drew for `count`.
  ///
  /// Runs for every badge a camera move brings on screen and every count it changes, so
  /// it leaves alone whatever already shows the right thing.
  func configure(count: Int, image: UIImage) {
    self.count = count
    let diameter = ClusterBadgeMetrics.diameter(for: count)
    // The bounds stay the circle, which MapKit hit-tests and collides; the image
    // overhangs them on every side to fit the shadow.
    let size = CGSize(width: diameter, height: diameter)
    if bounds.size != size || bounds.origin != .zero {
      bounds = CGRect(origin: .zero, size: size)
      let outset = ClusterBadgeStyle.shadowOutset
      badge.frame = bounds.insetBy(dx: -outset, dy: -outset)
    }
    if badge.image !== image {
      badge.image = image
    }
  }

  /// Formatted when something reads it rather than for each count shown: formatting a
  /// localized string for every badge was a large part of a camera move over clusters.
  override var accessibilityLabel: String? {
    get {
      assignedAccessibilityLabel
        ?? String.localizedStringWithFormat(
          NSLocalizedString("%d markers in this cluster", comment: "Map marker cluster"),
          count
        )
    }
    set {
      assignedAccessibilityLabel = newValue
    }
  }
}
