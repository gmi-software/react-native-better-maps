# Benchmarks

`react-native-better-maps` vs `react-native-maps` 1.29.11 on Apple Maps, and
for clustering vs `react-native-maps` with `react-native-clusterer` 5.0.2,
on the iOS simulator.

No number in this document is estimated, but one is reconstructed: "All
drawn by" of the sessions here (see
[What each metric means](#what-each-metric-means)). Every figure comes from a
run of the scripts below, which write the raw JSON of each app launch to
`benchmarks/results/`. That directory is gitignored: the records behind these
tables are not in the repository, and running the scripts again takes new
measurements rather than reproducing these. Where something could not be
measured, it says so.

**These are simulator numbers, not device numbers.** The simulator runs on a
Mac's CPU and GPU at 60 Hz; an iPhone has a slower CPU, a 120 Hz display and
its own thermal limits. The comparison between the two libraries on the same
simulator is what the numbers are for; the absolute values will differ on a
phone.

## Setup

|                          |                                                                                                                            |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Date                     | 2026-12-06                                                                                                                 |
| react-native-better-maps | 1.2.1: library source as on `main` 8b9793a, before #232 (the benchmark changes nothing under `package/`)                   |
| react-native-maps        | 1.29.11, the version Expo SDK 58 pins                                                                                      |
| react-native-clusterer   | 5.0.2 (declares `react-native-nitro-modules` `^0.31.5`; builds and runs with 0.37.2)                                       |
| App                      | the example app: Expo 58.0.23, React Native 0.88.1, New Architecture, Hermes, Nitro 0.37.2; Release build, bundle embedded |
| Xcode                    | 27.2 (27B52)                                                                                                               |
| Simulator                | iPhone 18 Pro, iOS 27.2; the display link runs at 60 Hz                                                                    |
| Host                     | Apple M5 Pro, 24 GB, macOS 26.6                                                                                            |

Both libraries draw with MapKit (`provider="apple"` in better-maps, no
`provider` in react-native-maps), and both draw a default marker as an
`MKMarkerAnnotationView` (better-maps through its subclass
`NitroPinAnnotationView`), so the pins look the same.

## Harness

The example app has a benchmark mode (`example/bench/`), selected by iOS
launch arguments (`-benchLibrary better -benchSuite plain …`) or a deep link
(`com.nitromaps.example://bench?library=better&suite=plain`). One launch runs
a whole suite for one library and remounts the map between runs, so the
launcher is never inside a measured window and each library has a process of
its own (no shared caches). The host script `benchmarks/run-ios-sim.ts`
launches the app through `agent-device`, waits for the app's
`BETTERMAPS_BENCH_DONE` log line and copies the result file out of the app's
container.

Each run, for every marker count:

1. **Idle** 1.5 s with no map, then a memory read.
2. **Mount**: the map with N markers is mounted in one state change; main-thread
   frames and JS frames are recorded for 6 s (cluster suite: 10 s), and the
   number of visible annotation views is polled every 100 ms.
3. **Camera path**: three `animateCamera` legs from the ref, each given a 2 s
   window, frames recorded throughout.
4. **Updates** (plain markers only): 10% of the markers move every 100 ms for
   3 s through React state, frames recorded for those 3 s plus 1 s.
5. **Unmount**, then a memory read 2 s later.

The first run of each marker count is a **validation run**: it also takes a
full census of what MapKit holds (every `MKAnnotationView`, visible and in
bounds, with the coordinates of every annotation) every 200 ms during the
mount, at the end of each camera leg and before each update tick. That census
costs main-thread time, so validation runs are left out of every number; they
check that the measured runs measure what they claim. Then come 3 measured
runs; the tables show their **median and min–max**.

Before the measured launches, a warm-up launch of `better` and of `rnmaps`
for each suite ran and was discarded: the first launch after installing the
app is slow (MapKit and tile caches are cold).

Memory has launches of its own: one mount per launch (no validation run, no
camera or update phase), three launches per library and marker count, so the
"before" read is a fresh process every time.

### Data

- **Plain markers**: N = 100, 1,000 and 2,000 seeded positions around Warsaw,
  within ±0.025° latitude and ±0.02° longitude, framed by a region of
  0.06° × 0.05° (better-maps: `region`; react-native-maps: `initialRegion`).
  The view's latitude span stays under 0.08°, below which better-maps shows
  every marker in view up to 2,000; a wider view, or more than 2,000 markers
  in view, makes it draw a subset (one per grid cell above 500 markers). The
  census confirmed every measured run drew all N markers in both libraries.
- **Clustering**: N = 5,000 and 20,000 positions spread over ±0.25° × ±0.4°
  around Warsaw, denser in the middle, framed by a region of 0.6° × 1.0°.

### Variants

| Name in the tables | Library                       | Markers given as                                                                                                                                                                             |
| ------------------ | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `better`           | react-native-better-maps      | `<Marker coordinate>` children, as react-native-maps code does                                                                                                                               |
| `better-bulk`      | react-native-better-maps      | the `markers` prop (an array of `{ id, coordinate }`), which its docs recommend for thousands of markers                                                                                     |
| `rnmaps`           | react-native-maps             | `<Marker coordinate>` children                                                                                                                                                               |
| `better` (cluster) | react-native-better-maps      | `markers` prop with `clusteringEnabled`; default badge                                                                                                                                       |
| `rnmaps` (cluster) | react-native-maps + clusterer | `useClusterer(data, windowSize, region)` with the region from `onRegionChangeComplete`, one `<Marker>` per point or cluster, a React view as the cluster badge; default Supercluster options |

The headline comparison is `better` against `rnmaps`: the same JSX, children
against children. `better-bulk` is an extra column.

### What each metric means

| Metric                                 | How                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Caveat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| JS render+commit of markers            | Native clock at the start of the render of the component that renders the markers, to its `useLayoutEffect`, which runs once the whole subtree, Fabric layout included, has committed                                                                                                                                                                                                                                                                                           | react-native-maps renders `MapView` children only after the native map reports `onMapReady`, so its markers commit in a second, later commit; this times that commit. It does not include work Fabric or Nitro do afterwards on the main thread.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| JS, first commit                       | `setState` that mounts the map to its first commit                                                                                                                                                                                                                                                                                                                                                                                                                              | For better-maps this includes the markers; for react-native-maps it is the empty map. In the cluster suite it includes `useClusterer`'s first Supercluster load.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| All drawn by                           | The first poll from which the number of visible `MKAnnotationView`s stayed at the last poll's count (for counts 0, 1, 0, 1: the last poll), at the time the main thread counted them. JS waits 100 ms after each count returns and starts another wait only while more than 100 ms of the mount window remain, so the last count falls in the window's final 100 ms, or later if it is delayed. A last count of 0 gives no time, and a map with markers then gets no "Settled". | Coarse: polls are at least 100 ms apart, more when the main thread delays a count, so the markers may have been drawn up to one gap earlier, and views that appear after the last poll are not counted. Counts views MapKit shows (not hidden, alpha > 0), not pixels. Reconstructed for the sessions below, which stamped a poll when JS asked for it and did not record when the main thread counted. The tables use the request time, or the end of the long main-thread frame the request fell in (the main thread was stuck), so a value can be early or late by an amount these results cannot bound. "Settled" uses it only where it is the later of the two (100 markers, clusters). As a comparison of dating rules, not a bound: dating every poll at the end of the display-link interval it fell in would move "Settled" by at most 17 ms in any run. |
| Main thread quiet from                 | Start of the first 1 s span, after the markers committed, with no main-thread frame longer than 1.5× the display interval                                                                                                                                                                                                                                                                                                                                                       | Frames come from a `CADisplayLink` on the main thread: a long interval is a stalled main thread. MapKit renders tiles and pins off the main thread, so this is not "pixels done".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| **Settled**                            | The later of "all drawn by" and "main thread quiet from"                                                                                                                                                                                                                                                                                                                                                                                                                        | The comparable end point of a mount.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Worst frame, long frames, main blocked | Display-link intervals over the window: the longest; the count longer than 1.5× the display interval; the sum of time beyond the display interval                                                                                                                                                                                                                                                                                                                               | Absolute counts, not percentages, so windows of equal length compare. Counted from the start of the window: a first callback more than one display interval late makes the wait before it a frame.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| JS blocked, JS long frames             | The same over `requestAnimationFrame` stamps on the JS thread                                                                                                                                                                                                                                                                                                                                                                                                                   | JS-thread availability, not UI smoothness. Counted from the start of the window as above, so JS work that runs before the first callback (a first render) is in it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| p50 / p95 / p99 while animating        | Display-link intervals during each camera leg's animation (leg start to its duration + 250 ms)                                                                                                                                                                                                                                                                                                                                                                                  |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Dropped frames                         | Display refreshes that passed without a main-thread frame                                                                                                                                                                                                                                                                                                                                                                                                                       |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| onMapReady at                          | Mount to the library's `onMapReady`                                                                                                                                                                                                                                                                                                                                                                                                                                             | Not comparable. react-native-maps' native map reports MapKit's `mapViewWillStartRenderingMap`; its `MapView` then renders the markers and calls the `onMapReady` prop in the `setState` callback, after that React commit, so the callback timed here follows the markers' commit. better-maps calls it after the map finished loading or rendering. Neither says when MapKit has drawn the pins. Left out of the tables here; `summarize.ts` prints it.                                                                                                                                                                                                                                                                                                                                                                                                          |
| Memory                                 | `phys_footprint` of the app process (`task_info`), the number Xcode's memory gauge and jetsam use, read in the app                                                                                                                                                                                                                                                                                                                                                              | Simulator process on a Mac: fine for comparing the two libraries, not a device number. Includes the React Native runtime and MapKit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |

## Results

All numbers in the tables below: medians of the 3 measured runs of the first
session (2026-12-06, `better` launched first), min–max in brackets. The three
runs of a cell come from one launch, so the brackets show the spread within a
process, not between launches. A second session with the library order
reversed checks which differences hold: see [Repeatability](#repeatability);
the text below claims only those.

Both sessions ran the library source of `main` 8b9793a. The first ran the
harness before it was committed, the second the harness as committed here
(before two comment fixes); each result file records the commit and whether
the tree was clean. One later session on `main` 8d4abc0 is compared with them
in [Re-run on main after #232](#re-run-on-main-after-232).

Every table is derived from the raw results by `benchmarks/summarize.ts`. Two
of its definitions were corrected after the sessions ran, and the tables were
re-derived from the same results: a window's frames now count from the
window's start (before, work that held a thread until its first callback was
missed), and a draw poll asked for during a long main-thread frame is dated
to that frame's end (a reconstruction, see the metric table). "All drawn by"
moved later, by up to 2× at 1,000–2,000
markers, and "JS blocked" at a cluster mount moved up, most for
react-native-maps (203 instead of 50 ms at 20,000 points). No "Settled" value
and no number in the repeatability tables changed. The app now stamps draw
polls on the main thread and checks each marker state by comparing every
coordinate MapKit holds, not their sum (two update states share a sum);
these sessions ran before that.

### Noise floor

With no interaction, the simulator's main thread is clean: in the idle suite,
after the warm-up, no frame was longer than 1.5× the display interval in 5 s
without a map nor in 10 s with a static map of 2,000 markers, in any of the
three variants (`benchmarks/results/idle-*.json`). The `agent-device`
launcher, which drives the simulator through XCTest, leaves the app alone once
the launch returns. The JS thread's `requestAnimationFrame` intervals jitter by
under 1 ms, which adds up to about 5 ms of "JS blocked" per second of
recording (about 25–30 ms in a 6 s window) with no long JS frame. The idle
suite does not run the 100 ms poll of visible annotation views that every
mount window has, so that poll's cost is not in this floor; it runs the same
way for every library.

### Plain markers: mount

| Markers | Library       | JS render+commit of markers (ms) | Markers committed at (ms) | All drawn by (ms) |     Settled (ms) | Worst main frame (ms) | Main blocked (ms) | JS blocked (ms) |
| ------- | ------------- | -------------------------------: | ------------------------: | ----------------: | ---------------: | --------------------: | ----------------: | --------------: |
| 100     | `better`      |                    1.4 (1.3–1.6) |                   2 (2–2) |     111 (110–112) |    111 (110–112) |            59 (40–63) |        67 (33–83) |      29 (22–39) |
| 100     | `better-bulk` |                    0.5 (0.3–0.9) |                   1 (0–1) |     109 (109–112) |    109 (109–112) |            45 (36–62) |        33 (33–67) |      34 (22–36) |
| 100     | `rnmaps`      |                    1.4 (1.2–1.4) |               58 (57–538) |     110 (109–668) |    219 (203–694) |           64 (62–534) |       83 (83–551) |      34 (22–46) |
| 1,000   | `better`      |                    3.2 (3.1–6.7) |                   3 (3–7) |     236 (139–600) | 1268 (1234–1745) |         122 (102–330) |     300 (233–737) |      48 (36–74) |
| 1,000   | `better-bulk` |                    2.9 (1.0–3.0) |                   3 (1–3) |     148 (136–154) | 1214 (1189–1238) |         122 (112–122) |     269 (233–269) |      46 (37–53) |
| 1,000   | `rnmaps`      |                 11.9 (11.8–14.0) |                67 (62–84) |     154 (141–234) | 1136 (1109–1148) |           92 (67–101) |     170 (156–183) |      46 (42–68) |
| 2,000   | `better`      |                  10.7 (9.2–10.8) |                 11 (9–11) |     222 (209–227) | 1155 (1142–1411) |         196 (191–225) |     467 (450–467) |      61 (51–75) |
| 2,000   | `better-bulk` |                    3.4 (3.2–5.3) |                   3 (3–5) |     226 (194–241) | 1159 (1150–1419) |         174 (170–200) |     467 (452–483) |      53 (50–67) |
| 2,000   | `rnmaps`      |                 26.6 (26.3–31.1) |               93 (89–129) |     278 (267–286) | 1284 (1265–1298) |         141 (140–155) |     334 (333–334) |     89 (71–113) |

- **JS**: rendering and committing the markers takes better-maps 2.2–3.7×
  less JS time at 1,000 and 2,000 (`<Marker>` children are collected into one
  array prop on one native view), and 4.1–7.8× less with the `markers` prop
  (ranges over both sessions).
  At 100 markers the two are equal.
- **react-native-maps commits its markers 58–93 ms after the mount**:
  `MapView` renders its children only once the native map has reported
  `onMapReady`. better-maps commits them with the map (its native side, too,
  adds them to MapKit once the map is ready).
- **Settled** (everything drawn and the main thread quiet for 1 s) is the
  comparable end point: 111 vs 219 ms at 100 markers, in both sessions. At
  1,000 and 2,000 both libraries take 1.1–1.4 s and neither is consistently
  ahead: better-maps was 12% slower at 1,000 and 10% faster at 2,000 in the
  first session, even at 1,000 and 8% slower at 2,000 in the second. Most of
  that time does not depend on the library.
- **The main thread does more work in better-maps at 1,000 and 2,000
  markers**, in both sessions: 300 vs 170 ms and 467 vs 334 ms blocked here,
  238 vs 221 ms and 467 vs 333 ms in the second session, with a worse worst
  frame. See [where better-maps is not faster](#where-better-maps-is-not-faster).
- Every measured run drew all N markers in both libraries (census after the
  mount window).

### Plain markers: camera path

Three legs: zoom in to the north-east (5 km altitude), pan to the south-west,
zoom back out to the mount framing (13.9 km); the view stays under 0.08° of
latitude. react-native-maps 1.29.11 on iOS ignores the `duration` given to
`animateCamera` (`RNMapsMapView` calls `setCamera:animated:YES`), so MapKit
picks one; better-maps was given the durations MapKit picked (550, 300 and
550 ms), and "legs took" shows both ran alike: the time from the call to
better-maps' promise resolving, or to react-native-maps'
`onRegionChangeComplete`. In the validation runs both libraries had the same
markers in view at the end of each leg (18–24, 233–242 and 478–491 on the
zoomed-in legs, within 2 of each other).

| Markers | Library       | p95 / p99 while animating (ms) | Long frames | Dropped frames | Worst frame (ms) | Main blocked (ms) |  Legs took (ms) |
| ------- | ------------- | -----------------------------: | ----------: | -------------: | ---------------: | ----------------: | --------------: |
| 100     | `better`      |                    16.7 / 34.7 |     2 (2–4) |        2 (2–7) |       37 (33–58) |       39 (33–117) | 585 / 335 / 583 |
| 100     | `better-bulk` |                    16.7 / 33.3 |     2 (1–2) |        2 (1–2) |       33 (33–37) |        33 (17–37) | 584 / 320 / 572 |
| 100     | `rnmaps`      |                    16.7 / 16.7 |     1 (1–2) |        1 (1–2) |       33 (33–37) |        20 (17–33) | 551 / 304 / 555 |
| 1,000   | `better`      |                    25.3 / 42.2 |  11 (11–11) |     14 (12–18) |      49 (49–100) |     233 (206–301) | 563 / 326 / 573 |
| 1,000   | `better-bulk` |                    19.7 / 42.4 |   10 (8–10) |     13 (11–16) |       55 (45–92) |     217 (190–269) | 568 / 325 / 572 |
| 1,000   | `rnmaps`      |                    16.7 / 33.3 |     6 (5–7) |        6 (5–7) |       38 (36–38) |      103 (88–128) | 550 / 289 / 554 |
| 2,000   | `better`      |                    33.3 / 48.4 |  14 (14–15) |     23 (23–25) |       71 (66–71) |     394 (392–420) | 560 / 330 / 575 |
| 2,000   | `better-bulk` |                    33.3 / 47.5 |  15 (14–16) |     25 (22–26) |       73 (70–77) |     417 (369–428) | 559 / 341 / 574 |
| 2,000   | `rnmaps`      |                    16.7 / 33.3 |     7 (6–8) |     14 (14–14) |       80 (79–83) |     233 (233–237) | 563 / 306 / 557 |

better-maps drops more frames while the camera moves with 1,000 or 2,000
markers: 11 vs 6 and 14 vs 7 long frames, p95 frame 25–33 ms against 16.7 ms,
and 1.4–2.3× the main-thread time blocked across both sessions. Above 500 markers better-maps
picks the markers to show for the viewport (a spatial index queried off the
main thread) and, from the moment a camera move starts, refreshes that set
every 100 ms, adding and removing annotations on the main thread
(`AppleMapProviderAdapter.startLiveClustering`); react-native-maps hands
MapKit all of them once. At 100 markers that path is off and the two are
within a frame of each other. Neither library's JS thread had a long frame:
both animate natively.

### Plain markers: updates

10% of the markers move every 100 ms for 3 s (30 updates through React
state), recorded for 4 s. In the validation runs, all 29 checked states had
reached MapKit (the coordinates of every annotation summed and compared)
before the next update, in every variant.

| Markers | Library       | JS per update, p50 (ms) | JS per update, max (ms) | Main frames (of 240) | Long frames | Worst frame (ms) | Main blocked (ms) |
| ------- | ------------- | ----------------------: | ----------------------: | -------------------: | ----------: | ---------------: | ----------------: |
| 100     | `better`      |           0.5 (0.5–0.9) |           2.1 (1.2–3.2) |        235 (235–235) |     0 (0–0) |       17 (17–17) |           0 (0–0) |
| 100     | `better-bulk` |           0.7 (0.6–0.7) |           1.9 (1.0–2.5) |        235 (234–235) |     0 (0–0) |       17 (17–17) |           0 (0–0) |
| 100     | `rnmaps`      |           1.4 (1.4–1.8) |           2.6 (2.4–3.4) |        235 (235–235) |     0 (0–0) |       17 (17–17) |           0 (0–0) |
| 1,000   | `better`      |           2.9 (2.9–3.0) |          6.1 (5.4–13.6) |        223 (221–223) |   10 (8–11) |       47 (43–57) |     212 (189–218) |
| 1,000   | `better-bulk` |           1.3 (1.2–1.4) |           4.3 (3.1–4.4) |        225 (222–227) |    9 (7–10) |       48 (38–56) |     172 (122–222) |
| 1,000   | `rnmaps`      |           6.4 (5.9–6.7) |        11.3 (11.3–13.5) |        228 (227–228) |     6 (6–8) |       41 (35–43) |     136 (105–137) |
| 2,000   | `better`      |           4.8 (4.8–5.0) |           7.0 (5.9–7.2) |        190 (188–190) |  33 (32–35) |       77 (77–78) |     747 (746–770) |
| 2,000   | `better-bulk` |           1.9 (1.8–1.9) |           3.4 (2.8–3.9) |        190 (190–191) |  33 (33–33) |       77 (76–77) |     747 (743–752) |
| 2,000   | `rnmaps`      |        12.9 (12.1–13.0) |        16.4 (16.4–17.9) |        200 (199–204) |  30 (26–30) |       85 (73–85) |     585 (500–589) |

At 1,000 and 2,000 markers better-maps needs 2.2–2.7× less JS per update
with `<Marker>` children and 4.7–6.9× less with the `markers` prop (both
sessions). Its main thread does more:
at 2,000 markers 747 vs 585 ms of 4 s blocked (33 vs 30 long frames), and
782 vs 593 ms in the second session. At 1,000 it was 212 vs 136 ms here but
206 vs 200 ms in the second session. Every better-maps update hands native code the whole
marker array, which it fingerprints and, above 500 markers, re-indexes and
diffs before moving the annotations that changed; Fabric updates only the
marker views whose props changed (100 or 200 here). This is read from the
code, not profiled.

### Clustering

better-maps `clusteringEnabled` with the `markers` prop, against
react-native-maps with react-native-clusterer as its README sets it up. The
two cluster differently: Supercluster's 40 px radius on 512 px tiles comes to
roughly 44–78 pt on this screen (computed from the zooms `geo-viewport` picks
for these regions, not measured), better-maps groups into 64 pt grid cells and
merges overlapping badges. At the mount framing they draw about the same
number of clusters (6 vs 7, 9 vs 8); zoomed in they do not: on the first two
camera legs better-maps drew 51–68 annotations, react-native-clusterer 5–9
(validation-run census).

| Points | Library  | JS, first commit (ms) | All drawn by (ms) |  Settled (ms) | Worst main frame (ms) | Main blocked (ms) | JS blocked (ms) | Drawn |
| ------ | -------- | --------------------: | ----------------: | ------------: | --------------------: | ----------------: | --------------: | ----: |
| 5,000  | `better` |        8.2 (5.9–13.2) |     141 (127–239) | 209 (141–239) |           56 (35–102) |       83 (35–104) |      48 (44–50) |     6 |
| 5,000  | `rnmaps` |       14.2 (7.0–17.0) |     122 (121–122) | 221 (204–221) |            70 (54–70) |        87 (83–87) |      68 (63–99) |     7 |
| 20,000 | `better` |      31.1 (23.1–34.1) |     174 (165–185) | 174 (165–185) |            36 (35–42) |        36 (35–51) |      64 (43–72) |     9 |
| 20,000 | `rnmaps` |      47.1 (40.5–47.2) |     159 (153–172) | 252 (248–261) |            61 (59–61) |        83 (83–83) |   203 (163–205) |     8 |

At 20,000 points better-maps settles 78 ms sooner (174 vs 252 ms; 263 vs
441 ms in the second session) with less than half the main-thread time
blocked (36 vs 83 ms; 67 vs 300 ms); react-native-clusterer's
first commit carries its Supercluster load and its markers wait for
`onMapReady`. `useClusterer` 5.0.2 passes a built index to `useState`, not a
function that builds it, so it indexes every point on every render of the
component, and once more in an effect after the mount. That work keeps the
JS thread blocked for 203 ms of the mount at 20,000 points against 64 ms for
better-maps (227 vs 71 ms in the second session), most of it before the
first frame after the mount. At 5,000 points better-maps settled sooner in
both sessions, by 12 ms here and by 219 ms in the second. The 12 ms is smaller than the 17 ms by which another way of dating these draw polls moves "Settled" (see the metric table), so the first session alone does not decide that comparison. A third session on current `main` did not reproduce the 20,000
point lead: see [Re-run on main after #232](#re-run-on-main-after-232).

| Points | Library  | p95 / p99 while animating (ms) | Long frames | Dropped frames | Worst frame (ms) | Main blocked (ms) | JS long frames |   Legs took (ms) |
| ------ | -------- | -----------------------------: | ----------: | -------------: | ---------------: | ----------------: | -------------: | ---------------: |
| 5,000  | `better` |                    16.7 / 39.9 |     5 (5–7) |        8 (6–8) |       43 (43–61) |     133 (102–133) |        0 (0–0) | 832 / 805 / 1102 |
| 5,000  | `rnmaps` |                    16.7 / 36.4 |     5 (3–6) |        5 (4–7) |       43 (39–44) |       83 (70–117) |        1 (0–1) | 802 / 803 / 1289 |
| 20,000 | `better` |                    33.3 / 44.0 |  10 (10–12) |     12 (12–14) |       50 (46–55) |     205 (203–234) |        0 (0–0) | 819 / 808 / 1102 |
| 20,000 | `rnmaps` |                    16.7 / 33.3 |     4 (4–4) |        5 (4–5) |       45 (41–47) |        83 (67–85) |        4 (3–4) | 801 / 803 / 1304 |

The camera numbers do not compare like for like. better-maps re-clusters while
the camera moves and, zoomed in, keeps 7–10× more annotations on screen;
react-native-clusterer re-clusters once per leg, after
`onRegionChangeComplete`, and shows the old clusters during the move.
better-maps had more long frames at 20,000 points in both sessions (10 vs 4,
12 vs 6) and blocked its main thread longer at 5,000 in both (133 vs 83 ms,
167 vs 100 ms); at 20,000 it blocked longer in the first session (205 vs
83 ms) and shorter in the second (241 vs 270 ms). MapKit took about 1.3 s for react-native-maps' last leg, which
better-maps was given as 1,070 ms.

### Memory

`phys_footprint` read in the app: before the mount (a fresh process each
launch), at the end of the mount window, and 2 s after unmounting. One mount
per launch, three launches per row.

| Markers | Library       | Before mount (MB) | After the 6 s mount window (MB) |         Growth (MB) | 2 s after unmount (MB) |
| ------- | ------------- | ----------------: | ------------------------------: | ------------------: | ---------------------: |
| 0       | `better`      |  64.5 (64.5–64.8) |             142.5 (142.4–144.4) |    78.0 (77.6–79.9) |    109.4 (109.1–111.5) |
| 0       | `better-bulk` |  64.6 (64.5–64.8) |             142.0 (141.5–142.5) |    77.4 (76.9–77.7) |    109.2 (108.6–109.2) |
| 0       | `rnmaps`      |  64.5 (64.5–64.5) |             133.5 (133.2–139.0) |    69.0 (68.7–74.4) |       72.4 (72.4–75.3) |
| 100     | `better`      |  64.4 (64.3–64.8) |             148.4 (144.2–153.1) |    84.1 (79.4–88.7) |    119.5 (113.8–125.3) |
| 100     | `better-bulk` |  64.8 (64.5–64.8) |             144.2 (143.9–144.5) |    79.4 (79.4–79.7) |    110.2 (109.9–110.6) |
| 100     | `rnmaps`      |  64.5 (64.5–64.6) |             136.0 (135.5–136.4) |    71.6 (70.9–71.9) |    106.6 (106.5–106.9) |
| 1,000   | `better`      |  64.5 (64.4–64.7) |             158.8 (158.2–158.8) |    94.1 (93.7–94.3) |    111.5 (111.3–111.7) |
| 1,000   | `better-bulk` |  64.5 (64.5–64.8) |             158.4 (158.4–158.8) |    93.9 (93.7–94.2) |    111.5 (111.4–111.5) |
| 1,000   | `rnmaps`      |  64.6 (64.3–64.7) |             160.8 (160.3–160.9) |    96.1 (95.6–96.6) |    116.1 (116.0–116.6) |
| 2,000   | `better`      |  64.5 (64.3–64.7) |             176.6 (175.0–176.8) | 111.9 (110.8–112.3) |    114.1 (112.1–126.0) |
| 2,000   | `better-bulk` |  64.6 (64.5–64.7) |             174.8 (174.3–176.4) | 110.3 (109.8–111.6) |    111.8 (111.6–113.3) |
| 2,000   | `rnmaps`      |  64.5 (64.3–64.5) |             188.8 (188.6–188.9) | 124.5 (124.1–124.5) |    146.3 (146.2–146.3) |

| Points | Library  | Before mount (MB) | After the 10 s mount window (MB) |      Growth (MB) | 2 s after unmount (MB) |
| ------ | -------- | ----------------: | -------------------------------: | ---------------: | ---------------------: |
| 5,000  | `better` |  64.4 (64.4–64.6) |              134.2 (128.8–135.0) | 69.6 (64.4–70.6) |       99.0 (98.6–99.2) |
| 5,000  | `rnmaps` |  64.5 (64.5–64.6) |              127.9 (127.9–156.6) | 63.4 (63.4–92.0) |       79.5 (79.1–89.1) |
| 20,000 | `better` |  66.5 (66.4–66.5) |              163.7 (163.3–164.0) | 97.2 (96.9–97.5) |    112.7 (112.7–112.8) |
| 20,000 | `rnmaps` |  66.3 (66.0–66.5) |              148.5 (144.7–150.2) | 82.1 (78.6–83.7) |    101.3 (101.1–103.3) |

- An empty better-maps map costs about 9 MB more than an empty
  react-native-maps one (78 vs 69 MB of growth).
- The markers themselves cost better-maps less from 1,000 up: 2,000 markers
  add 34 MB over the empty map in better-maps and 55 MB in react-native-maps,
  so with 2,000 markers better-maps ends 12 MB lower (176.6 vs 188.8 MB).
- With clustering better-maps uses 6–15 MB more (134 vs 128 MB at 5,000
  points, 164 vs 149 MB at 20,000).
- 2 s after unmounting, better-maps leaves more allocated with an empty map
  (109 vs 72 MB), with 100 markers (120 vs 107 MB) and with clusters (99 vs
  80 MB, 113 vs 101 MB); at 1,000 markers the two are close (112 vs 116 MB)
  and at 2,000 react-native-maps leaves more (146 vs 114 MB). This is not a
  leak test (MapKit keeps caches, and 2 s is short), but in every row the
  direction held in all three launches.

### Repeatability

After the first session and the memory launches, the plain and cluster
suites ran again, the same build on the same simulator with no new warm-up,
with the library order reversed (`rnmaps` first). Medians of each session, first / second:

| Metric                                  |      N | `better` 1st / 2nd | `rnmaps` 1st / 2nd | Lower in both sessions (by 5% or more)                 |
| --------------------------------------- | -----: | -----------------: | -----------------: | ------------------------------------------------------ |
| Mount: JS render+commit of markers (ms) |  1,000 |          3.2 / 6.1 |        11.9 / 13.2 | better-maps                                            |
| Mount: JS render+commit of markers (ms) |  2,000 |        10.7 / 10.2 |        26.6 / 26.4 | better-maps                                            |
| Mount: settled (ms)                     |    100 |          111 / 110 |          219 / 235 | better-maps                                            |
| Mount: settled (ms)                     |  1,000 |        1268 / 1187 |        1136 / 1178 | neither: within 5% in one session                      |
| Mount: settled (ms)                     |  2,000 |        1155 / 1444 |        1284 / 1332 | neither: flipped                                       |
| Mount: main blocked (ms)                |  1,000 |          300 / 238 |          170 / 221 | react-native-maps                                      |
| Mount: main blocked (ms)                |  2,000 |          467 / 467 |          334 / 333 | react-native-maps                                      |
| Camera: long frames                     |  1,000 |            11 / 11 |              6 / 7 | react-native-maps                                      |
| Camera: long frames                     |  2,000 |            14 / 15 |              7 / 9 | react-native-maps                                      |
| Camera: main blocked (ms)               |  1,000 |          233 / 227 |          103 / 167 | react-native-maps                                      |
| Camera: main blocked (ms)               |  2,000 |          394 / 441 |          233 / 318 | react-native-maps                                      |
| Updates: JS per update, p50 (ms)        |  1,000 |          2.9 / 3.8 |          6.4 / 8.6 | better-maps                                            |
| Updates: JS per update, p50 (ms)        |  2,000 |          4.8 / 5.5 |        12.9 / 13.0 | better-maps                                            |
| Updates: main blocked (ms)              |  1,000 |          212 / 206 |          136 / 200 | neither: within 5% in one session                      |
| Updates: main blocked (ms)              |  2,000 |          747 / 782 |          585 / 593 | react-native-maps                                      |
| Clusters: JS, first commit (ms)         | 20,000 |        31.1 / 33.0 |        47.1 / 36.8 | better-maps                                            |
| Clusters: settled (ms)                  |  5,000 |          209 / 159 |          221 / 378 | better-maps (the 1st within the draw-time uncertainty) |
| Clusters: settled (ms)                  | 20,000 |          174 / 263 |          252 / 441 | better-maps                                            |
| Clusters: main blocked at mount (ms)    | 20,000 |            36 / 67 |           83 / 300 | better-maps                                            |
| Clusters: JS blocked at mount (ms)      | 20,000 |            64 / 71 |          203 / 227 | better-maps                                            |
| Clusters: camera long frames            |  5,000 |              5 / 7 |              5 / 5 | neither: within 5% in one session                      |
| Clusters: camera long frames            | 20,000 |            10 / 12 |              4 / 6 | react-native-maps                                      |
| Clusters: camera main blocked (ms)      |  5,000 |          133 / 167 |           83 / 100 | react-native-maps                                      |
| Clusters: camera main blocked (ms)      | 20,000 |          205 / 241 |           83 / 270 | neither: flipped                                       |

"Within 5%" counts as a tie. JS time per marker commit or update, settling
100 plain markers, settling clusters and JS blocked at a 20,000-point cluster
mount held in both sessions in better-maps' favour; main-thread blocking with 1,000–2,000 plain markers
(mount, camera, updates at 2,000) and camera long frames held in
react-native-maps' favour. Settling 1,000–2,000 plain markers did not hold
either way. Absolute values moved by up to 75% between sessions for the same
library (react-native-maps' 20,000-point cluster mount: 252 and 441 ms), so
read a single session's brackets as the floor of the uncertainty, not its
size.

### Re-run on main after #232

One more session ran on the library source of `main` 8d4abc0, which adds
#232 (clustering keeps only the grid cells around the screen), from commit
fc455be of the benchmark branch: the same Release build settings, a new
iPhone 18 Pro simulator on iOS 27.2, warm-up launches first, then the idle,
plain and cluster suites in the order `better`, `rnmaps`, `better-bulk`. No
memory launches. The idle suite again had no long frame. Medians, first /
second / this session:

| Metric                                  |      N | `better` 1st / 2nd / 3rd | `rnmaps` 1st / 2nd / 3rd | Lower in all three (by 5% or more)                     |
| --------------------------------------- | -----: | -----------------------: | -----------------------: | ------------------------------------------------------ |
| Mount: JS render+commit of markers (ms) |  1,000 |          3.2 / 6.1 / 6.0 |       11.9 / 13.2 / 18.0 | better-maps                                            |
| Mount: JS render+commit of markers (ms) |  2,000 |       10.7 / 10.2 / 11.4 |       26.6 / 26.4 / 27.0 | better-maps                                            |
| Mount: settled (ms)                     |    100 |          111 / 110 / 112 |          219 / 235 / 256 | better-maps                                            |
| Mount: settled (ms)                     |  1,000 |       1268 / 1187 / 1224 |       1136 / 1178 / 1161 | neither                                                |
| Mount: settled (ms)                     |  2,000 |       1155 / 1444 / 1189 |       1284 / 1332 / 1334 | neither                                                |
| Mount: main blocked (ms)                |  1,000 |          300 / 238 / 250 |          170 / 221 / 170 | react-native-maps                                      |
| Mount: main blocked (ms)                |  2,000 |          467 / 467 / 486 |          334 / 333 / 323 | react-native-maps                                      |
| Camera: long frames                     |  1,000 |             11 / 11 / 13 |                6 / 7 / 8 | react-native-maps                                      |
| Camera: long frames                     |  2,000 |             14 / 15 / 15 |                7 / 9 / 9 | react-native-maps                                      |
| Camera: main blocked (ms)               |  1,000 |          233 / 227 / 295 |          103 / 167 / 205 | react-native-maps                                      |
| Camera: main blocked (ms)               |  2,000 |          394 / 441 / 540 |          233 / 318 / 271 | react-native-maps                                      |
| Updates: JS per update, p50 (ms)        |  1,000 |          2.9 / 3.8 / 3.8 |          6.4 / 8.6 / 8.5 | better-maps                                            |
| Updates: JS per update, p50 (ms)        |  2,000 |          4.8 / 5.5 / 5.2 |       12.9 / 13.0 / 13.9 | better-maps                                            |
| Updates: main blocked (ms)              |  1,000 |          212 / 206 / 217 |          136 / 200 / 189 | neither                                                |
| Updates: main blocked (ms)              |  2,000 |          747 / 782 / 694 |          585 / 593 / 393 | react-native-maps                                      |
| Clusters: JS, first commit (ms)         | 20,000 |       31.1 / 33.0 / 32.6 |       47.1 / 36.8 / 34.7 | better-maps                                            |
| Clusters: settled (ms)                  |  5,000 |          209 / 159 / 153 |          221 / 378 / 283 | better-maps (the 1st within the draw-time uncertainty) |
| Clusters: settled (ms)                  | 20,000 |          174 / 263 / 246 |          252 / 441 / 247 | neither: equal in the 3rd                              |
| Clusters: main blocked at mount (ms)    | 20,000 |            36 / 67 / 100 |            83 / 300 / 83 | neither: flipped in the 3rd                            |
| Clusters: JS blocked at mount (ms)      | 20,000 |             64 / 71 / 55 |          203 / 227 / 189 | better-maps                                            |
| Clusters: camera long frames            |  5,000 |                5 / 7 / 5 |                5 / 5 / 5 | neither                                                |
| Clusters: camera long frames            | 20,000 |              10 / 12 / 8 |                4 / 6 / 3 | react-native-maps                                      |
| Clusters: camera main blocked (ms)      |  5,000 |          133 / 167 / 100 |           83 / 100 / 100 | neither: equal in the 3rd                              |
| Clusters: camera main blocked (ms)      | 20,000 |          205 / 241 / 200 |            83 / 270 / 83 | neither                                                |

Every plain-marker direction held. Three cluster rows that held in the first
two sessions did not in the third: at 20,000 points better-maps settled no
sooner (246 vs 247 ms) and blocked its main thread longer at the mount (100
vs 83 ms), and at 5,000 points the camera path blocked both main threads for
100 ms. better-maps' medians lie inside the per-run spread of the earlier
sessions (settled 246 ms against 165–276, blocked 100 ms against 35–135);
what moved most is react-native-maps, whose 20,000-point settle median
(247 ms, runs 196–248) was below every earlier run (248–503). Main-thread
time comes in steps of one 16.7 ms refresh, so 100 vs 83 ms is one refresh
in a median of three. One session cannot tell noise from an effect of #232:
the cluster numbers in this document need a full two-session re-measure on
current `main` before they are quoted.

## Where better-maps is not faster

Stated plainly, from the tables above, for differences that held in both
sessions unless noted:

- **Main thread at 1,000 and 2,000 plain markers.** Mounting blocks it longer
  (467 vs 334 ms at 2,000) with a worse worst frame; a camera move has about
  twice as many long frames (14 vs 7 at 2,000) and blocks it 1.4–2.3× as
  long; updating 2,000 markers blocks it about 30% longer (747 vs 585 ms; at
  1,000 only in the first session). The JS thread is where better-maps saves
  time; with plain markers in the thousands, the main thread is where it
  spends it.
- **Time to a settled map with 1,000–2,000 plain markers**: no faster. The
  two take 1.1–1.4 s and the order flipped between sessions. Only at 100
  markers is better-maps clearly faster (111 vs 219 ms).
- **Camera moves over clusters** cost its main thread more: more long frames
  at 20,000 points, more time blocked at 5,000; while it draws many more,
  finer clusters and re-clusters during the move.
- **Mounting 20,000 clustered points on current `main`** (one session, after
  #232): settled no sooner than react-native-maps (246 vs 247 ms). See
  [Re-run on main after #232](#re-run-on-main-after-232).
- **Memory**: an empty map is about 9 MB heavier, a clustered one 6–15 MB, and
  except with 1,000–2,000 plain markers more stays allocated 2 s after an
  unmount.

## What was not measured

- **Device numbers.** No physical device was used. An iPhone's slower CPU and
  120 Hz display will change every absolute number, and may change which
  library's main-thread cost matters more.
- **Rendered frames.** The display link measures main-thread stalls. MapKit
  draws tiles and pins on other threads and the GPU; a frame the main thread
  produced on time can still be late on screen. That needs Instruments on a
  device.
- **CPU time and energy.** Not recorded.
- **Android.** No Google Maps API key; the Android frame recorder is not
  written.
- **Gestures.** The camera moves come from `animateCamera`; no touch-driven
  pan or pinch was measured.
- **Custom marker images and `MarkerView`s.** Default pins only.
- **Tile loading.** Not measured separately; every map had warm tiles (the
  warm-up launches loaded them).

## Running it

```sh
bun install --frozen-lockfile
bun run nitrogen
bun run --filter react-native-better-maps build:plugin
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
cd example && CI=1 npx expo prebuild --platform ios && cd ios
xcodebuild build -workspace NitroMapsExample.xcworkspace -scheme NitroMapsExample \
  -configuration Release -sdk iphonesimulator -destination 'id=<udid>' \
  -derivedDataPath build ONLY_ACTIVE_ARCH=YES CODE_SIGNING_ALLOWED=NO
xcrun simctl install <udid> build/Build/Products/Release-iphonesimulator/NitroMapsExample.app
cd ../..
```

Then, with the simulator booted:

```sh
# Warm-up launches, discarded
bun benchmarks/run-ios-sim.ts --udid <udid> --suite plain --markers 100 --runs 0 --tag warmup
bun benchmarks/run-ios-sim.ts --udid <udid> --suite cluster --markers 5000 --runs 0 --tag warmup

# Noise floor, plain markers, clustering
bun benchmarks/run-ios-sim.ts --udid <udid> --suite idle --libraries better,rnmaps,better-bulk --tag main
bun benchmarks/run-ios-sim.ts --udid <udid> --suite plain --libraries better,rnmaps,better-bulk --tag main
bun benchmarks/run-ios-sim.ts --udid <udid> --suite cluster --libraries better,rnmaps --tag main

# Second session, library order reversed
bun benchmarks/run-ios-sim.ts --udid <udid> --suite plain --libraries rnmaps,better-bulk,better --tag rev
bun benchmarks/run-ios-sim.ts --udid <udid> --suite cluster --libraries rnmaps,better --tag rev

# Memory: one mount per launch, three launches per cell
for n in 0 100 1000 2000; do
  bun benchmarks/run-ios-sim.ts --udid <udid> --suite plain --phases none \
    --runs 1 --warmups 0 --launches 3 --markers $n --libraries better,rnmaps,better-bulk --tag mem
done

for n in 5000 20000; do
  bun benchmarks/run-ios-sim.ts --udid <udid> --suite cluster --phases none \
    --runs 1 --warmups 0 --launches 3 --markers $n --libraries better,rnmaps --tag mem
done

# One summary per session: a glob over both would pool their runs
bun benchmarks/summarize.ts benchmarks/results/{plain,cluster}-*-main-*.json
bun benchmarks/summarize.ts benchmarks/results/{plain,cluster}-*-rev-*.json
bun benchmarks/summarize.ts benchmarks/results/{plain,cluster}-*-mem-*.json
```

`--launcher` takes the command that launches the app. The default,
`agent-device`, runs `agent-device open <bundle> --relaunch --launch-args …
--platform ios --udid <udid>`. Any other command gets the same arguments
without `--platform` and `--udid`, so it must already target that simulator;
these numbers were taken with an `agent-device` bound to it that way.
`--launcher simctl` uses `xcrun simctl launch` instead. `benchmarks/frames.ts` holds every
definition (long frame, settle, percentiles), with tests next to it; the app
records raw timestamps only, so a definition can change without a new run.

The harness is platform-neutral where it was cheap (the deep link, a JS-only
fallback when the native frame recorder is missing) but has only run on iOS:
Android needs a Google Maps API key, and its frame recorder is not written.
With both libraries in one Android app, Gradle resolves
`play-services-maps` 19.1.0 and `android-maps-utils` 3.10.0 (react-native-maps'
versions; better-maps asks for 19.0.0 and 3.8.2), so an Android run would put
better-maps on newer Google libraries than it ships with.

The example app depends on react-native-maps and react-native-clusterer for
this benchmark only. `example/index.js` requires the benchmark code only when
launch arguments or a bench link ask for it, so the example itself never
loads either library, though both are linked natively. Its Android build with
both compiles (Debug and Release, `arm64-v8a`) but has not run.
