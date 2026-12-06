# Setup

Apple Maps on iOS needs no setup. Google Maps (always on Android, and on iOS
with `provider="google"`) needs an API key, and showing the user's location
needs permission strings. In an Expo app the config plugin writes both; in a
bare React Native app you set them yourself.

## Expo

Expo needs a [development build](https://docs.expo.dev/develop/development-builds/introduction/);
Expo Go cannot load the native map. The supported Expo SDKs are listed in
[Compatibility](../compatibility.md).

### Config plugin

Add the plugin to `app.config.js`. This example reads the key from `process.env`.
Exported as a function, it receives your `app.json` config as `config` and keeps
it, plugins included; an exported object would replace it. In `app.json` alone,
write the same `plugins` entry with the key as a string. List the plugin in one
place only: it runs once, so the options of a second entry are ignored.

```js
/** @param {{ config: import('expo/config').ExpoConfig }} context */
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    [
      'react-native-better-maps',
      {
        googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY,
        locationPermission:
          'Allow $(PRODUCT_NAME) to use your location for map features.',
      },
    ],
  ],
});
```

| Option                     | Type              | Default | Description                                                                                                                                                                                                                                                                                                                                         |
| -------------------------- | ----------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `googleMapsApiKey`         | `string`          | —       | Shared fallback for iOS and Android when platform-specific keys are omitted.                                                                                                                                                                                                                                                                        |
| `iosGoogleMapsApiKey`      | `string`          | —       | Injects `GoogleMapsIosApiKey` into `Info.plist` and sets `betterMaps.iosGoogleProvider` in `Podfile.properties.json` so the Google Maps SDK is linked on iOS.                                                                                                                                                                                       |
| `androidGoogleMapsApiKey`  | `string`          | —       | Injects `com.google.android.geo.API_KEY` meta-data on Android.                                                                                                                                                                                                                                                                                      |
| `locationPermission`       | `string \| false` | —       | Foreground location message. Injects iOS `NSLocationWhenInUseUsageDescription` plus Android `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION`. Pass `false` or omit to skip, unless `locationAlwaysPermission` is set: background location needs them, so they are written anyway.                                                                |
| `locationAlwaysPermission` | `string \| false` | —       | Background location message. Injects iOS `NSLocationAlwaysAndWhenInUseUsageDescription` plus Android `ACCESS_BACKGROUND_LOCATION`; also adds the foreground permissions, and whenever `locationPermission` is not a string (omitted or `false`), iOS uses this message for `NSLocationWhenInUseUsageDescription` too. Pass `false` or omit to skip. |

Use `iosGoogleMapsApiKey` and `androidGoogleMapsApiKey` when each platform needs
a different restricted key.

Omitting Google Maps keys does not fail prebuild. Apple Maps works without a
key, but the Google Maps providers on iOS and Android need their platform keys
before they can render.

### Google Maps API key

**Local development.** Create a `.env` file (see `example/.env.example`) and
read it in `app.config.js` through `process.env.GOOGLE_MAPS_API_KEY`, as above:

```dotenv
GOOGLE_MAPS_API_KEY=your-google-maps-api-key
```

**EAS Build.** Store the key as an EAS secret and reference it the same way;
EAS injects secrets into the build environment:

```bash
eas secret:create --name GOOGLE_MAPS_API_KEY --value your-google-maps-api-key
```

**Expo's built-in config.** On Android you can use Expo's
`android.config.googleMaps.apiKey` instead of the plugin's key. Pick one
source, not both. It covers Android only: for the Google provider on iOS, also
set `iosGoogleMapsApiKey`, or prebuild removes the iOS key and the Google Maps
SDK linkage.

### Prebuild and run

`--clean` deletes the `ios` and `android` folders and generates them again, so
commit or move any changes you made in them by hand first. To keep them, run
`npx expo prebuild` without `--clean`.

```bash
npx expo prebuild --clean
npx expo run:ios      # or run:android
```

The plugin injects:

- **Android:** `com.google.android.geo.API_KEY` meta-data (when `googleMapsApiKey` or `androidGoogleMapsApiKey` is set) and location permissions (when location options are set)
- **iOS:** `GoogleMapsIosApiKey` in `Info.plist` and `betterMaps.iosGoogleProvider` in `Podfile.properties.json` (when `googleMapsApiKey` or `iosGoogleMapsApiKey` is set), plus location usage description strings (when location options are set)

On iOS, the API key and pod linkage are separate artifacts, and the plugin
keeps them in sync during prebuild. If you later remove the Google Maps keys
from the plugin config, run `expo prebuild` again to remove both
`GoogleMapsIosApiKey` and `betterMaps.iosGoogleProvider`, then `pod install` to
update the linked pods.

## Bare React Native

On iOS, `provider="google"` needs **two** host-app settings that the config plugin normally writes together:

1. **Runtime API key** — `GoogleMapsIosApiKey` in `Info.plist` (read when the map mounts).
2. **SDK linkage** — `"betterMaps.iosGoogleProvider": "true"` in `ios/Podfile.properties.json` (read by `react-native-better-maps.podspec` during `pod install` to add the `GoogleMaps` pod).

Configure both by hand:

```xml
<!-- Info.plist -->
<key>GoogleMapsIosApiKey</key>
<string>YOUR_API_KEY</string>
```

```json
{
  "betterMaps.iosGoogleProvider": "true"
}
```

Then run `pod install` from `ios/`.

On Android, add the key to `AndroidManifest.xml`, inside `<application>`:

```xml
<meta-data
  android:name="com.google.android.geo.API_KEY"
  android:value="YOUR_API_KEY" />
```

To show the user's location, add the permission strings the plugin's location
options would write: `NSLocationWhenInUseUsageDescription` (and
`NSLocationAlwaysAndWhenInUseUsageDescription` for background use) in
`Info.plist`, and `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` (plus
`ACCESS_BACKGROUND_LOCATION` for background use) in the Android manifest. The
app asks for the permission itself.
