// Include in a GLSL fragment shader alongside the sky.reflection uniforms.
// Use a reflected direction in the current camera's view space. The sky
// texture contains linear light and extinction distance in its alpha channel.
export const skyReflection=/*glsl*/`
uniform mat3 toSky;
uniform vec3 waterHorizon;
uniform sampler2D skyTexture;
vec3 weatherReflection(vec3 reflectedViewRay){
  vec3 q=toSky*reflectedViewRay;
  vec2 p=q.xy/max(.0001,q.z);
  vec2 edge=min(p,1.-p);
  float mask=smoothstep(.002,.066,min(edge.x,edge.y))*smoothstep(0.,.024,q.z);
  vec3 sky=textureLod(skyTexture,clamp(p,vec2(0.),vec2(1.)),0.).rgb;
  return mix(waterHorizon,sky,mask);
}
`;
