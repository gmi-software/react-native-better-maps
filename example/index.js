import 'react-native-reanimated';
import { registerRootComponent } from 'expo';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import App from './App';
import { BenchScreen } from './bench/BenchScreen';
import { readBenchConfig } from './bench/config';

const benchConfig = readBenchConfig();

registerRootComponent(function Root() {
  if (benchConfig != null) {
    return <BenchScreen config={benchConfig} />;
  }
  return (
    <SafeAreaProvider>
      <App />
    </SafeAreaProvider>
  );
});
