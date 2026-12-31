function firstFinite(...values) {
  for (const v of values) {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
  }
  return undefined;
}

/**
 * Sync an AllWeatherJS weather state snapshot into a feldenengine WorldSignals blackboard.
 * Only writes signals whose corresponding numeric values are present and finite.
 *
 * @param {object} weatherState - Weather state from createWeather().state / update()
 * @param {{ set: (name: string, value: number) => void }} signals - WorldSignals-compatible blackboard
 * @returns {object} signals
 */
export function syncWorldSignals(weatherState, signals) {
  if (!weatherState || !signals || typeof signals.set !== 'function') return signals;

  const rainIntensity = firstFinite(weatherState.rainIntensity, weatherState.rain);
  if (rainIntensity !== undefined) signals.set('rainIntensity', rainIntensity);

  const snowIntensity = firstFinite(weatherState.snowIntensity, weatherState.snow);
  if (snowIntensity !== undefined) signals.set('snowIntensity', snowIntensity);

  const snowDepth = firstFinite(weatherState.snowDepth, weatherState.snowCover);
  if (snowDepth !== undefined) signals.set('snowDepth', snowDepth);

  const wetness = firstFinite(weatherState.wetness);
  if (wetness !== undefined) signals.set('wetness', wetness);

  const windSpeed = firstFinite(weatherState.windSpeed, weatherState.speed);
  if (windSpeed !== undefined) signals.set('windSpeed', windSpeed);

  const windDir = firstFinite(weatherState.windDir, weatherState.windDirection);
  if (windDir !== undefined) signals.set('windDir', windDir);

  const temperatureC = firstFinite(weatherState.temperatureC, weatherState.temperature);
  if (temperatureC !== undefined) signals.set('temperatureC', temperatureC);

  return signals;
}

/**
 * Create a FeldenEngine ModuleHost-compatible weather module that syncs
 * AllWeatherJS weather state into `ctx.signals` each update tick.
 *
 * @param {object} [options]
 * @param {string} [options.id='allweatherjs']
 * @param {number} [options.priority=0]
 * @param {number} [options.cadence=1]
 * @param {(ctx?: object) => object} [options.createWeatherState]
 */
export function createWeatherModule({
  id = 'allweatherjs',
  priority = 0,
  cadence = 1,
  createWeatherState,
} = {}) {
  let state = null, retired = false;

  return {
    id,
    version: '1.0.0',
    priority,
    cadence,
    writes: [
      'rainIntensity',
      'snowIntensity',
      'snowDepth',
      'wetness',
      'windSpeed',
      'windDir',
      'temperatureC',
    ],

    init(ctx) {
      if (state && typeof state.dispose === 'function') state.dispose();
      retired = false;
      state = typeof createWeatherState === 'function' ? createWeatherState(ctx) : null;
    },

    update(dt, ctx) {
      if (retired) return;
      if (!state && typeof createWeatherState === 'function') {
        state = createWeatherState(ctx);
      }
      if (!state) return;
      const snapshot =
        typeof state.update === 'function'
          ? (state.update(dt, ctx) ?? state.state ?? state)
          : (state.state ?? state);
      if (ctx?.signals) {
        syncWorldSignals(snapshot, ctx.signals);
      }
    },

    dispose() {
      if (state && typeof state.dispose === 'function') {
        state.dispose();
      }
      state = null;
      retired = true;
    },
  };
}
