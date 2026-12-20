# muriel-weather

Procedural skies, rain, snow, fog, lightning and weather sound for Three.js scenes: [AllWeatherJS](https://github.com/maxliebscher/AllWeatherJS) by Max Liebscher (MIT), vendored unchanged, plus two muriel additions.

- **Film clock** (`clock.mjs`). `createFilmClock(make, { step })` steps the weather only in fixed frames and rebuilds it to seek backwards, so frame N is the same frame on every run. `advance(weather, seconds, eye)` splits a long update into steps of at most 0.1 s, which AllWeatherJS needs to resolve impacts.
- **Light bridge** (`host.mjs`). `applyWeatherLight(state, { sun, hemi, fog, flash })` puts the weather on an ordinary scene: the directional light follows the sun (the moon at night) with the state's tint, the hemisphere light takes the horizon colour, `FogExp2` takes a density from the visibility, and a point light flashes with lightning. `visibility(state)` gives the visibility in metres.

```js
import * as THREE from 'three';
import { createWeather, createWeatherSky, createPrecipitation, applyWeatherLight, createFilmClock } from 'muriel-weather';

const clock = createFilmClock(() => createWeather({ preset: 'snow', seed: 2042, hour: 11, day: 135, latitude: 46.7 }), { step: 1 / 60 });
const sky = await createWeatherSky({ renderer, scene, camera });
const snow = createPrecipitation({ scene, groundAt: () => 0 });
// each frame, at film time t:
const state = clock.seek(t);
applyWeatherLight(state, { sun, hemi, fog: scene.fog });
sky.update(state);
snow.update(camera, state, clock.step);
renderer.render(scene, camera);
```

`muriel-weather/headless` is the simulation, the clock and the bridge without Three.js. `muriel-weather/allweatherjs/<file>` reaches any upstream module, such as `lightning.js`.

The sky needs WebGL 2 with `EXT_color_buffer_float`, or WebGPU. Upstream's guides are in `vendor/allweatherjs/docs/`; start with `weather.md` and `sky.md`.
