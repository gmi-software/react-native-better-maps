# C++ shared code

Code shared by the iOS and Android builds.

- `MarkerProjectionRegistry` — the screen translation of every live `MarkerView` host, written by the native host as the camera moves and read by the patched `HybridMarkerViewShadowNode` (see `scripts/patch-nitrogen-generated.mjs`) so Fabric measures a marker where it is drawn.
- `NullSafeReactProp` — reads every `MapView` and `MarkerView` prop in place of Nitro's `ReactProp`, so a prop removed from a mounted view is cleared instead of throwing (#119). Temporary: delete it, and its entry in `scripts/patch-nitrogen-generated.mjs`, once the `react-native-nitro-modules` peer floor is a release with margelo/nitro#1515.

See [src/native/README.md](../src/native/README.md) for the JS ↔ native architecture.
