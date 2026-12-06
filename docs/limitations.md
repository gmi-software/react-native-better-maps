# Limitations

Not supported today:

- Custom React Native marker child views such as `<Marker><View /></Marker>`; use bitmap marker images instead.
- `openstreetmap` and `mapbox` providers; the public provider type reserves these names for future native implementations.

## What's next

The release surface focuses on Apple MapKit and Google Maps SDK providers. Follow-up work is tracked in [docs/roadmap.md](docs/roadmap.md), including additional providers, expanded migration docs, and offline tile support.
