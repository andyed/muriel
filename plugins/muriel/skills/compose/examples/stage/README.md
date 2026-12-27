# Three.js cinematic stage

Start with a beat you can check. In [Storm](storm.mjs) the fork must light the water on frame 48. In [Field](field.mjs) the camera rises above the poppies while the wind keeps moving across the wheat. Both are four seconds at 24 fps. The [ENS example](#review-an-existing-el-niño-surfer-reel) uses a recorded simulation event as its anchor.

## Render locally

Run from this directory with Node, installed Chrome and hardware WebGL (Metal on macOS). Use FFmpeg with libx264 for movies. These commands install optional packages outside the checkout. WeedsJS supplies the plants. In a full Muriel checkout the shore loads the bundled AllWeatherJS from `muriel/weather`. For a detached skill install, include [AllWeatherJS in the same install](../blender/README.md#put-the-shore-under-an-allweatherjs-sky-as-stills-and-video).

```sh
work=$(mktemp -d)
deps="$work/deps"
npm install --prefix "$deps" --no-save --no-package-lock --ignore-scripts \
  three@0.187.0 esbuild@0.28.2 playwright@1.60.0 \
  https://codeload.github.com/maxliebscher/WeedsJS/tar.gz/61e8996336a2bcd4471cc1c79b4be88d381d1bb6
stage=../../scripts/stage
node "$stage/render.mjs" storm.mjs --root "$deps" --out "$work/storm" --video
node "$stage/render.mjs" field.mjs --root "$deps" --out "$work/field" --video
node "$stage/render.mjs" storm.mjs --root "$deps" --out "$work/seek" --frame 48 --frame 0 --frame 48
node "$stage/sheet.mjs" "$work/storm"
echo "$work"
```

Each new output folder gets PNG stills and `stage.json`. Add `--video` for a silent H.264 `flyby.mp4`. Repeat `--frame` to replace the default stills, including out-of-order requests. Change `--seed 2885` to try a different planting or strike. Use `--browser` for another installed Playwright channel and `--ffmpeg` for a specific encoder executable.

**Review.** Run `sheet.mjs` on either kind of movie folder with FFmpeg on PATH. It verifies the MP4 hash, prints the sampled frame numbers and writes `cues.jpg` in reading order, taking the first, middle and last frame of each cue plus any recorded events. Inspect the cut on both sides. Play the clip for motion and sound.

**Repeatability.** Render twice into fresh folders and compare the two `stage.json` files. Compare the PNG hashes and `video.framesSha256` (concatenated, pre-encode PNG bytes) before comparing container hashes. The runner checks repeated film stills and their corresponding video inputs. A rewind rebuilds the scene and plays every intermediate frame to preserve render history. Cost grows with the requested frame number. Hold the checkout, dependencies, browser, GPU, driver and encoder fixed for byte comparisons.

## Make a scene

1. Copy [field.mjs](field.mjs) and point `client` at your browser module. The trusted Node adapter receives `{ root, THREE, seed, args }`. It can prepare geometry or other JSON data in `data`. Bundle local modules and embed assets. The browser blocks external requests.
2. Set even dimensions, integer fps, seconds and at least two camera keys. The [review flight](../../scripts/blender/flight.mjs) interpolates Y-up eye and target paths with Three.js Catmull–Rom curves and vertical FOV in degrees. Cues start on increasing zero-based frames from 0. Each ends just before the next. Give each a unique ID and a visible target. Cues describe intent until a scene uses them. [Shore](shore-scene.mjs) uses the strike cue's start time to schedule lightning.
3. Return an update function from the browser module. The stage sets the camera before the update and renders after it. Use film seconds for absolute motion, or step state by `dt` (zero initially, then 1/fps). Seed any randomness. For example, to test a cue-driven light with the field camera, use this client.

```js
export default function build({ THREE, scene }) {
  const light = new THREE.PointLight(0xffb568);
  light.position.set(1, 2, 2);
  scene.add(light, new THREE.Mesh(
    new THREE.IcosahedronGeometry(1),
    new THREE.MeshStandardMaterial({ color: 0xe4b572, flatShading: true })
  ));
  return {
    update({ cue, cueTime }) {
      light.intensity = cue?.id === 'rise' ? 12 + 38 * Math.exp(-cueTime) : 12;
    },
  };
}
```

4. Choose stills by `{ id, frame }`. Use `{ id, pose, variant }` for independent comparison views at time zero with `still: true` and no active cue. The [jetty review](../blender/jetty-weather.mjs) demonstrates before/after captures. These independent views have no corresponding film frame.

## Review an existing El Niño Surfer reel

Use Node, FFmpeg and ffprobe. Supply the game's JSON sidecar and its sibling MP4. The [example plan](ride.json) matches the Dec 23, 2024 Pillar Point simulated ride. Keep local captures outside the repository.

```sh
node ens-reel.mjs /path/to/ride-1223.json ride.json "$work/ride"
node "$stage/sheet.mjs" "$work/ride"
```

Edit one direction per recorded segment. Match the beat and phase exactly. Require a recorded marker for a critical event. Keep camera, target and sound intent separate from the director's recorded label. A cue override can change the view while the label stays the same.

The [adapter](ens-reel.mjs) accepts continuous real-time 30 fps edits with stereo 48 kHz sound. Source frame ranges include both ends. Output cues use an exclusive end. A marker on source frame 466 in a segment starting at 402 on output frame zero therefore maps to frame 64, or sample 102400. The next segment starts on frame 65.

It writes chaptered `review.mp4` and `stage.json`, checks the chapter boundaries and compares encoded audio and video stream hashes before and after. Source frame hashes and camera labels are sidecar evidence. A matching stream hash proves preservation through the remux only. The adapter never executes embedded cue code. New camera moves, rider inputs, physics and offline audio rendering belong in ENS's own reel runner.
