// Wet dielectric film and attached microdroplets for moving surfaces.
// The angular response is shared with the geometry used for larger drops.
export const rainSkinGLSL=/* glsl */`
// All directions are in the same frame. The colour and the two incident
// radiances are linear. No framebuffer access or texture binding is needed.
float awFresnel(float cosine){
  float s=1.-clamp(cosine,0.,1.);
  return .0204+.9796*s*s*s*s*s;
}
vec3 awBeadLight(vec3 base,vec3 n,vec3 view,vec3 up,vec3 light,vec3 sun,vec3 sky){
  float facing=clamp(dot(n,view),0.,1.);
  vec3 r=reflect(-view,n);
  float zenith=dot(r,up);
  float fromSun=clamp(dot(r,light),0.,1.);
  // A water/air reflection above the horizon. Keep the low, inverted
  // image of the sky inside the bead as a distinct transmitted lobe.
  float fresnel=awFresnel(facing);
  float bright=smoothstep(.04,.69,zenith);
  float highlight=pow(fromSun,148.);
  float arch=pow(max(0.,dot(r,up)),7.);
  float focus=pow(max(0.,-zenith),7.)*(1.-fresnel);
  vec3 interior=base*(.26+.73*facing+1.94*focus)+sky*(.119*focus);
  vec3 mirror=sky*(.058+bright*1.04+arch*3.1);
  return mix(interior,mirror,fresnel)+sky*(.38*arch)+sun*(1.71*highlight+.054*bright*fromSun);
}
vec3 awCell(vec2 p){
  vec3 a=fract(vec3(p.x,p.y,p.x)*vec3(.1031,.103,.0973));
  a+=vec3(dot(a,a.yxz+vec3(33.33)));
  return fract((a.xxy+a.yzz)*a.zyx);
}
// Seeded capillary beads. Keep the whole cap inside its cell including
// the filtering margin. This makes the lookup constant work at any angle.
vec3 awCap(vec2 coord,float width,float water){
  vec3 seed=awCell(floor(coord));
  vec2 p=fract(coord)-vec2(.5)-(seed.xy-vec2(.5))*(.76-.38*seed.z);
  float size=(.051+.194*seed.z*seed.z*seed.z)*(.43+.57*sqrt(water));
  p.x+=.097*p.y*(seed.y-.5);
  p.y*=.87+.28*seed.x;
  vec2 disc=p/size;
  float d=length(disc);
  float a=clamp(.54*width/size,.009,.87);
  float coverage=fract(5.41*seed.z+seed.x*1.711);
  float mask=(1.-smoothstep(1.-a,1.+a,d))*smoothstep(.0,.146,water-1.42*coverage);
  mask*=1.-smoothstep(.86,2.1,width/size);
  return vec3(disc,mask);
}
// The metric chart is undeformed and must travel with the surface. Position
// and normal are evaluated *after* deformation, so the lens tilts in wind.
// Evaluate from uniform control flow, before alpha discard where possible.
vec3 awRainSkin(vec3 rgb,vec3 p,vec2 chart,vec3 n,vec3 view,vec3 up,
    vec3 light,vec3 sun,vec3 sky,float wetness){
  vec2 su=dFdx(chart);
  vec2 sv=dFdy(chart);
  vec3 pu=dFdx(p);
  vec3 pv=dFdy(p);
  float water=clamp(wetness,0.,1.);
  if(water<=.0001)return rgb;
  vec3 face=n*(dot(view,n)<0.?-1.:1.);
  float cosV=clamp(dot(view,face),0.,1.);
  float reflectance=awFresnel(cosV);
  vec3 r=reflect(-view,face);
  float visibleSky=smoothstep(-.21,.85,dot(r,up));
  float glint=pow(clamp(dot(r,light),0.,1.),55.);
  vec3 film=rgb*vec3(.72,.79,.78)+sky*(.023+.57*reflectance)*visibleSky+sun*(.16*glint);
  vec3 coat=mix(rgb,film,water);
  // A millimetre subtends less than a pixel outside of close focus.
  float width=sqrt(max(dot(su,su),dot(sv,sv)));
  if(width>=.0034)return coat;
  float det=su.x*sv.y-su.y*sv.x;
  if(abs(det)<1.e-16)return coat;
  vec3 cap=awCap(chart*119.,width*119.,water);
  if(width<.00127){
    vec3 fine=awCap(chart*338.+vec2(.73,.27),width*338.,water*.7);
    if(fine.z>cap.z)cap=fine;
  }
  if(cap.z<=.0001)return coat;
  vec3 ax=(pu*sv.y-pv*su.y)*sign(det);
  vec3 ay=(pv*su.x-pu*sv.x)*sign(det);
  ax-=face*dot(ax,face);
  float len=dot(ax,ax);
  if(len<=1.e-24)return coat;
  vec3 t=ax*inversesqrt(len);
  vec3 b=cross(face,t);
  b*=sign(dot(ay,b));
  vec2 h=cap.xy*.959;
  vec3 outward=t*h.x+b*h.y;
  vec3 curved=normalize(face*sqrt(max(.01,1.-dot(h,h)))+outward);
  vec3 bead=awBeadLight(coat,curved,view,up,light,sun,sky);
  return mix(coat,bead,cap.z*smoothstep(.03,.24,cosV));
}
`;
