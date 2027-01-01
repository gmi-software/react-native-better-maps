package com.margelo.nitro.nitromaps

/**
 * Render versions for shape overlay descriptors.
 *
 * Overlay controllers keep the version of every shape they have shown, so a
 * descriptor that is sent again unchanged costs one hash instead of an SDK
 * call, and a changed one is updated in place.
 */
private fun Array<Coordinate>.geometrySignature(): Long {
  var hash = size.toLong()
  for (coordinate in this) {
    hash = 1099511628211L * hash + java.lang.Double.doubleToLongBits(coordinate.latitude)
    hash = 1099511628211L * hash + java.lang.Double.doubleToLongBits(coordinate.longitude)
  }
  return hash
}

/** Distinct from a content hash of an empty holes list. */
private const val ABSENT_HOLES_HASH = 0x2_0000_0000L

private fun Array<Array<Coordinate>>?.holesSignature(): Long {
  if (this == null) {
    return ABSENT_HOLES_HASH
  }

  var hash = size.toLong()
  for (hole in this) {
    hash = 1099511628211L * hash + hole.geometrySignature()
  }
  return hash
}

internal fun PolylineDescriptor.renderVersion(): ShapeRenderVersion =
  ShapeRenderVersion(
    geometry = coordinates.geometrySignature(),
    style = renderSignature(strokeColor, strokeWidth, zIndex, tappable),
    zIndex = zIndex,
  )

internal fun PolygonDescriptor.renderVersion(): ShapeRenderVersion =
  ShapeRenderVersion(
    geometry = 1099511628211L * coordinates.geometrySignature() + holes.holesSignature(),
    style = renderSignature(fillColor, strokeColor, strokeWidth, zIndex, tappable),
    zIndex = zIndex,
  )

internal fun CircleDescriptor.renderVersion(): ShapeRenderVersion =
  ShapeRenderVersion(
    geometry = renderSignature(center.latitude, center.longitude, radius),
    style = renderSignature(fillColor, strokeColor, strokeWidth, zIndex, tappable),
    zIndex = zIndex,
  )
