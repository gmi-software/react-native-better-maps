import 'react-native-reanimated';
import { registerRootComponent } from 'expo';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import App from './App';
import { BenchApp } from './bench/BenchApp';
import { readLaunchArgumentConfig, readUrlConfig } from './bench/config';

// The map benchmark (docs/benchmarks.md) starts instead of the example app
// when iOS launch arguments or a `com.nitromaps.example://bench?…` link ask
// for it.
const launchConfig = readLaunchArgumentConfig();

registerRootComponent(function Root() {
  const [benchConfig, setBenchConfig] = useState(launchConfig);

  useEffect(() => {
    if (launchConfig != null) {
      return;
    }
    Linking.getInitialURL()
      .then((url) => {
        const config = readUrlConfig(url);
        if (config != null) {
          setBenchConfig(config);
        }
      })
      .catch(() => {});
  }, []);

  if (benchConfig != null) {
    return <BenchApp config={benchConfig} />;
  }
  return (
    <SafeAreaProvider>
      <App />
    </SafeAreaProvider>
  );
});
