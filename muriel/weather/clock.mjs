// A fixed-step clock for AllWeatherJS, so a frame is the same frame however it
// was reached. Muriel's stage rule: render each frame at an explicit film time,
// never record in real time.
//
// AllWeatherJS integrates wind, wetting, snow cover and local rain sampling per
// update, so its state depends on the step sizes it was given (its weather guide:
// "Use a fixed simulation step when these must be repeatable"). advance() splits
// a long step into equal short ones; createFilmClock() only ever steps by `step`
// and rebuilds the weather to go backwards. No Three.js import.

/** The longest single update AllWeatherJS resolves impacts at (precipitation guide). */
export const MAX_STEP = 0.1;

const toEye = (eye) => (eye && Number.isFinite(eye.x) && Number.isFinite(eye.z) ? eye : { x: 0, z: 0 });

/**
 * Advance a weather controller by `seconds` in equal steps of at most `step`.
 * Returns its (mutable, reused) state. A non-positive span updates by zero,
 * which resamples local rain after an edit or a teleport.
 */
export function advance(weather, seconds, eye, { step = MAX_STEP } = {}) {
  if (!(step > 0)) throw new RangeError('advance: step must be positive');
  const at = toEye(eye);
  if (!(seconds > 0)) return weather.update(0, at);
  const n = Math.ceil(seconds / step - 1e-9), dt = seconds / n;
  let state;
  for (let i = 0; i < n; i++) state = weather.update(dt, at);
  return state;
}

/**
 * A seekable film clock. `make()` builds a fresh weather controller (same seed,
 * same options) and is called again whenever the clock has to go backwards.
 * seek(t) lands on the frame boundary nearest t, stepping only by `step`, so
 * seek(5) gives the same state from a fresh clock as after seek(2), seek(5).
 * `eye` may be a function of film time for a moving camera.
 */
export function createFilmClock(make, { step = 1 / 60, eye = { x: 0, z: 0 } } = {}) {
  if (typeof make !== 'function') throw new TypeError('createFilmClock: make must build a weather controller');
  if (!(step > 0)) throw new RangeError('createFilmClock: step must be positive');
  let weather = make(), frame = 0, state = weather.update(0, toEye(typeof eye === 'function' ? eye(0) : eye));
  const at = (f) => toEye(typeof eye === 'function' ? eye(f * step) : eye);
  return {
    get weather() { return weather; },
    get state() { return state; },
    get frame() { return frame; },
    get time() { return frame * step; },
    step,
    /** Go to the frame at film time `t` seconds (rounded to the nearest frame). */
    seek(t) {
      const target = Math.max(0, Math.round(t / step));
      if (target < frame) { weather = make(); frame = 0; state = weather.update(0, at(0)); }
      while (frame < target) { frame++; state = weather.update(step, at(frame)); }
      return state;
    },
    /** One frame forward. */
    tick() { return this.seek((frame + 1) * step); },
  };
}
