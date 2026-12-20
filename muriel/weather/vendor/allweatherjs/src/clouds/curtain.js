import {fallTime} from '../weather/column.js';

const span=1920;
const fall=/*glsl*/`vec3(groundWind.x,0.,groundWind.y)*${fallTime}.`;

// R in the light atlas records cloud coverage.
// BA are free. Use a horizontal metric plane through the viewer for BA,
// distinct from the sun plane, so moving a light cannot steer the rain.
// At 384 px a filtered column covers ten metres. One integration can be
// reused by many land, water and sky fragments. No per-material textures.
export const bakeRain=layered=>/*glsl*/`
vec2 rainAlongGround(vec2 cell){
  if(rainFront<.001||heightASL>=baseHeight)return vec2(0.);
  vec3 start=origin+flow+fieldBias+(baseHeight-heightASL)*skyAxis-(${fall});
  vec3 leg=(sunAcross*cell.x+cross(skyAxis,sunAcross)*cell.y)*${2*span}.;
  float sum=0.,body=0.;
  for(int j=0;j<7;j++){
    float u=(float(j)+.5)/7.;
    vec3 p=start+leg*u;
    vec4 field=textureLod(weatherFieldMap,weatherUV(p),0.);
    float core=rainCell(field.a);
    ${layered?`if(showerCell.z>0.)core=showerSource(origin.xz+leg.xz*u-groundWind*${fallTime}.);`:''}
    if(stormTiming.y>0.)core=mix(core,stormRain(origin.xz+leg.xz*u),stormTiming.y);
    vec2 wisps=cloudGrain(p/784.,.79);
    float streak=.36+.64*smoothstep(.22,.62,.65*wisps.g+.35*wisps.r);
    body=core*streak;
    sum+=body;
  }
  return vec2(body,1.-exp(-.000306*sum*length(leg)))*rainFront;
}
`;

// At a common azimuth, a hill occludes the part of the column beyond
// the hill. Sky rays reach the far end of the same horizontal lookup.
export const soakedAir=/*glsl*/`
vec2 groundShower(vec3 leg){
  vec3 u=normalize(cloudAxisU);
  vec3 v=cross(vec3(0.,1.,0.),u);
  vec2 side=vec2(dot(leg,u),dot(leg,v));
  float m=length(side);
  vec2 uv=side*(.5/max(${span}.,m*1.013))+.5;
  return textureLod(cloudShadeMap,uv,.35).ba;
}
vec3 rainDistanceColour(vec3 horizon,float core,float air){
  return horizon*(vec3(.83,.848,.86)-vec3(.32,.288,.253)*core+.135*air);
}
`;

// Distant falling water between the viewer and the condensation layer.
// Integrate the same periodic map that sets rain at the observer's position.
// This lives in the existing low resolution sky pass. No screen overlays,
// new samplers or passes. Clouds, the sky and its reflections all see it.
export const showerVeil=/*glsl*/`
// Intersect the actual sloping rain column first. Sampling only the chord
// keeps narrow shafts continuous without tracing the entire horizon.
vec4 localShower(vec3 ray,float h,float mu,float reach){
  if(rainFront<.001||reach<1.||heightASL>=baseHeight)return vec4(0.);
  vec2 sweep=groundWind*${fallTime}.;
  vec2 foot=origin.xz-sweep*(1.-heightASL/baseHeight);
  vec2 trail=ray.xz+sweep*(h/baseHeight);
  vec2 start=cellPoint(foot,showerCell);
  vec2 path=layerAxes(trail)*showerCell.zw;
  float a=max(1.e-12,dot(path,path));
  float b=dot(start,path);
  float disc=b*b-a*(dot(start,start)-1.);
  if(disc<=0.)return vec4(0.);
  float left=max(0.,(-b-sqrt(disc))/a);
  float right=min(reach,(-b+sqrt(disc))/a);
  if(h<-.00001)right=min(right,heightASL/-h);
  if(right<=left)return vec4(0.);
  float stride=(right-left)*.125;
  // Follow a band of drops back to the same part of the parent cell,
  // including when the view only clips its upper section. A column's
  // projected width thus survives integration along many metres of rain.
  float centre=max(0.,-b/a);
  vec2 root=layerAxes(foot+trail*centre+flow.xz);
  float altitude=clamp((heightASL+h*centre)/baseHeight,0.,1.);
  vec3 uvw=vec3(root.x*.00124,root.y*.00041,.34+.024*altitude);
  vec2 band=cloudGrain(uvw,.19);
  vec2 fineBand=cloudGrain(uvw*vec3(4.713,1.702,1.38)+.031*band.g,.61);
  float shafts=smoothstep(.11,.84,.38*band.g+.27*band.r+.21*fineBand.g+.14*fineBand.r);
  float depth=0.;
  float margin=0.;
  for(int j=0;j<8;j++){
    float d=left+(float(j)+.5)*stride;
    float fall=clamp(1.-(heightASL+h*d)/baseHeight,0.,1.);
    vec2 column=foot+trail*d;
    float core=showerSource(column);
    vec2 uv=layerAxes(column+flow.xz);
    vec3 q=vec3(uv*vec2(.00161,.00054),.37+.03*fall);
    vec2 curl=cloudGrain(q,.5);
    vec2 fine=cloudGrain(q*vec3(5.3,1.78,1.47)+.044*curl.r,1.);
    float streak=.59*curl.g+.23*curl.r+.18*fine.g;
    float broken=smoothstep(.22,.7,streak+.3*core-.27*fall);
    float humidity=smoothstep(-.17,.23,core+streak*.56-.56*fall);
    float top=(heightASL+h*d-baseHeight)/layerDepth;
    float density=core*(.31+.83*broken)*humidity*(1.-smoothstep(.0,.175,top));
    depth+=density;
    margin+=density*(1.-core);
  }
  float edge=margin/max(.001,depth);
  float wet=1.-exp(-depth*stride*rainFront*(.0037+.005*shafts));
  float lit=pow(max(0.,mu),5.);
  float elevation=dot(solarDir,skyAxis);
  float dusk=smoothstep(-.117,.04,elevation)*(1.-smoothstep(.067,.234,elevation));
  float gap=1.-shafts;
  float waterLight=.38+.39*edge+.24*gap+.36*(1.-altitude);
  float daylight=smoothstep(-.043,.39,elevation);
  vec3 mist=vec3(.078,.106,.159)*waterLight;
  mist+=vec3(.121,.16,.199)*(1.-lit)*(.67+.54*edge);
  // Forward scattering keeps a translucent silver foot beneath a cold
  // deck, even when the observer stands in the rain shadow.
  float silver=pow(max(0.,mu),14.)*daylight*(1.-.76*altitude);
  mist+=vec3(.274,.241,.179)*silver*(.71+.29*gap);
  vec3 warm=vec3(.091,.059,.053)+vec3(.42,.161,.064)*
    (.55*edge+.34*gap+.42*(1.-altitude));
  mist=mix(mist,warm,dusk*lit);
  mist*=1.-.31*smoothstep(.16,1.12,altitude);
  mist+=vec3(.165,.173,.18)*midCover*daylight*(.96-.42*altitude);
  mist*=1.-.94*night;
  return vec4(mist,wet);
}
`;
export const rainVeil=/*glsl*/`
vec3 showerLight(vec3 background,vec3 ray,float h,float mu,float reach,float clear){
  float wet=max(rainFront,.66*snowfall);
  if(wet<.001||reach<1.||heightASL>=baseHeight)return background;
  vec3 start=origin+flow+fieldBias;
  vec3 sweep=${fall};
  float span=min(3350.,reach);
  float thickness=0.,shaft=0.;
  float behind=0.;
  // Keep the rays aligned with the column at the base. The last part
  // of the fall follows the low wind. Strong cores reach the earth and
  // weak wisps evaporate higher up. A continuous weight avoids popping
  // as the camera passes the toe of a shaft.
  for(int j=0;j<5;j++){
    float d=(float(j)+.5)*(.2*span);
    float below=-layerDepth*cloudLevel(d,h,heightASL);
    float fallen=clamp(below/baseHeight,0.,1.);
    vec3 p=start+ray*d+skyAxis*below-sweep*fallen;
    vec4 source=textureLod(weatherFieldMap,weatherUV(p),0.);
    float water=rainCell(source.a);
    if(stormTiming.y>0.){
      vec2 foot=origin.xz+ray.xz*d+sweep.xz*(1.-fallen);
      water=mix(water,stormRain(foot),stormTiming.y);
    }
    float density=water*(.31+.69*smoothstep(.22,.96,water+source.r*.52-.32*fallen));
    float fades=smoothstep(.03,.46,water+.37-.53*fallen);
    float fade=smoothstep(64.,293.,d)*(1.-smoothstep(1530.,3450.,d));
    // wisps are stretched down the falling column, never painted in
    // screen coordinates. Integrate their contribution before tonemapping.
    vec2 wisps=cloudGrain((p+skyAxis*below*.077)/784.,clamp(d*.00064,0.,2.2));
    float strands=.24+1.01*smoothstep(.26,.64,.65*wisps.g+.35*wisps.r);
    float slice=density*fades*strands*fade;
    thickness+=slice;
    shaft+=slice*(1.-water);
    behind+=slice*smoothstep(250.,1700.,d);
  }
  float depth=wet*span*.000348*thickness;
  float light=shaft/max(.001,thickness),farAir=behind/max(.001,thickness);
  float rim=pow(max(0.,mu),7.)*sunPower();
  vec3 mist=horizonColor*(vec3(.39,.437,.48)+.46*farAir+.43*light);
  mist+=beamColour()*rim*(.17+.54*light);
  // Retain a cooler, almost opaque mass directly below dark cloud.
  float amount=(1.-exp(-depth))*(1.-.52*clear)*(1.-.77*haze);
  return mix(background,mist,amount);
}
`;
