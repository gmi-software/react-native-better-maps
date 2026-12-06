# Example app

An Expo development build that shows every feature of
`react-native-better-maps` on Apple Maps and Google Maps. Each scenario sets up
one map: all overlay types, custom marker images, live JSX markers, GeoJSON
delivery zones, a river route, landmarks, clustering with styled badges, a
quiet map with filtered points of interest, Apple's native place details,
camera timing and fitting the camera from a mount effect. A toolbar switches
the provider, the map type, the entering animations and the cluster style.

## Running it

From the repository root:

```bash
bun install
bun run --filter react-native-better-maps build:plugin   # the config plugin the example's prebuild runs
cp example/.env.example example/.env                      # then set GOOGLE_MAPS_API_KEY
bun example prebuild
bun example ios                                           # or: bun example android
```

Apple Maps on iOS needs no key. Google Maps (Android, and the Google provider
on iOS) needs one: set `GOOGLE_MAPS_API_KEY`, or `GOOGLE_MAPS_IOS_API_KEY` and
`GOOGLE_MAPS_ANDROID_API_KEY` for platform-restricted keys, in
[`.env`](.env.example). The app reads them through the
[config plugin](../docs/guides/setup.md#config-plugin) at prebuild.

`bun example start` starts Metro for a build that is already installed.
[CONTRIBUTING.md](../CONTRIBUTING.md) covers the toolchain and the native
builds.
