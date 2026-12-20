// muriel-weather without Three.js: the simulation, the film clock and the light
// bridge. Runs under plain Node.
export { createWeather, createStormFront, createStrikeTimeline, presets, nextWeather, sunPosition } from './vendor/allweatherjs/src/weather.js';
export { MAX_STEP, advance, createFilmClock } from './clock.mjs';
export { MOON_TINT, visibility, applyWeatherLight } from './host.mjs';
