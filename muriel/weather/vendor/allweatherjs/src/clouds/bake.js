import {makeCloudNoise} from './noise.js';
import {bakeDaylight} from '../weather/solar-air.js';

export function bakeSky(){
  return {daylight:bakeDaylight(),noise:makeCloudNoise()};
}
