import * as T from 'three';
import {volumeWidth} from './noise.js';
import {airSize} from '../weather/solar-air.js';
import {coverageMap} from '../weather/coverage.js';

function daylightTexture(bytes){
  const {view,sun,back}=airSize;
  const texture=new T.Data3DTexture(bytes,view,sun,back);
  texture.name='Daylight · view, sun and azimuth';
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

export function densityTexture(data,width){
  const texture=new T.Data3DTexture(data,width,width,width);
  texture.name='Cumulus · density and convection';
  texture.format=T.RGFormat;
  texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping;
  texture.magFilter=T.LinearFilter;
  texture.minFilter=T.LinearMipmapLinearFilter;
  texture.generateMipmaps=true;
  texture.needsUpdate=true;
  return texture;
}

export function prepareCloudTexture({daylight,noise}){
  const map=coverageMap();
  const coverage=new T.DataTexture(map.data,map.width,map.height);
  coverage.minFilter=coverage.magFilter=T.LinearFilter;
  coverage.wrapS=coverage.wrapT=T.RepeatWrapping;
  coverage.needsUpdate=true;
  const volume=densityTexture(noise,volumeWidth);
  const air=daylightTexture(daylight);
  return {volume:{value:volume},daylight:{value:air},coverage,
    dispose(){coverage.dispose();volume.dispose();air.dispose()}
  };
}
