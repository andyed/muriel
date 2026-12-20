import { abs, dot, max, positionWorld, smoothstep, texture, uniform, vec2 } from 'three/tsl'

/**
 * Bind once to a sky's shadowUniforms. The returned function accepts a
 * world-position node and returns the fraction of direct light obscured.
 */
export function createCloudShadow(inputs) {
  const { cloudShadeMap, cloudCentre, cloudAxisU, cloudAxisV, cloudStrength } = inputs ?? {}
  if (!cloudShadeMap?.value?.isTexture || !cloudCentre?.value?.isVector3 ||
    !cloudAxisU?.value?.isVector3 || !cloudAxisV?.value?.isVector3 ||
    !Number.isFinite(cloudStrength?.value)) {
    throw new TypeError('Expected shadowUniforms from a weather sky')
  }
  const atlas = texture(cloudShadeMap.value)
  const centre = uniform(cloudCentre.value)
  const axisU = uniform(cloudAxisU.value)
  const axisV = uniform(cloudAxisV.value)
  // Keep the entire lookup on one render update, even when the host swaps
  // a texture or replaces a vector rather than mutating its components.
  const strength = uniform(cloudStrength.value).onRenderUpdate(() => {
    atlas.value = cloudShadeMap.value
    centre.value = cloudCentre.value
    axisU.value = cloudAxisU.value
    axisV.value = cloudAxisV.value
    return cloudStrength.value
  })

  return function cloudShadow(world = positionWorld) {
    const relative = world.sub(centre)
    const grid = vec2(dot(relative, axisU), dot(relative, axisV))
    const edge = max(abs(grid.x), abs(grid.y))
    const fade = smoothstep(.428, .495, edge).oneMinus()
    // The native atlas and the WebGL light plane have the same texel order.
    const shade = atlas.sample(grid.add(.5)).level(.65).r
    return strength.mul(fade).mul(shade)
  }
}
