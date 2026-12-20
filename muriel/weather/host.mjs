// The light-and-fog bridge: put an AllWeatherJS state onto an ordinary Three.js
// scene's directional light, hemisphere light and exponential fog. AllWeatherJS
// leaves this to the host ("Apply the state's sun direction, light factors and
// moisture to your scene"); this is the plain-materials version of that step,
// for scenes built from MeshStandardMaterial rather than its own shaders.
//
// No Three.js import: anything with position.set, color.setRGB, intensity and,
// for fog, density works. Colours from the state are linear sRGB, which is
// Three.js's working space, so they go in as they are.

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const mix = (a, b, t) => a + (b - a) * t;

/** Moonlight is cool and weak; AllWeatherJS gives only its strength. */
export const MOON_TINT = Object.freeze({ r: 0.55, g: 0.66, b: 0.88 });

/**
 * Horizontal visibility in metres. Fog sets it (30 km clear to 120 m in thick
 * fog, log-spaced); falling snow and heavy rain shorten it too.
 * opts: { clear = 30000, thick = 120 }
 */
export function visibility(state, { clear = 30000, thick = 120 } = {}) {
  const murk = Math.max(clamp01(state.fog), 0.75 * clamp01(state.snow), 0.45 * clamp01(state.rain));
  return clear * Math.pow(thick / clear, murk);
}

/**
 * Apply `state` to the scene's lights and fog. Every target is optional.
 * opts:
 *   sun        directional light: follows the sun by day, the moon by night
 *   hemi       hemisphere light: sky colour from the horizon, ground darker
 *   fog        FogExp2-like: colour from the horizon, density from visibility()
 *   flash      point light lit by lightning (state.charge) at the strike's cloud
 *   saturation how much of the horizon's colour the sky fill keeps (default 0.45);
 *              the horizon band is far more saturated than the dome's average
 *   distance   how far out the directional light sits (default 400 m)
 *   power      { sun: 3, moon: 0.4, sky: 1.4, flash: 4e6 } intensity scales
 *   visibility the visibility() options
 * Returns { body: 'sun' | 'moon', visibility } for the host's own shaders.
 */
export function applyWeatherLight(state, { sun, hemi, fog, flash, saturation = 0.45, distance = 400, power = {}, visibility: vis = {} } = {}) {
  const p = { sun: 3, moon: 0.4, sky: 1.4, flash: 4e6, ...power };
  const byMoon = state.moonlight > state.sunlight && state.moon.y > 0;
  const dir = byMoon ? state.moon : state.sun;
  if (sun) {
    // Keep the light above the horizon so shadows don't flip under the floor.
    const y = Math.max(0.03, dir.y), k = distance / Math.hypot(dir.x, y, dir.z);
    sun.position.set(dir.x * k, y * k, dir.z * k);
    const tint = byMoon ? MOON_TINT : state.tint;
    sun.color.setRGB(tint.r, tint.g, tint.b);
    sun.intensity = byMoon ? p.moon * state.moonlight : p.sun * state.sunlight;
  }
  if (hemi) {
    const h = state.horizon, lift = mix(1.6, 1, clamp01(state.night));
    const y = 0.2126 * h.r + 0.7152 * h.g + 0.0722 * h.b;
    const c = (x) => mix(y, x, saturation) * lift;
    hemi.color.setRGB(c(h.r), c(h.g), c(h.b));
    hemi.groundColor.setRGB(h.r * 0.3, h.g * 0.3, h.b * 0.32);
    hemi.intensity = p.sky * state.ambient;
  }
  const v = visibility(state, vis);
  if (fog) {
    const h = state.horizon;
    fog.color.setRGB(h.r, h.g, h.b);
    // Koschmieder: contrast falls to 2% at the visibility distance.
    fog.density = 3.912 / v;
  }
  if (flash) {
    const s = state.strike;
    flash.intensity = p.flash * Math.max(0, state.charge || 0);
    if (s) flash.position.set(s.cloudX, s.source.y, s.cloudZ);
  }
  return { body: byMoon ? 'moon' : 'sun', visibility: v };
}
