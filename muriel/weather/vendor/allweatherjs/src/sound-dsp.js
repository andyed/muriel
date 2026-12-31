// Standalone AudioWorklet module. The same renderer runs offline without a DOM.
const tau = 2 * Math.PI
const controlFrames = 64
const thunderEnvelopeRate = 256
const thunderReflectionSeconds = [.17, .29, .46, .70, 1.01, 1.42, 1.96, 2.62]
const thunderReflectionGains = [.34, .27, .22, .17, .13, .095, .068, .046]
const thunderReflectionSides = [.27, -.23, .20, -.17, .14, -.12, .09, -.07]
const partial = (hz, rate) => 1 - Math.exp(-tau * hz / rate)
const fade = (x, y, t) => x + (y - x) * t

function random(seed) {
  let x = seed | 0 || 0x7bd4914f
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}

// Interpolate between fresh targets instead of modulating with a periodic LFO.
function drift(rng, seconds, rate) {
  let u = 1, start = 0, end = rng(), speed
  return () => {
    if (u >= 1) {
      start = end
      end = rng()
      speed = controlFrames / (rate * seconds * (.45 + rng()))
      u -= 1
    }
    u += speed
    return fade(start, end, u * u * (3 - 2 * u))
  }
}

// Soft, filtered broadband air. Independent state keeps legacy weather beds
// sample-identical when no directional gust controls are supplied.
function windWash(rate, seed) {
  const rng = random(seed), slow = partial(360, rate), body = partial(1320, rate)
  let low = 0, mid = 0
  return () => {
    const x = 2 * rng() - 1
    low += slow * (x - low)
    mid += body * (x - mid)
    return 1.65 * low + .74 * (mid - low)
  }
}

// Broad, overlapping bands for the diffuse field. In the lee of a roof the
// high spray dies away, leaving a hollow midrange and runoff in the spout.
function texture(rate, rng, mix, detune) {
  const a = partial(6850, rate), b = partial(2380, rate), c = partial(680, rate)
  const d = partial(187, rate), e = partial(39, rate), r = Math.exp(-tau * 45 / rate)
  let spray = 0, rustle = 0, roof = 0, wind = 0, dc = 0
  let y = 0, z = 0, tone = 0, exciter = 0
  return {
    tune(hz) {
      const omega = tau * hz * detune / rate
      tone = 2 * r * Math.cos(omega)
      exciter = (1 - r) * Math.sin(omega)
    },
    next() {
      const x = 2 * rng() - 1
      spray += a * (x - spray)
      rustle += b * (spray - rustle)
      roof += c * (rustle - roof)
      wind += d * (roof - wind)
      dc += e * (wind - dc)
      const ring = tone * y - r * r * z + exciter * x
      z = y
      y = ring
      return (spray - rustle) * mix.spray + (rustle - roof) * mix.rustle +
        (roof - wind) * mix.roof + (wind - dc) * mix.wind + ring * mix.tone
    }
  }
}

// A damp impact excites a short, noisy transient and a rising air-bubble
// resonance. Dry foliage just crackles. The pool is fixed, even in a gale.
function impacts(rate, rng) {
  const pool = Array.from({ length: 20 }, () => ({}))
  const bend = partial(19, rate)
  let active = 0
  function tap(type, amount) {
    if (active === pool.length) return
    const v = pool[active++], size = rng(), depth = rng()
    let hz, decay, sweep, grit, level, pan = 2 * rng() - 1
    switch (type) {
      case 'eaves':
        hz = 533 + 1530 * size
        decay = .006 + .009 * depth
        sweep = .13 + .22 * size
        grit = .92
        level = .168
        break
      case 'pipe':
        hz = 278 + 911 * size
        decay = .005 + .007 * depth
        sweep = .064 + .092 * size
        grit = 1.09
        level = .078
        pan = .49 + .19 * pan
        break
      case 'roof':
        hz = 210 + 640 * size
        decay = .004 + .009 * depth
        sweep = .032
        grit = 1.24
        level = .073
        break
      case 'leaf':
        hz = 1500
        decay = .006 + .009 * depth
        sweep = 0
        grit = 1
        level = .046
        break
      default:
        hz = 710 + 2340 * size
        decay = .0018 + .004 * depth
        sweep = .16
        grit = 1.24
        level = .084
    }
    const angle = tau * Math.min(hz / rate, .29)
    const r = Math.exp(-1 / (decay * rate))
    const gain = level * amount * (.28 + .72 * depth * depth)
    v.frames = Math.ceil(6 * decay * rate)
    v.y = type === 'leaf' ? 0 : Math.sin(angle) * (type === 'eaves' ? .61 : 1)
    v.z = 0
    v.step = 2 * r * Math.cos(angle)
    v.target = 2 * r * Math.cos(angle * (1 + sweep))
    v.damping = r * r
    v.grit = grit
    v.loss = type === 'leaf' ? r : Math.exp(-1 / (rate * .0024))
    v.splash = type === 'eaves'
    if (v.splash) {
      // The short body of a wet impact and one weaker satellite splash.
      const pitch = tau * (204 + 468 * depth) / rate
      const sustain = Math.exp(-1 / (rate * .008))
      v.lag = Math.round((.007 + .017 * size) * rate)
      v.bump = Math.sin(pitch) * .52
      v.last = 0
      v.coefficient = 2 * sustain * Math.cos(pitch)
      v.loss2 = sustain * sustain
    }
    v.left = gain * Math.sqrt(1 - pan)
    v.right = gain * Math.sqrt(1 + pan)
  }
  function add(left, right, i) {
    for (let j = active - 1; j >= 0; --j) {
      const v = pool[j]
      let x = v.y + v.grit * (2 * rng() - 1)
      if (v.splash) {
        if (--v.lag === 0) v.grit += .25
        x += v.bump
        const bump = v.coefficient * v.bump - v.loss2 * v.last
        v.last = v.bump
        v.bump = bump
      }
      v.grit *= v.loss
      const y = v.step * v.y - v.damping * v.z
      v.z = v.y
      v.y = y
      v.step += bend * (v.target - v.step)
      left[i] += x * v.left
      right[i] += x * v.right
      if (--v.frames <= 0) {
        pool[j] = pool[--active]
        pool[active] = v
      }
    }
  }
  return { tap, add, get active() { return active } }
}

// A lightning strike has a broadband, splintering front, a delayed pressure
// body and short filtered reflections. Envelopes and its echo line are made
// once per strike; the render callback only advances fixed-size DSP state.
function discharge({ arrival, distance, pan, strength }, rate, seed) {
  const rng = random(seed), start = Math.round(arrival * rate)
  const metres = Math.max(0, distance), air = 1 / (1 + metres / 430)
  // White noise feeds fixed-width bands. Compensate for the lower noise
  // density per Hz at a higher sample rate.
  const distanceGain = strength / Math.hypot(1, metres / 1660)
  const level = .36 * Math.sqrt(rate / 48000) * distanceGain
  const crackAir = air ** .78, bodyAir = air ** .32
  const leftPan = Math.sqrt(1 - .88 * pan), rightPan = Math.sqrt(1 + .88 * pan)
  // Only the envelope is subsampled. The pressure signal and the onset
  // sample run on the audio clock, including on high-rate devices.
  const crackRate = Math.min(8000, rate)
  const crack = new Float32Array(Math.ceil(.23 * crackRate) + 1)
  for (let i = 1; i < crack.length; ++i) {
    const t = i / crackRate
    crack[i] = (1 - Math.exp(-t / .0008)) * Math.exp(-t / .052)
  }
  // Fine, deterministic crackles make the leading edge rattle instead of
  // sounding like a single click. This work happens only when a flash lands.
  for (let i = 0; i < 30; ++i) {
    const center = Math.round((.003 + .16 * rng() ** 1.18) * crackRate)
    const decay = (.002 + .009 * rng()) * crackRate
    const amount = .07 + .24 * rng()
    const end = Math.min(crack.length, center + Math.ceil(5.5 * decay))
    let tail = amount
    const loss = Math.exp(-1 / decay)
    for (let j = center; j < end; ++j) {
      crack[j] += tail
      tail *= loss
    }
  }

  const body = new Float32Array(Math.ceil(4.3 * thunderEnvelopeRate) + 1)
  const bodyDecay = 1.14 + 1.69 * (1 - air)
  // Different parts of a long channel arrive in clusters. A second,
  // slower swell across the valley keeps the roll from becoming a hiss.
  const claps = [[0, 1, .14], [.105 + rng() * .17, .78, .23],
    [.42 + rng() * .25, .6, .28], [1 + rng() * .49, .64, .37],
    [1.95 + rng() * .54, .48, .47]]
  const duck = new Float32Array(4 * thunderEnvelopeRate + 1)
  for (let i = 0; i < body.length; ++i) {
    const t = i / thunderEnvelopeRate - .025
    if (t > 0) {
      const tail = t > 3.9 ? Math.max(0, (4.3 - t) / .4) : 1
      let rumble = .41 * Math.exp(-t / bodyDecay)
      for (const [time, gain, decay] of claps) {
        const age = t - time
        if (age >= 0) rumble += gain * (1 - Math.exp(-age / (.009 + time * .1))) * Math.exp(-age / decay)
      }
      body[i] = (1 - Math.exp(-t / .016)) * rumble * tail
    }
  }
  for (let i = 0; i < duck.length; ++i) {
    const t = i / thunderEnvelopeRate
    const onset = 1 - Math.exp(-t / .006)
    duck[i] = onset * (.53 * Math.exp(-t / .26) + .57 * Math.exp(-Math.max(0, t - .035) / 1.06))
  }

  const echo = new Float32Array(Math.ceil(rate * 3.75))
  const echoDelay = new Uint32Array(thunderReflectionSeconds.length)
  const echoGain = new Float32Array(thunderReflectionSeconds.length)
  const echoLeft = new Float32Array(thunderReflectionSeconds.length)
  const echoRight = new Float32Array(thunderReflectionSeconds.length)
  const echoCut = new Float32Array(thunderReflectionSeconds.length)
  const echoState = new Float32Array(thunderReflectionSeconds.length)
  const delayScale = .82 + .58 * (1 - air)
  let echoHz = 460 + 1950 * air
  for (let i = 0; i < thunderReflectionSeconds.length; ++i) {
    echoDelay[i] = Math.round(thunderReflectionSeconds[i] * delayScale * rate)
    echoGain[i] = thunderReflectionGains[i]
    const echoPan = Math.max(-1, Math.min(1, pan * .72 + thunderReflectionSides[i]))
    echoLeft[i] = Math.sqrt(1 - .88 * echoPan)
    echoRight[i] = Math.sqrt(1 + .88 * echoPan)
    echoCut[i] = partial(echoHz, rate)
    echoHz *= .81
  }

  const lowCut = partial(82, rate), deepCut = partial(31, rate)
  const bodyCut = partial(220 + 160 * air, rate)
  const presenceCut = partial(Math.min(1800, rate * .34), rate)
  const highCut = partial(Math.min(6200, rate * .43), rate)
  const echoFeedCut = partial(Math.min(3900, rate * .32), rate)
  const dcCut = partial(8, rate)
  const shelterRate = 1 - Math.exp(-1 / (rate * .16))
  let low = 0, deep = 0, chest = 0, mid = 0, presence = 0, high = 0, dc = 0, echoFeed = 0, inside

  function envelopeAt(values, sample, frequency = thunderEnvelopeRate) {
    const position = sample * frequency / rate
    const index = Math.floor(position)
    if (index < 0 || index >= values.length - 1) return 0
    return fade(values[index], values[index + 1], position - index)
  }
  function duckAt(frame) {
    const value = envelopeAt(duck, frame - start)
    return value * distanceGain
  }
  function add(outputL, outputR, frame, shelter) {
    const first = Math.max(0, start - frame)
    const end = Math.min(outputL.length, start + 8 * rate - frame)
    inside ??= shelter
    for (let i = first; i < end; ++i) {
      const sample = frame + i - start
      if (sample < 0) continue
      inside = fade(inside, shelter, shelterRate)
      const noise = 2 * rng() - 1
      low += lowCut * (noise - low)
      deep += deepCut * (low - deep)
      mid += bodyCut * (noise - mid)
      chest += bodyCut * (mid - chest)
      presence += presenceCut * (noise - presence)
      high += highCut * (noise - high)

      const crackEnv = sample < .23 * rate ? envelopeAt(crack, sample, crackRate) : 0
      const bodyEnv = envelopeAt(body, sample)
      const crackle = crackEnv * (
        .56 * crackAir * (high - presence) +
        .87 * bodyAir * (presence - mid) +
        .25 * (mid - low)
      ) * (1 - .68 * inside)
      // The steep upper roll-off separates the bass wave from the rain.
      // Keep some attack above 200 Hz for small loudspeakers.
      const pressure = bodyEnv * (
        7.8 * (low - deep) + 3.2 * (chest - low) + .37 * bodyAir * (mid - chest)
      ) * (1 - .22 * inside)
      const direct = level * (4.38 * crackle + 2.23 * pressure)
      dc += dcCut * (direct - dc)
      const audible = direct - dc

      echoFeed += echoFeedCut * (audible - echoFeed)
      echo[sample % echo.length] = echoFeed
      let reflectionL = 0, reflectionR = 0
      for (let j = 0; j < echoDelay.length; ++j) {
        const delay = echoDelay[j]
        if (sample < delay) continue
        const delayed = echo[(sample - delay) % echo.length]
        echoState[j] += echoCut[j] * (delayed - echoState[j])
        const reflected = echoState[j] * echoGain[j]
        reflectionL += reflected * echoLeft[j]
        reflectionR += reflected * echoRight[j]
      }
      outputL[i] += audible * leftPan + reflectionL
      outputR[i] += audible * rightPan + reflectionR
    }
  }
  return { add, duckAt, start, end: start + 8 * rate }
}

function limit(x) {
  const over = Math.abs(x) - .72
  return over <= 0 ? x : Math.sign(x) * (.72 + .24 * over / (.24 + over))
}

/** Internal PCM engine, also used to verify the worklet in a headless host. */
export function weatherMixer(rate, seed, initial) {
  const rng = random(seed ^ 0x338f4711), bolts = random(seed ^ 0x1ea866b1)
  const eddy = drift(rng, 2.71, rate), flicker = drift(rng, .27, rate)
  const mix = {}, left = texture(rate, random(seed ^ 0x4248f72f), mix, .966)
  const right = texture(rate, random(seed ^ 0xa2c021aa), mix, 1.037)
  const drops = impacts(rate, random(seed ^ 0x432fec31))
  const wash = windWash(rate, seed ^ 0x6a09e667)
  const thunder = []
  const scale = Math.sqrt(rate / 48000), interval = controlFrames / rate
  const smooth = 1 - Math.exp(-interval / .16)
  const runOn = 1 - Math.exp(-interval / .52), runOff = 1 - Math.exp(-interval / 2.4)
  let target = initial, head = 0, remain = 0
  let wet = 0, wind = 0, storm = 0, snow = 0, shelter = 0, drips = 0, gutter = 0
  let canopy = 0, dry = 0, bare = 0, spatter = 0, splash = 0, pipe = 0, leaf = 0
  let front = 0, windPan = 0, gust = 0
  let shower = rng(), drip = rng(), trickle = rng(), brush = rng(), strength = 0
  const wait = () => -Math.log(Math.max(.000001, rng()))
  function control() {
    wet = fade(wet, target.rain, smooth)
    wind = fade(wind, target.wind, smooth)
    snow = fade(snow, target.snow, smooth)
    storm = fade(storm, target.storm, smooth)
    shelter = fade(shelter, target.shelter, smooth)
    const caught = wet * shelter
    const eaves = target.drips ?? caught
    const downpipe = target.gutter ?? .74 * caught * wet
    drips = fade(drips, eaves, target.drips === null && eaves < drips ? runOff : runOn)
    gutter = fade(gutter, downpipe, target.gutter === null && downpipe < gutter ? runOff : runOn)
    canopy = fade(canopy, target.season === 0 ? 1 : target.season === 1 ? .63 : .17, smooth)
    dry = fade(dry, target.season === 2 ? 1 : 0, smooth)
    bare = fade(bare, target.season === 3 ? 1 : 0, smooth)
    gust = eddy()
    const leaves = flicker()
    const targetGust = target.gust ?? 0
    front = fade(front, targetGust, 1 - Math.exp(-interval / (targetGust > front ? .34 : .78)))
    windPan = fade(windPan, target.windPan ?? 0, 1 - Math.exp(-interval / .58))
    const breeze = (.48 + .74 * gust + .24 * leaves) * (wind + storm * .56) * (1 - .65 * shelter)
    const veil = wet * (.86 + .21 * leaves) * (1 - .81 * shelter)
    const soft = 1 - .65 * snow
    mix.spray = scale * (.139 * veil + .015 * gutter +
      breeze * (.022 * canopy + .037 * dry * leaves) * soft + .0014 * snow)
    mix.rustle = scale * (.221 * veil + .089 * gutter + .046 * caught +
      breeze * (.036 + .109 * canopy + .147 * dry * leaves) * soft + .004 * snow * (1 + leaves))
    mix.roof = scale * (.29 * veil + .273 * caught + .218 * gutter + .26 * breeze)
    mix.wind = scale * (.11 * wet + .232 * caught + breeze * (.73 + .33 * storm))
    mix.tone = scale * breeze * (.071 + .32 * bare + .27 * storm)
    left.tune(247 + 145 * gust + storm * 184)
    right.tune(231 + 141 * gust + storm * 184)
    strength = Math.sqrt(wet)
    spatter = (9 * strength + 99 * wet * wet) / rate
    splash = drips * (2.34 + 2.82 * leaves) / rate
    pipe = gutter * (17 + 10 * gust) / rate
    leaf = breeze * (dry * (5 + 23 * leaves) + canopy * 2) * (1 - wet) / rate
    remain = controlFrames
  }

  function ambience(l, r) {
    for (let i = 0; i < l.length; ++i) {
      if (!remain) control()
      --remain
      const a = left.next(), b = right.next()
      l[i] = .98 * a + .18 * b
      r[i] = .98 * b + .18 * a
      if ((shower -= spatter) <= 0) {
        drops.tap(rng() < shelter ? 'roof' : 'rain', .39 + .61 * strength)
        shower += wait()
      }
      if ((drip -= splash) <= 0) { drops.tap('eaves', .45 + .55 * drips); drip += wait() }
      if ((trickle -= pipe) <= 0) { drops.tap('pipe', .32 + .68 * gutter); trickle += wait() }
      if ((brush -= leaf) <= 0) { drops.tap('leaf', .62 + .38 * dry); brush += wait() }
      if (drops.active) drops.add(l, r, i)
      // Smooth equal-power panning lets a gust cross the listener. The
      // filtered noise has no tuned partials or attack transient to clang.
      if (front > .0001) {
        const wind = wash() * front * (.22 + .12 * gust)
        const angle = (windPan + 1) * Math.PI * .25
        l[i] += wind * Math.cos(angle)
        r[i] += wind * Math.sin(angle)
      }
    }
  }
  function render(l, r, frame = head) {
    head = frame + l.length
    const silent = !(target.rain || target.wind || target.snow || target.storm || target.drips || target.gutter || target.gust) &&
      !drops.active && front < 1e-6 && wet + wind + storm + snow + drips + gutter < 1e-6
    if (silent) {
      l.fill(0)
      r.fill(0)
      if (!thunder.length) return
    } else ambience(l, r)
    if (thunder.length) {
      for (let i = 0; i < l.length; ++i) {
        let activity = 0
        for (let j = 0; j < thunder.length; ++j) {
          activity = Math.max(activity, thunder[j].duckAt(frame + i))
        }
        const foreground = 1 - .77 * activity
        l[i] *= foreground
        r[i] *= foreground
      }
    }
    for (let i = thunder.length - 1; i >= 0; --i) {
      const event = thunder[i]
      if (event.start < head) event.add(l, r, frame, target.shelter)
      if (event.end <= head) thunder.splice(i, 1)
    }
    for (let i = 0; i < l.length; ++i) {
      l[i] = limit(l[i])
      r[i] = limit(r[i])
    }
  }
  return {
    render,
    update(state) { target = state },
    strike(flash) {
      if (!flash || thunder.length >= 8) return
      const { arrival, distance, pan, strength } = flash
      // A non-finite arrival would never leave the queue and its envelope
      // would turn every following sample into NaN. Ignore unusable events
      // and clamp the rest like the controller does before posting them.
      if (!Number.isFinite(arrival) || !Number.isFinite(strength) || strength <= 0) return
      thunder.push(discharge({
        arrival: Math.max(0, arrival),
        distance: Number.isFinite(distance) ? Math.max(0, distance) : 1200,
        pan: Number.isFinite(pan) ? Math.min(1, Math.max(-1, pan)) : 0,
        strength: Math.min(1, strength)
      }, rate, (bolts() * 4294967296) | 0))
    }
  }
}

if (typeof AudioWorkletProcessor !== 'undefined') {
  registerProcessor('allweather-sound-v1', class extends AudioWorkletProcessor {
    constructor({ processorOptions: { seed, state } }) {
      super()
      this.mix = weatherMixer(sampleRate, seed, state)
      this.port.onmessage = ({ data }) => {
        if (data.end) this.mix = null
        else if (data.flush) this.port.postMessage(true)
        else if (data.weather) this.mix?.update(data.weather)
        else if (data.strike) this.mix?.strike(data.strike)
      }
    }
    process(_, outputs) {
      if (!this.mix) return false
      this.mix.render(outputs[0][0], outputs[0][1], currentFrame)
      return true
    }
  })
}
