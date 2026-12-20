export const shadowLookup=/*glsl*/`
uniform sampler2D cloudShadeMap;
uniform vec3 cloudCentre,cloudAxisU,cloudAxisV;
uniform float cloudStrength;
vec2 sunGrid(vec3 p){
  vec3 v=p-cloudCentre;
  return vec2(dot(v,cloudAxisU),dot(v,cloudAxisV));
}
float cloudShade(vec2 uv,float blur){
  return textureLod(cloudShadeMap,uv+.5,blur).r;
}
float cloudShadow(vec3 p){
  vec2 uv=sunGrid(p);
  float nearGrid=1.-smoothstep(.428,.495,max(abs(uv.x),abs(uv.y)));
  return cloudStrength*nearGrid*cloudShade(uv,.65);
}
`;

export const airShafts=/*glsl*/`
uniform vec3 cloudAir;
uniform float cloudPath;
// Integrate light through the same gaps above the foothills and in front
// of the cloud base. The sun's shadow plane is also a light-space field
// for points in the air. Stop at the actual receiver, including tree hits.
vec3 sunWindow(vec3 ro,vec3 ray,float distance,float mu){
  if(cloudAir.r<.002||distance<=34.||mu<=.46)return vec3(0.);
  if(cloudPath>0.){
    // Sample one continuous light shaft up to the first receiver. Spacing
    // grows with depth, with a matching filter footprint in the sun atlas.
    float reach=min(2550.,distance);
    vec2 grid=sunGrid(ro);
    vec2 span=sunGrid(ro+ray*reach)-grid;
    float column=0.;
    float visibility=1.;
    for(int k=0;k<20;k++){
      float f=(float(k)+.5)/20.;
      float u=f*(.74+.26*f);
      float stepLength=(.74+.52*f)/20.;
      vec2 uv=grid+span*u;
      float blur=clamp(log2(max(1.,length(span)*stepLength*355.)),.29,2.95);
      float clear=1.-cloudShade(uv,blur);
      float scatter=1.-exp(-cloudPath*reach*stepLength);
      float valid=1.-smoothstep(.43,.50,max(abs(uv.x),abs(uv.y)));
      column+=visibility*scatter*clear*valid;
      visibility*=1.-scatter;
    }
    float phase=.14*pow(mu,4.)+.7*pow(mu,12.)+.29*pow(mu,85.);
    return cloudAir*column*phase*smoothstep(34.,130.,distance);
  }
  float lengthMetres=min(1100.,distance);
  vec2 a=sunGrid(ro),b=sunGrid(ro+ray*lengthMetres);
  float sum=0.;
  float footprint=clamp(log2(1.+length(b)*52.)-2.,.22,1.9);
  for(int j=0;j<8;j++){
    float u=(float(j)+.5)/8.;
    sum+=1.-cloudShade(mix(a,b,u),footprint+u*.37);
  }
  float visible=sum*.125;
  float forward=pow(mu,6.)*.56+pow(mu,38.)*.69+pow(mu,245.)*.5;
  float air=1.-exp(-.00167*(lengthMetres-34.));
  float gain=.065*visible+.79*smoothstep(.16,.88,visible);
  float top=max(0.,ray.y);
  return cloudAir*air*gain*forward*smoothstep(.62,.85,mu)*(1.-.91*smoothstep(.12,.43,top));
}
`;
