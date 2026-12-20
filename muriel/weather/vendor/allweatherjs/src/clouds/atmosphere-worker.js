import {bakeAtmosphere} from '../weather/atmosphere.js';

const tables=bakeAtmosphere();
self.postMessage(tables,[tables.beam.buffer,tables.bounce.buffer]);
