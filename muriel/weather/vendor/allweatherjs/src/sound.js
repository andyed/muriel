// The caller owns the context and its permission. Importing this module,
// creating a controller or changing its settings never starts playback.
const loads = new WeakMap()
const seasons = ['summer', 'spring', 'autumn', 'winter']
const controls = ['rain', 'wind', 'storm', 'snow', 'shelter', 'drips', 'gutter', 'season', 'windPan', 'gust']
const processor = 'allweather-sound-v1'

function bounded(value, low = 0, high = 1) {
  if (!Number.isFinite(value)) throw new TypeError('Expected a finite sound control')
  return Math.max(low, Math.min(high, value))
}

function normalise(name, value) {
  if (name === 'windPan') return bounded(value, -1, 1)
  if (name === 'gust') return bounded(value)
  if (name === 'season') {
    const index = typeof value === 'string' ? seasons.indexOf(value) : value
    if (!Number.isInteger(index) || !seasons[index]) throw new RangeError('Unknown season')
    return index
  }
  if (value === null && (name === 'drips' || name === 'gutter')) return null
  return bounded(value)
}

function load(context, url) {
  let task = loads.get(context)
  if (!task) {
    task = context.audioWorklet.addModule(url).catch(error => {
      loads.delete(context)
      throw error
    })
    loads.set(context, task)
  }
  return task
}

/** Create one stereo weather bus. Invoke play() after resuming the context. */
export function createWeatherSound(context, {
  seed = 1,
  volume = .7,
  destination = context?.destination,
  workletURL = new URL('./sound-dsp.js', import.meta.url)
} = {}) {
  if (!context || !destination) throw new TypeError('Supply an audio context and destination')
  if (!Number.isInteger(seed)) throw new TypeError('The weather seed must be an integer')
  volume = bounded(volume)
  const state = { rain: 0, wind: 0, storm: 0, snow: 0, shelter: 0, drips: null, gutter: null, season: 0, windPan: 0, gust: 0 }
  const staged = { ...state }
  let voice, output, pending, disposed = false, muted = false
  const barriers = []

  function update(patch = {}) {
    if (disposed) return
    let changed = false
    for (const name of controls) {
      const next = patch[name]
      staged[name] = next === undefined ? state[name] : normalise(name, next)
      if (state[name] !== staged[name]) changed = true
    }
    if (!changed) return
    Object.assign(state, staged)
    if (voice) voice.port.postMessage({ weather: state })
  }

  async function play(patch) {
    if (disposed) throw new Error('This weather sound has been disposed')
    if (context.state === 'closed') throw new Error('The audio context is closed')
    if (context.state !== 'running' && !context.startRendering) {
      throw new Error('Resume your AudioContext from the play gesture first')
    }
    if (!context.audioWorklet || typeof AudioWorkletNode === 'undefined') {
      throw new Error('Weather sound needs AudioWorklet on HTTPS or localhost')
    }
    update(patch)
    if (voice) return true
    if (pending) return pending
    const task = load(context, workletURL).then(() => {
      if (pending !== task || disposed) return false
      const node = new AudioWorkletNode(context, processor, {
        numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
        processorOptions: { seed, state }
      })
      const gain = context.createGain()
      gain.gain.value = muted ? 0 : volume
      try {
        node.connect(gain)
        gain.connect(destination)
      } catch (error) {
        release(node, gain)
        throw error
      }
      voice = node
      output = gain
      node.onprocessorerror = () => {
        if (voice === node) stop()
      }
      node.port.onmessage = () => {
        if (voice === node) barriers.shift()?.(true)
      }
      return true
    }).finally(() => {
      if (pending === task) pending = undefined
    })
    pending = task
    return task
  }

  function release(node, gain) {
    node.onprocessorerror = null
    node.port.onmessage = null
    node.port.postMessage({ end: true })
    node.port.close()
    node.disconnect()
    gain.disconnect()
  }

  function stop() {
    pending = undefined
    for (const resolve of barriers.splice(0)) resolve(false)
    if (voice) release(voice, output)
    voice = output = undefined
  }

  function level() {
    if (!output) return
    const param = output.gain, t = context.currentTime
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(t)
    else {
      const current = param.value
      param.cancelScheduledValues(t)
      param.setValueAtTime(current, t)
    }
    param.linearRampToValueAtTime(muted ? 0 : volume, t + .022)
  }

  // The host supplies the flash time on the same timeline as its visuals.
  function thunder({ distance = 1200, pan = 0, strength = .8, at = context.currentTime } = {}) {
    if (!voice || disposed || context.state === 'closed') return null
    const metres = bounded(distance, 0, 100000)
    const arrival = bounded(at, 0, Number.MAX_SAFE_INTEGER) + metres / 343
    voice.port.postMessage({ strike: {
      arrival, distance: metres, pan: bounded(pan, -1, 1), strength: bounded(strength)
    } })
    return arrival
  }

  // A weather simulation's clock may run faster than audio time. Receive
  // the flash at this instant and measure its position once in world metres.
  function lightning(flash, observer, right) {
    if (!voice || disposed) return null
    const x = flash.x - (observer?.x ?? 0)
    const y = (flash.y ?? 0) - (observer?.y ?? 0)
    const z = flash.z - (observer?.z ?? 0)
    const rx = right?.x ?? 1, ry = right?.y ?? 0, rz = right?.z ?? 0
    const distance = Math.hypot(x, y, z)
    const span = distance * Math.hypot(rx, ry, rz)
    const pan = span > 0 ? (x * rx + y * ry + z * rz) / span : 0
    return thunder({ distance, pan, strength: flash.strength })
  }

  return {
    play, update, thunder, lightning, stop,
    flush() {
      if (!voice || context.state === 'closed') return Promise.resolve(false)
      return new Promise(resolve => {
        barriers.push(resolve)
        voice.port.postMessage({ flush: true })
      })
    },
    mute(value = true) { muted = Boolean(value); level() },
    setVolume(value) { volume = bounded(value); level() },
    dispose() { disposed = true; stop() },
    get playing() { return Boolean(voice) },
    get muted() { return muted },
    get volume() { return volume }
  }
}
