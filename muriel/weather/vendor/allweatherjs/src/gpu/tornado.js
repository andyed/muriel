import { NodeMaterial } from 'three/webgpu'
import {
  cameraProjectionMatrix, cameraViewMatrix, sampler, texture3D, uniform, uv, vec4, wgslFn
} from 'three/tsl'
import { assembleSkyShader } from './assemble.js'

// The WebGPU path marches the same GLSL source, translated once.
export function gpuTornado(u, volume) {
  const { wgsl, controls, images } = assembleSkyShader(
    'varying vec2 uvSky;\n' + volume + 'void main(){gl_FragColor=march(uvSky*2.-1.);}', 'tornado')
  const nodes = {}
  const input = (name, type) => nodes[name] ??=
    uniform(u[name].value, u[name].value.isColor ? 'color' : type)
  const farthest = uniform(1, 'float').onRenderUpdate(() => u.farthest.value)
  nodes.farthest = farthest
  const values = [uv(), ...controls.map(({ name, type }) => input(name, type))]
  for (const { name } of images) {
    const image = texture3D(u[name].value)
    values.push(image, sampler(image))
  }
  const material = new NodeMaterial()
  // Like the WebGL material: the march applies its own haze.
  material.fog = false
  const corner = uv().mul(2).sub(1)
  const position = input('planeCentre', 'vec3')
    .add(input('planeX', 'vec3').mul(corner.x)).add(input('planeY', 'vec3').mul(corner.y))
  const project = point => cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(point, 1))
  material.vertexNode = project(position)
  const seen = wgslFn(wgsl)(...values).toVar()
  const eye = input('eye', 'vec3')
  const distance = seen.a.floor().div(1023).mul(farthest)
  const clip = project(position.sub(eye).normalize().mul(distance).add(eye))
  material.depthNode = clip.z.div(clip.w).clamp(0, 1)
  material.fragmentNode = vec4(seen.rgb, seen.a.fract().div(.999))
  return material
}
