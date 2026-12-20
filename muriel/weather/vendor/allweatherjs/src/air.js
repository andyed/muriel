// Integrate an exponential height distribution along a straight segment.
// Evaluating from the lower end avoids overflow on rays pointing down.
// The quotient has a removable singularity at the horizontal.
export function layerPath(distance,y0,y1,base,height){
  if(!(distance>=0)||!(height>0)||![distance,y0,y1,base,height].every(Number.isFinite)){
    throw new RangeError('Expected finite heights and non-negative distance');
  }
  const span=Math.abs(y1-y0)/height;
  const density=Math.exp(Math.min((base-Math.min(y0,y1))/height,5));
  return distance*density*(span>1e-5?-Math.expm1(-span)/span:1-.5*span);
}

// Bulk extinction per metre. The low layer pools in hollows, the taller
// aerosol layer carries the sunset to the next range. The last term
// models extra suspended droplets and ice independent of the ground film.
export function airProfile(state,base=0,out={}){
  out.x=base;
  out.y=.000118+.000043*state.clouds;
  out.z=.000015+.013*state.fog*state.fog;
  out.w=.00123*state.rain+.00187*state.snow;
  return out;
}

export function transmission(profile,distance,y0,y1){
  const high=layerPath(distance,y0,y1,profile.x,867);
  const low=layerPath(distance,y0,y1,profile.x,89);
  const wet=layerPath(distance,y0,y1,profile.x,270);
  return Math.exp(-profile.y*high-profile.z*low-profile.w*wet);
}

// Functions only. No global bindings. The same calls can be used on a
// surface, a reflected ray or a transparent particle at its own depth.
export const aerialPerspective=/*glsl*/`
float weatherLayerPath(float distanceM,float y0,float y1,float base,float height){
  float span=abs(y1-y0)/height;
  float density=exp(min(5.,(base-min(y0,y1))/height));
  float scale=span<.002?1.-.5*span:(1.-exp(-span))/max(span,.000001);
  return distanceM*density*scale;
}
float weatherTransmission(vec4 profile,float distanceM,float y0,float y1){
  vec3 air=vec3(weatherLayerPath(distanceM,y0,y1,profile.x,867.),
    weatherLayerPath(distanceM,y0,y1,profile.x,89.),
    weatherLayerPath(distanceM,y0,y1,profile.x,270.));
  return exp(-dot(profile.yzw,air));
}
vec3 weatherAir(vec3 surface,vec3 horizon,vec3 cool,vec3 warm,
                float visibility,float facing,float light,float fog){
  float scatter=1.-visibility;
  float veil=mix(scatter,1.,fog);
  float nearSun=pow(max(0.,facing),9.);
  vec3 air=mix(cool,horizon,veil*veil);
  air+=warm*(light*nearSun*(1.-veil)*.46);
  return mix(surface,air,scatter);
}
`;
