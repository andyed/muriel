// muriel-weather: AllWeatherJS (vendored unchanged, MIT; see VENDORED.md) and
// muriel's additions, a fixed-step film clock and a light-and-fog bridge.
export * from './vendor/allweatherjs/src/index.js';
export { MAX_STEP, advance, createFilmClock } from './clock.mjs';
export { MOON_TINT, visibility, applyWeatherLight } from './host.mjs';
