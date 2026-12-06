import 'react-native-reanimated';
import { registerRootComponent } from 'expo';
import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import App from './App';
import { readLaunchArgumentConfig, readUrlConfig } from './bench/config';

// The map benchmark (docs/benchmarks.md) starts instead of the example app
// when iOS launch arguments or a `com.nitromaps.example://bench?…` link ask
// for it. `bench/config` imports only react-native; the benchmark itself
// (react-native-maps, react-native-clusterer, the frame recorder) is required
// on that path only, so the example app never loads it.
const launchConfig = readLaunchArgumentConfig();

registerRootComponent(function Root() {
  const [benchConfig, setBenchConfig] = useState(launchConfig);

  // Launch arguments win. Without them, a bench link starts the benchmark
  // whether it opened the app or arrived while the example was showing; once
  // the benchmark runs, later links are ignored.
  const benchRunning = benchConfig != null;
  useEffect(() => {
    if (benchRunning) {
      return;
    }
    let active = true;
    const open = (url) => {
      const config = active ? readUrlConfig(url) : null;
      if (config != null) {
        setBenchConfig(config);
      }
    };
    Linking.getInitialURL()
      .then(open)
      .catch(() => {});
    const subscription = Linking.addEventListener('url', (event) =>
      open(event.url),
    );
    return () => {
      active = false;
      subscription.remove();
    };
  }, [benchRunning]);

  if (benchConfig != null) {
    const { BenchApp } = require('./bench/BenchApp');
    return <BenchApp config={benchConfig} />;
  }
  return (
    <SafeAreaProvider>
      <App />
    </SafeAreaProvider>
  );
});
