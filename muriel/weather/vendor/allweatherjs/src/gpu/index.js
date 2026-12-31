import { DataTexture, DoubleSide, LinearFilter, Mesh, PlaneGeometry, RenderTarget } from 'three'
import { NodeMaterial } from 'three/webgpu'
import { cameraWorldMatrix, positionLocal, sampler, texture, texture3D,
  uniform, uv, vec4, wgslFn } from 'three/tsl'
import { assembleSkyShader } from './assemble.js'
import { prepareVolume } from './volume.js'

function makePass(renderer, refs, source, pass) {
  const { wgsl, controls, images } = assembleSkyShader(source, pass)
  const values = [uv()]
  const bindings = []
  for (const { name, type } of controls) {
    if (name === 'cameraWorld') {
      values.push(cameraWorldMatrix)
      continue
    }
    const ref = refs[name]
    if (!ref) throw new TypeError('Missing ' + pass + ' uniform ' + name)
    const node = uniform(ref.value, ref.value?.isColor ? 'color' : type)
    bindings.push({ node, ref })
    values.push(node)
  }
  let empty
  for (const { name, type } of images) {
    const ref = refs[name]
    if (!ref) throw new TypeError('Missing ' + pass + ' texture ' + name)
    if (!ref.value && !empty) {
      empty = new DataTexture(new Uint8Array(4), 1, 1)
      empty.minFilter = empty.magFilter = LinearFilter
      empty.needsUpdate = true
    }
    if (name === 'cloudNoise') prepareVolume(renderer, ref.value)
    const image = type === 'sampler3D' ? texture3D(ref.value) : texture(ref.value ?? empty)
    bindings.push({ node: image, ref })
    values.push(image, sampler(image))
  }
  const material = new NodeMaterial()
  material.name = 'AllWeatherJS ' + pass
  material.depthWrite = material.depthTest = false
  material.fog = false
  material.side = DoubleSide
  // Invert the offscreen raster once. UV (0,0) then addresses the first
  // texel on both APIs, including the smaller moving viewport at (0,0).
  material.vertexNode = pass === 'display'
    ? vec4(positionLocal.xy, renderer.reversedDepthBuffer ? 0 : 1, 1)
    : vec4(positionLocal.x, positionLocal.y.negate(), 0, 1)
  material.fragmentNode = wgslFn(wgsl)(...values)
  if (empty) material.addEventListener('dispose', () => empty.dispose())
  const mesh = new Mesh(new PlaneGeometry(2, 2), material)
  mesh.frustumCulled = false
  mesh.onBeforeRender = () => {
    for (const { node, ref } of bindings) node.value = ref.value ?? empty
  }
  return mesh
}

/** Create the pass factory only after the WebGPU renderer has initialized. */
export async function createSkyBackend(renderer) {
  if (!renderer.backend?.isWebGPUBackend) throw new TypeError('Expected the native WebGPU backend')
  return {
    maxTextureSize: renderer.backend.device.limits.maxTextureDimension2D,
    target: options => new RenderTarget(1, 1, options),
    makePass: (refs, source, vertex, pass) => makePass(renderer, refs, source, pass)
  }
}
