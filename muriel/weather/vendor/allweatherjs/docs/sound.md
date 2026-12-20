# Weather sound

The stereo bus synthesizes the sound of wind, rain, roof impacts, runoff,
snow and thunder in an AudioWorklet. It uses no recordings, looping samples,
animation callbacks or scene graph. The host owns the context and the speakers.

## Start from a user gesture

Use `import { createWeatherSound } from 'allweatherjs/sound'` in a bundled
application. For a direct browser import, serve both `src/sound.js` and
`src/sound-dsp.js` over HTTPS or localhost. This example runs from a module
next to the `src` directory.

```js
import { createWeatherSound } from './src/sound.js'

let context, audio
document.querySelector('#play').addEventListener('click', async () => {
  context ??= new AudioContext()
  await context.resume()
  audio ??= createWeatherSound(context, { seed: 104, volume: .58 })
  await audio.play({ season: 'autumn', rain: .64, wind: .32 })
})

document.querySelector('#mute').addEventListener('click', () => {
  if (audio) audio.mute(!audio.muted)
})
```

Calling `createWeatherSound(context, options)` is silent. The first
`await audio.play(state)` loads the worklet. A live context must already be
running. A missing AudioWorklet or failed module load rejects the promise.
The host can catch the error and keep its other activities running.

Options are an integer `seed` (default 1, using its low 32 bits),
`volume` (default 0.7), `destination` (default `context.destination`) and
`workletURL` (default `sound-dsp.js` beside `sound.js`). If a bundler moves
the processor, serve that file as a JavaScript module and supply its public
URL. All buses on a context share one processor registration.

## Drive the listener

`audio.update(patch)` changes only the supplied fields. Send changes as
the weather or the listener's location changes. The processor smooths them
on the audio clock. Levels are finite numbers clamped to 0 through 1.

| Field | Default | Meaning |
| --- | --- | --- |
| `rain` | 0 | Rain reaching an exposed location, before roof attenuation |
| `wind` | 0 | Air movement and foliage |
| `storm` | 0 | Additional gusts and wind resonance |
| `snow` | 0 | Soft airborne snow and damping of bright foliage |
| `shelter` | 0 | Listener cover, from open ground to fully beneath a roof |
| `drips` | `null` | Nearby drops at the eaves |
| `gutter` | `null` | Runoff in a nearby downpipe |
| `season` | 0 | `summer` (0), `spring` (1), `autumn` (2), `winter` (3) |
| `windPan` | 0 | Apparent direction of the approaching wind, from −1 (left) to +1 (right) |
| `gust` | 0 | Smooth wind-front and gust strength from 0 to 1, audible before rain arrives |

The optional `windPan` and `gust` controls add softly filtered moving air to
the existing weather bed. Equal-power panning follows `windPan`. Both values
are smoothed on the AudioWorklet clock, so a moving storm front does not click
when its position updates. Supply a direction even before precipitation if
the wind arrives ahead of the rain.

With `drips` or `gutter` set to `null`, roof exposure and rainfall feed a
small reservoir. Water continues to drain when rain eases. Use 0 for an
absent outlet, or drive each level with local flow and proximity. For a
listener outside near a downpipe, for example, call
`audio.update({ shelter: .1, gutter: .76, drips: .3 })`.

## Trigger a flash

```js
const arrival = audio.thunder({
  at: context.currentTime, distance: 686, pan: -.62, strength: .9
})
```

Send one signal per flash. The defaults are the current audio time in seconds,
1200 metres, center pan and strength 0.8. Pan runs from −1 on the left to
+1 on the right. The return value is the acoustic arrival time on the same
clock, or `null` while stopped. In the example the first sound arrives two
seconds after the flash. Distance also softens the front and reduces its high
frequencies without moving the supplied arrival time. A nearby strike has a
sharp crack, a low pressure body and widening stereo reflections. During a
strike the weather bed eases back so thunder stays in front without hard
clipping. Scheduled and active discharges share eight slots. Additional
flashes are ignored while all slots are occupied.

## Connect to a weather simulation

The optional `lightning(flash, observer, right)` shortcut computes the
distance and pan from world coordinates in metres. The default observer is
the origin and its default right vector points along +X. Use the camera's
world right vector when the listener turns. The callback starts propagation
on the audio clock as the flash is received, independent of simulation time.
The demo places the first crack at the listener's height on the strike's
vertical axis, clamped between terrain and cloud. To use the cloud position
directly, pass the unmodified callback argument as in this example.

```js
import { createWeather } from 'allweatherjs/weather'

const listener = { x: 40, y: 1.7, z: -8 }
const right = { x: 1, y: 0, z: 0 }
const weather = createWeather({
  preset: 'storm',
  onLightning: flash => audio?.lightning(flash, listener, right)
})
function advance(seconds) {
  const state = weather.update(seconds, listener)
  audio?.update(state)
}
```

In an application that starts the weather simulation before playback, call
`weather.update` independently and pass its current state to `audio.play`.

## Playback and cleanup

- `audio.mute(true)`, `audio.mute(false)` and `audio.setVolume(level)` ramp
  the output over 22 ms. The synthesis clock keeps moving while muted.
- `audio.playing`, `audio.muted` and `audio.volume` report the bus state.
- `audio.stop()` disconnects the nodes and discards scheduled thunder.
  A subsequent `play()` starts the seed again with the latest settings.
- `audio.dispose()` also prevents any future playback. Both calls are
  safe during loading. An interrupted `play()` resolves to `false`.
  The context remains available to other audio sources.

## Reproducible offline audio

Use the same sample rate, seed, weather and event timeline. Before starting
or resuming faster-than-realtime rendering, await `audio.flush()` after your
commands. This lets the worklet acknowledge its message queue before the
offline renderer advances. Live playback requires no flush.

```js
const rate = 48000
const offline = new OfflineAudioContext(2, 8 * rate, rate)
const bus = createWeatherSound(offline, { seed: 104 })
await bus.play({ rain: .55, shelter: .8 })
bus.thunder({ at: .25, distance: 343, pan: .3 })
await bus.flush()
const stereo = await offline.startRendering()
bus.dispose()
```

For mid-render changes, use `offline.suspend(time)`, submit the update,
await `bus.flush()` and then call `offline.resume()`.
