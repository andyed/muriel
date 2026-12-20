// Single scattering at local scales. The scene supplies its own shadow
// lookup, in metres or in a camera-relative frame, on either backend.
export const localAirGLSL=/* glsl */`
// Phase and transmittance are separate from visibility. Pass a ratio of
// visible optical depth to total optical depth, measured along this ray.
float awMistPhase(float mu){
  float g=.58;
  float d=1.+g*g-2.*g*clamp(mu,-1.,1.);
  float hg=(1.-g*g)/(d*sqrt(d));
  return .093*hg+.047+.21*pow(max(0.,mu),24.);
}
// density is measured at the eye. The analytic integral is continuous
// for a horizontal ray. Use zero falloff for a homogeneous medium.
float awMistDepth(float distanceMetres,float heightChange,float density,float falloff){
  float x=clamp(heightChange*falloff,-6.,12.);
  float mean=abs(x)<.002?1.-.5*x:(1.-exp(-x))/x;
  return max(0.,density)*max(0.,distanceMetres)*mean;
}
vec3 awAirColour(vec3 surface,vec3 ambient,vec3 beam,float mu,float depth,float visibility){
  float transmit=exp(-max(0.,depth));
  vec3 inscatter=ambient+beam*(clamp(visibility,0.,1.)*awMistPhase(mu));
  return mix(inscatter,surface,transmit);
}
`;
