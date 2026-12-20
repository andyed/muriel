import {bakeSky} from './bake.js';

const fields=bakeSky();
self.postMessage(fields,[fields.daylight.buffer,fields.noise.buffer]);
