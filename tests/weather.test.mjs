// muriel-weather: the film clock is deterministic and the light bridge maps the
// weather onto plain light-like objects. Headless; no Three.js needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWeather, createFilmClock, advance, applyWeatherLight, visibility, MAX_STEP } from '../muriel/weather/headless.mjs';

const make = () => createWeather({ preset: 'snow', seed: 2042, hour: 11, day: 135, latitude: 46.7, forecastEvery: 30 });
const snap = (s) => JSON.stringify({ t: s.time, w: [s.windX, s.windZ], f: [s.flow?.x, s.flow?.y], snow: s.snowCover, wet: s.wetness, c: s.clouds });

test('a frame is the same frame however the clock reached it', () => {
  const a = createFilmClock(make, { step: 1 / 30 });
  a.seek(2); a.seek(9);
  const b = createFilmClock(make, { step: 1 / 30 });
  b.seek(9);
  assert.equal(snap(a.state), snap(b.state));
  const c = createFilmClock(make, { step: 1 / 30 });
  c.seek(20); c.seek(9);                           // backwards rebuilds
  assert.equal(snap(c.state), snap(b.state));
  assert.equal(b.frame, 270);
});

test('advance never takes a step longer than MAX_STEP', () => {
  const steps = [];
  const fake = { update(dt) { steps.push(dt); return { dt }; } };
  advance(fake, 1.05, { x: 0, z: 0 });
  assert.equal(steps.length, 11);
  assert.ok(steps.every((s) => s <= MAX_STEP + 1e-12));
  assert.ok(Math.abs(steps.reduce((x, y) => x + y) - 1.05) < 1e-9);
  steps.length = 0; advance(fake, 0); assert.deepEqual(steps, [0]);
});

const rgb = () => ({ r: 0, g: 0, b: 0, setRGB(r, g, b) { Object.assign(this, { r, g, b }); return this; } });
const vec = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); return this; } });
const light = () => ({ position: vec(), color: rgb(), groundColor: rgb(), intensity: 0 });

test('the bridge lights by the sun at noon and the moon at night, and thickens the fog', () => {
  const at = (preset, hour) => createWeather({ preset, hour, day: 135, latitude: 46.7, seed: 7, transition: 0 }).update(0.1, { x: 0, z: 0 });
  const sun = light(), hemi = light(), fog = { color: rgb(), density: 0 };
  const day = applyWeatherLight(at('clear', 13), { sun, hemi, fog });
  assert.equal(day.body, 'sun');
  assert.ok(sun.position.y > 200 && sun.intensity > 2);
  const clearDensity = fog.density;
  const h = at('clear', 13).horizon, spread = (c) => Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
  assert.ok(spread(hemi.color) < spread(h) * 1.6 * .6, 'the sky fill is less saturated than the horizon band');
  const night = applyWeatherLight(at('clear', 23.5), { sun, hemi, fog });
  assert.equal(night.body, 'moon');
  assert.ok(sun.intensity < 1 && sun.color.b > sun.color.r);
  applyWeatherLight(at('fog', 9), { fog });
  assert.ok(fog.density > clearDensity * 20, 'fog shortens the view');
  assert.ok(visibility(at('fog', 9)) < 500 && visibility(at('clear', 13)) > 15000);
});
