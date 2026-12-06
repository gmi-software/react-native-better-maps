#!/usr/bin/env bun
/**
 * Runs the example app's map benchmark on an iOS simulator, one app launch
 * per library, and copies each launch's raw result into benchmarks/results/.
 *
 *   bun benchmarks/run-ios-sim.ts --udid <simulator> [options]
 *
 * Options:
 *   --libraries better,rnmaps   better | better-bulk | rnmaps (default better,rnmaps)
 *   --suite plain               plain | cluster | idle | census
 *   --markers 100,1000,2000     marker counts (suite default when left out)
 *   --runs 3 --warmups 1        measured and validation runs per count
 *   --phases camera,updates     or `none` for mount + memory only
 *   --launches 1                launches per library (memory: one mount each)
 *   --launcher agent-device     a command that takes `open <bundle> --relaunch
 *                               --launch-args …`, or `simctl`; the default
 *                               also gets `--platform ios --udid <udid>`, any
 *                               other command must already target <udid>
 *   --tag name                  added to the result file names
 *
 * Needs a Release build of the example app installed on the simulator (see
 * docs/benchmarks.md). The app runs the whole suite by itself after the
 * launch, writes Documents/bench-results/<session>.json and logs
 * BETTERMAPS_BENCH_DONE; this script waits for that line and copies the file.
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BUNDLE_ID = 'com.nitromaps.example';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const resultsDir = join(root, 'benchmarks', 'results');

function option(name: string, fallback?: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const udid = option('udid');
if (udid == null) {
  console.error(
    'usage: bun benchmarks/run-ios-sim.ts --udid <simulator> [options]',
  );
  process.exit(2);
}
const libraries = option('libraries', 'better,rnmaps')!.split(',');
const suite = option('suite', 'plain')!;
const markers = option('markers');
const runs = option('runs');
const warmups = option('warmups');
const phases = option('phases');
const mountWindowMs = option('mount-window-ms');
const launches = Number(option('launches', '1'));
const launcher = option('launcher', 'agent-device')!;
const tag = option('tag');
const timeoutMs = Number(option('timeout-ms', String(30 * 60_000)));

function run(command: string, args: string[]): string {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr}`);
  }
  return result.stdout.trim();
}

function packageVersion(path: string): string {
  return JSON.parse(readFileSync(join(root, path), 'utf8')).version;
}

function hostInfo() {
  const devices = JSON.parse(run('xcrun', ['simctl', 'list', 'devices', '-j']))
    .devices as Record<string, { udid: string; name: string }[]>;
  const [runtime, device] = Object.entries(devices)
    .flatMap(([key, list]) => list.map((entry) => [key, entry] as const))
    .find(([, entry]) => entry.udid === udid) ?? [
    'unknown',
    { name: 'unknown' },
  ];
  return {
    simulator: device.name,
    runtime: runtime.replace('com.apple.CoreSimulator.SimRuntime.', ''),
    xcode: run('xcodebuild', ['-version']).split('\n').join(' '),
    commit: run('git', ['-C', root, 'rev-parse', '--short', 'HEAD']),
    dirty: run('git', ['-C', root, 'status', '--porcelain']) !== '',
    versions: {
      'react-native-better-maps': packageVersion('package/package.json'),
      'react-native-maps': packageVersion(
        'example/node_modules/react-native-maps/package.json',
      ),
      'react-native-clusterer': packageVersion(
        'example/node_modules/react-native-clusterer/package.json',
      ),
      'react-native': packageVersion(
        'example/node_modules/react-native/package.json',
      ),
      expo: packageVersion('example/node_modules/expo/package.json'),
      'react-native-nitro-modules': packageVersion(
        'example/node_modules/react-native-nitro-modules/package.json',
      ),
    },
    launcher,
  };
}

function launchArgs(library: string, session: string): string[] {
  const settings: [string, string | undefined][] = [
    ['benchLibrary', library],
    ['benchSuite', suite],
    ['benchMarkers', markers],
    ['benchRuns', runs],
    ['benchWarmups', warmups],
    ['benchPhases', phases],
    ['benchMountWindowMs', mountWindowMs],
    ['benchSession', session],
  ];
  return settings.flatMap(([key, value]) =>
    value == null ? [] : [`-${key}`, value],
  );
}

function launch(args: string[]) {
  if (launcher === 'simctl') {
    // Fails when the app is not running, which is fine.
    spawnSync('xcrun', ['simctl', 'terminate', udid!, BUNDLE_ID]);
    run('xcrun', ['simctl', 'launch', udid!, BUNDLE_ID, ...args]);
    return;
  }
  // Without a target, agent-device may pick another booted simulator than
  // the one whose log this script reads.
  const target =
    launcher === 'agent-device' ? ['--platform', 'ios', '--udid', udid!] : [];
  run(launcher, [
    'open',
    BUNDLE_ID,
    '--relaunch',
    ...args.flatMap((arg) => ['--launch-args', arg]),
    ...target,
  ]);
}

/** Resolves with the DONE payload, or rejects on FATAL/ERROR or timeout. */
function waitForDone(session: string): {
  done: Promise<void>;
  stop: () => void;
} {
  const stream = spawn('xcrun', [
    'simctl',
    'spawn',
    udid!,
    'log',
    'stream',
    '--style',
    'ndjson',
    '--predicate',
    'eventMessage CONTAINS "BETTERMAPS_BENCH_"',
  ]);
  let buffer = '';
  let sessionSeen = false;
  const done = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), timeoutMs);
    stream.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const message: string | undefined = (() => {
          try {
            return JSON.parse(line).eventMessage;
          } catch {
            return undefined;
          }
        })();
        const match = message && /BETTERMAPS_BENCH_(\w+) (.*)$/.exec(message);
        if (!match) continue;
        const [, event, payload] = match;
        if (event === 'START') {
          sessionSeen = payload.includes(`"${session}"`);
        }
        if (!sessionSeen) continue;
        console.log(`  ${event} ${payload}`);
        if (event === 'DONE') {
          clearTimeout(timer);
          resolve();
        } else if (event === 'FATAL') {
          clearTimeout(timer);
          reject(new Error(payload));
        }
      }
    });
  });
  return { done, stop: () => stream.kill() };
}

// What the app would not start (example/bench/config.ts): an unknown library,
// or a session that is not a plain file name. It opens the example instead,
// which would leave this script waiting for its timeout.
const knownLibraries = ['better', 'better-bulk', 'rnmaps'];
const unknown = libraries.filter(
  (library) => !knownLibraries.includes(library),
);
if (unknown.length > 0) {
  console.error(
    `--libraries ${unknown.join(',')}: not one of ${knownLibraries.join(', ')}`,
  );
  process.exit(2);
}
// An unknown suite would run `plain` under the wrong name.
const knownSuites = ['plain', 'cluster', 'idle', 'census'];
if (!knownSuites.includes(suite)) {
  console.error(`--suite ${suite}: not one of ${knownSuites.join(', ')}`);
  process.exit(2);
}
if (tag != null && !/^[\w.-]+$/.test(tag)) {
  console.error(
    `--tag ${tag}: only letters, digits, _, . and - can name a session`,
  );
  process.exit(2);
}

mkdirSync(resultsDir, { recursive: true });
const host = hostInfo();
console.log(
  `${host.simulator} (${host.runtime}), ${host.xcode}, commit ${host.commit}`,
);

for (let launchIndex = 0; launchIndex < launches; launchIndex += 1) {
  for (const library of libraries) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const session = [suite, library, tag, stamp].filter(Boolean).join('-');
    console.log(`launch ${launchIndex + 1}/${launches}: ${session}`);
    const waiter = waitForDone(session);
    // log stream needs a moment to attach before the app logs START.
    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      launch(launchArgs(library, session));
      await waiter.done;
    } finally {
      waiter.stop();
    }
    const container = run('xcrun', [
      'simctl',
      'get_app_container',
      udid,
      BUNDLE_ID,
      'data',
    ]);
    const source = join(
      container,
      'Documents',
      'bench-results',
      `${session}.json`,
    );
    const target = join(resultsDir, `${session}.json`);
    copyFileSync(source, target);
    const result = JSON.parse(readFileSync(target, 'utf8'));
    writeFileSync(target, JSON.stringify({ ...result, host, launchIndex }));
    console.log(`  → ${target}`);
    // The app saves what it measured before a failure and still logs DONE:
    // keep the file, but do not pass a partial session off as complete.
    if (result.error != null) {
      console.error(`${session} failed: ${result.error}`);
      process.exit(1);
    }
  }
}
