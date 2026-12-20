import { clamp, float, mix, positionView, screenUV, select, texture, uniform, vec2, vec4 } from 'three/tsl'
import { airVolume as shape } from '../clouds/atmosphere.js'

/**
 * Bind once to a sky's airUniforms. The returned function takes a lit
 * colour in linear light and adds the air between it and the camera. Depth
 * is measured along the view axis in metres.
 * The GLSL counterpart is airPerspective.
 */
export function createAirPerspective(inputs) {
  const source = inputs?.airVolume
  if (!source?.value?.isTexture) throw new TypeError('Expected airUniforms from a sky with an atmosphere')
  const atlas = texture(source.value)
  const { size, slices, far } = shape
  const reach = uniform(far * 1000).onRenderUpdate(() => {
    atlas.value = source.value
    return far * 1000
  })

  return function airPerspective(surface, depth = positionView.z.negate(), screen = screenUV) {
    const w = clamp(float(depth).div(reach), 0, 1).sqrt().mul(slices)
    const upper = clamp(w.ceil(), 1, slices)
    const part = clamp(w.mul(w).sub(upper.sub(1).mul(upper.sub(1))).div(upper.mul(2).sub(1)), 0, 1)
    // Row zero of the volume is the lower edge of the picture.
    const x = clamp(screen.x, 0, 1).mul(size - 1).add(.5).div(size)
    const y = clamp(screen.y, 0, 1).oneMinus().mul(size - 1).add(.5).div(size)
    const slice = n => atlas.sample(vec2(x.add(n).div(slices), y)).level(0)
    const before = select(upper.lessThan(1.5), vec4(0, 0, 0, 1), slice(upper.sub(2).max(0)))
    const air = mix(before, slice(upper.sub(1)), part)
    return surface.mul(air.a).add(air.rgb)
  }
}
