import {directTint} from './solar-air.js';

const deg=Math.PI/180;
const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};

// Local solar time, +Y up, +X east, north along -Z at zero rotation.
// A simple annual declination is sufficient for lighting. Civil time,
// longitude correction, refraction and ephemerides are outside this model.
export function sunPosition(hour,day=225,latitude=39,north=0,out={}){
  const declination=23.44*deg*Math.sin(2*Math.PI*(day-81)/365);
  const a=latitude*deg,h=(hour-12)*Math.PI/12,yaw=north*deg;
  const e=-Math.cos(declination)*Math.sin(h);
  const n=Math.sin(declination)*Math.cos(a)-Math.cos(declination)*Math.sin(a)*Math.cos(h);
  out.x=Math.cos(yaw)*e+Math.sin(yaw)*n;
  out.z=Math.sin(yaw)*e-Math.cos(yaw)*n;
  out.y=Math.sin(declination)*Math.sin(a)+Math.cos(declination)*Math.cos(a)*Math.cos(h);
  return out;
}

export function illuminate(s,latitude,north){
  const sun=sunPosition(s.hour,s.day,latitude,north,s.sun);
  // A full moon, offset slightly in both phase and inclination.
  sunPosition(s.hour+11.47,s.day+172,latitude,north,s.moon);
  const night=1-smooth(-.19,.051,sun.y);
  const evening=(1-smooth(.055,.52,sun.y))*smooth(-.175,.017,sun.y);
  const day=smooth(-.053,.104,sun.y),lunar=smooth(-.01,.22,s.moon.y)*night;
  const overcast=smooth(.52,.98,s.clouds);
  s.night=night;s.sunset=evening;s.daylight=day;s.moonlight=lunar;
  directTint(s.tint,sun.y);
  const haze=1-(1-overcast*.63)*(1-s.fog)*(1-.59*s.rain)*(1-.42*s.snow);
  const reflect=1-.46*s.rain-.23*s.storm+.23*s.snow;
  const light=(1-night)*reflect;
  const tone=light*(.6-.15*overcast);
  const {horizon:c}=s;
  c.r=.009+light*(.232+.331*evening)*(1-haze)+tone*haze*.934;
  c.g=.015+light*(.356+.001*evening)*(1-haze)+tone*haze;
  c.b=.037+light*(.631-.247*evening)*(1-haze)+tone*haze*1.091;
  s.sunlight=day*(1-.82*overcast)*(1-.88*s.rain)*(1-.77*s.snow)*(1-.92*s.fog);
  s.ambient=.065+.51*(1-night)*(.82+.18*day)*reflect;
  if(s.cloudscape&&!s.passage){
    // A thick local deck suppresses diffuse fill. The direct beam is
    // still available to the patches that the sun map leaves exposed.
    const bank=s.cloudscape.shelf*smooth(.28,.74,s.clouds);
    const fill=(1-.85*bank)*(.33+.67*smooth(-.04,.23,sun.y));
    const scattered=1-(1-fill)*(1-night);
    c.r*=scattered;c.g*=scattered;c.b*=scattered;
    s.ambient*=scattered;
    const sheet=s.cloudscape.stratus*Math.min(1,s.clouds/.15);
    s.sunlight*=smooth(-.029,.146,sun.y)*Math.exp(-2.36*sheet);
    s.ambient+=.082*sheet*day*(1-bank);
  }
}
