import {
  DataTexture, DoubleSide, DynamicDrawUsage, Frustum, Group,
  InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter,
  Matrix4, MeshBasicMaterial, PlaneGeometry, Sphere, Vector3
} from 'three'
import { createPrecipitationField } from './precipitation-core.js'

const clamp = x => Math.min(1, Math.max(0, x))
const bell = x => Math.exp(-x * x)

// Each map is generated once. Stock materials support the WebGL and
// WebGPU renderers without a shader patch or an extra scene pass.
function particleMap(kind, optical = false) {
  const width = kind === 'rain' ? 16 : 64, height = 64
  const data = new Uint8Array(width * height * 4)
  let k = 0
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const x = (2 * i + 1) / width - 1
    const y = (2 * j + 1) / height - 1
    const r = Math.hypot(x, y), a = Math.atan2(y, x)
    let alpha = 0, tone = 1
    if (kind === 'rain') {
      const t = .5 * (y + 1)
      alpha = optical
        ? bell(x * (2.14 + t * .61)) * Math.sin(Math.PI * t) ** .82 * (1 - .39 * t)
        : bell(x * (1.66 + t)) * clamp(t * 18) * (1 - t ** 1.6)
    } else if (kind === 'snow') {
      const edge = .84 + .09 * Math.sin(6 * a) + .05 * Math.cos(9 * a)
      alpha = clamp((edge - r) * 2.8) * bell(r * 1.22)
    } else if (kind === 'ring') {
      const wave = r + .011 * Math.cos(a * 5) + .007 * Math.sin(a * 9)
      const crest = bell((wave - .82) * 24)
      const trough = bell((wave - .72) * 15)
      alpha = (crest + .59 * trough + .26 * bell((wave - .46) * 18)) *
        (.77 + .23 * Math.cos(2 * a + .8))
      tone = 1 - .91 * trough
    } else {
      // Narrow jets break up above the base of a splash.
      for (let n = -3; n <= 3; n++) {
        const h = .46 + .35 * Math.sin(8.9 * n + 4)
        const ridge = n * (.18 + .09 * y)
        alpha += bell((x - ridge) * 21) * (bell((y - h) * 11) + .73 * bell((y - h + .42) * 3.2))
      }
      alpha += .5 * bell(x * 2) * bell((y + .7) * 6)
    }
    data[k++] = Math.round(228 * tone)
    data[k++] = Math.round(242 * tone)
    data[k++] = Math.round(255 * tone)
    data[k++] = Math.round(255 * clamp(alpha))
  }
  const map = new DataTexture(data, width, height)
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  return map
}

function layer(group, kind, capacity, order) {
  const quad = new PlaneGeometry(1, 1)
  const tint = new InstancedBufferAttribute(new Float32Array(capacity * 4).fill(1), 4)
  quad.setAttribute('color', tint.setUsage(DynamicDrawUsage))
  const material = new MeshBasicMaterial({
    map: particleMap(kind), vertexColors: true, transparent: true,
    depthWrite: false, side: DoubleSide, forceSinglePass: true
  })
  const mesh = new InstancedMesh(quad, material, capacity)
  mesh.name = 'Precipitation ' + kind
  mesh.renderOrder = order
  mesh.visible = mesh.frustumCulled = false
  mesh.raycast = () => {}
  mesh.instanceMatrix.setUsage(DynamicDrawUsage)
  mesh.count = 0
  group.add(mesh)

  function draw(point, across, up, alpha) {
    const index = mesh.count++
    const m = mesh.instanceMatrix.array, i = index * 16
    m[i] = across.x
    m[i + 1] = across.y
    m[i + 2] = across.z
    m[i + 4] = up.x
    m[i + 5] = up.y
    m[i + 6] = up.z
    m[i + 8] = across.y * up.z - across.z * up.y
    m[i + 9] = across.z * up.x - across.x * up.z
    m[i + 10] = across.x * up.y - across.y * up.x
    m[i + 12] = point.x
    m[i + 13] = point.y
    m[i + 14] = point.z
    tint.array[4 * index + 3] = alpha
  }

  function finish() {
    mesh.visible = mesh.count > 0
    if (mesh.visible) {
      for (const attr of [mesh.instanceMatrix, tint]) {
        attr.clearUpdateRanges()
        attr.addUpdateRange(0, mesh.count * attr.itemSize)
        attr.needsUpdate = true
      }
    }
    return mesh.visible ? 1 : 0
  }

  function dispose() {
    mesh.removeFromParent()
    mesh.dispose()
    material.map.dispose()
    material.dispose()
    quad.dispose()
  }

  return { mesh, draw, finish, dispose }
}

// A circumscribed octagon covers the full expansion of the wave even
// along diagonal banks. The centre sample also exposes its exact radius
// for hosts with an analytic distance to the shoreline.
function onWater(ringAt, hit) {
  const { x, z } = hit, r = hit.size * (.1035 + .13 * hit.wetness)
  if (!ringAt(x, z, r)) return false
  const d = r * (Math.SQRT2 - 1)
  return ringAt(x - r, z - d, 0) && ringAt(x - r, z + d, 0) &&
    ringAt(x + r, z - d, 0) && ringAt(x + r, z + d, 0) &&
    ringAt(x - d, z - r, 0) && ringAt(x + d, z - r, 0) &&
    ringAt(x - d, z + r, 0) && ringAt(x + d, z + r, 0)
}

/**
 * Add a local field of rain, snow, surface rings and splash jets.
 * The supplied scene uses world metres and +Y up. Call update before render.
 */
export function createPrecipitation({
  scene, quality, seed, groundAt, roofAt, volume, exposure = .015, ringAt, receiver,
  rainDensity, snowDensity, dropDiameters
} = {}) {
  if (!scene?.isObject3D) throw new TypeError('Supply a Three.js scene or world-space group')
  if (!Number.isFinite(exposure) || exposure <= 0) throw new RangeError('Expected positive exposure in seconds')
  if (ringAt !== undefined && typeof ringAt !== 'function') throw new TypeError('Expected a ringAt function')
  const field = createPrecipitationField({
    quality, seed, groundAt, roofAt, volume, receiver, rainDensity, snowDensity, dropDiameters
  })
  const { budget } = field.stats
  const group = new Group()
  group.name = 'AllWeatherJS precipitation'
  const rings = layer(group, 'ring', budget.impacts, 1)
  const splashes = layer(group, 'splash', budget.impacts, 2)
  const snow = layer(group, 'snow', budget.snow + budget.impacts, 3)
  const rain = layer(group, 'rain', budget.rain, 3)
  const rainMaterial = rain.mesh.material, standardMap = rainMaterial.map
  let softMap
  const layers = [rings, splashes, snow, rain]
  scene.add(group)
  const stats = { ...field.stats, rings: 0, splashes: 0, powder: 0, draws: 0 }
  const eye = new Vector3(), right = new Vector3(), vertical = new Vector3()
  const back = new Vector3()
  const a = new Vector3(), b = new Vector3(), sight = new Vector3()
  const projection = new Matrix4(), frustum = new Frustum()
  const sphere = new Sphere(), point = sphere.center
  let disposed = false

  // The entrance pupil projects to a *diameter* on the particle plane.
  // Expand in world space before projection and distribute the same energy
  // over the larger footprint. No background depth or per-drop allocation.
  let pixels, focus, aperture, limit, brightness, shutter
  function defocus(z) {
    return Math.min(limit * z / pixels, aperture * Math.abs(1 - z / focus))
  }

  function falling(optical) {
    sphere.radius = .21
    for (let i = 0; i < field.rain.count; i++) {
      const p = field.rain.slots[i]
      if (!p.alpha) continue
      b.set(-p.vx, p.speed, -p.vz).multiplyScalar(shutter)
      if (shutter > .015) sphere.radius = .5 * b.length() + .015
      point.set(p.x, p.y, p.z).addScaledVector(b, .5)
      if (!frustum.intersectsSphere(sphere)) continue
      sight.subVectors(eye, point)
      a.crossVectors(b, sight)
      if (a.lengthSq() < 1e-10) a.copy(right)
      if (optical) {
        const z = sight.dot(back)
        if (z <= 0) continue
        const size = p.diameter
        const blur = defocus(z)
        const pixel = z / pixels
        const width = Math.max(2.15 * pixel, Math.sqrt(size * size + 1.32 * blur * blur))
        const length = b.length(), stretch = 1 + .83 * blur / length
        const shine = .58 + .31 * Math.cos(p.phase + .78 * p.y) + .11 * Math.sin(2.3 * p.phase)
        // A subpixel streak is filtered across the width of the quad
        // and again by the tapered map. Compensate only below pixel size.
        const unresolved = clamp(1 - size / (1.72 * pixel))
        const coverage = (size / width) ** .74 * (1 + 2.45 * unresolved) / stretch
        const distance = 1 / (1 + z * .063)
        a.setLength(width)
        b.multiplyScalar(stretch)
        rain.draw(point, a, b, clamp(p.alpha * brightness * (.15 + .72 * shine) * coverage * distance))
      } else {
        const width = Math.max(p.size, sight.length() * .00135)
        a.setLength(width)
        rain.draw(point, a, b, p.alpha * .57 * Math.sqrt(p.size / width))
      }
    }
    sphere.radius = .08
    for (let i = 0; i < field.snow.count; i++) {
      const p = field.snow.slots[i]
      if (!p.alpha) continue
      point.set(p.x, p.y, p.z)
      if (!frustum.intersectsSphere(sphere)) continue
      let size = p.size, alpha = p.alpha * .88
      if (optical) {
        const z = sight.subVectors(eye, point).dot(back)
        if (z <= 0) continue
        const core = size * .5, blur = defocus(z)
        size = Math.sqrt(core * core + blur * blur)
        alpha *= core * core / (size * size) * Math.min(1, brightness)
      }
      const u = size * Math.cos(p.angle), v = size * Math.sin(p.angle)
      a.copy(right).multiplyScalar(u).addScaledVector(vertical, v)
      b.copy(vertical).multiplyScalar(u).addScaledVector(right, -v)
      snow.draw(point, a, b, alpha)
    }
  }

  function reactions(optical) {
    sphere.radius = .3
    for (let i = 0; i < field.stats.impacts; i++) {
      const hit = field.impacts[i]
      point.set(hit.x, hit.y + .012, hit.z)
      if (!frustum.intersectsSphere(sphere)) continue
      const t = hit.age / hit.life
      const rise = hit.dx * hit.slopeX + hit.dz * hit.slopeZ
      if (hit.snow) {
        const w = hit.size * (.047 + t * .125)
        point.x += hit.dx
        point.y += rise + .041 * Math.sin(t * Math.PI)
        point.z += hit.dz
        a.copy(right).multiplyScalar(w)
        b.copy(vertical).multiplyScalar(w * .47)
        snow.draw(point, a, b, .34 * (1 - t) ** 2 * (1 - .67 * hit.wetness))
        stats.powder++
        continue
      }
      if (hit.wetness > .03 && (!ringAt || onWater(ringAt, hit))) {
        const d = hit.size * (.047 + (.16 + .26 * hit.wetness) * (1 - (1 - t) ** 2))
        const u = d * Math.cos(hit.angle), v = d * Math.sin(hit.angle)
        a.set(u, hit.slopeX * u + hit.slopeZ * v, v)
        b.set(v, hit.slopeX * v - hit.slopeZ * u, -u)
        rings.draw(point, a, b, .65 * hit.wetness * (1 - t) ** 1.55)
      }
      const phase = hit.age / .146
      if (phase < 1) {
        const scale = optical ? .34 + .14 * Math.sin(hit.angle) : 1
        const h = (.038 + Math.sin(Math.PI * phase) * .107) * hit.size * scale
        point.x += hit.dx
        point.y += rise + h * .42
        point.z += hit.dz
        a.copy(right).multiplyScalar(hit.size * (.055 + .148 * phase) * scale)
        b.copy(vertical).multiplyScalar(h)
        splashes.draw(point, a, b, (optical ? .44 * brightness : .78) * (1 - phase))
      }
    }
  }

  function update(camera, weather, dt, optics) {
    if (disposed) return stats
    if (!camera?.isCamera) throw new TypeError('Supply a Three.js camera')
    camera.getWorldPosition(eye)
    shutter = optics?.exposure ?? exposure
    if (!Number.isFinite(shutter) || shutter <= 0) throw new RangeError('Expected positive exposure in seconds')
    if (optics) {
      const { height, maxRadius } = optics
      focus = optics.focus
      aperture = optics.aperture
      if (!camera.isPerspectiveCamera || ![height, maxRadius, focus, aperture].every(Number.isFinite) ||
          height <= 0 || maxRadius < 0 || focus <= 0 || aperture < 0) {
        throw new RangeError('Expected perspective optics with positive height and focus, nonnegative aperture and maxRadius')
      }
      pixels = .5 * height * Math.abs(camera.projectionMatrix.elements[5])
      limit = 2 * maxRadius
      back.setFromMatrixColumn(camera.matrixWorld, 2).normalize()
      brightness = .17 + .83 * (weather?.daylight ?? 1) + .48 * (weather?.charge ?? 0)
    }
    rainMaterial.map = optics ? (softMap ??= particleMap('rain', true)) : standardMap
    const current = field.update(eye, weather, dt)
    for (const item of layers) item.mesh.count = 0
    right.setFromMatrixColumn(camera.matrixWorld, 0).normalize()
    vertical.setFromMatrixColumn(camera.matrixWorld, 1).normalize()
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth)
    stats.powder = stats.draws = 0
    falling(!!optics)
    reactions(!!optics)
    for (const item of layers) stats.draws += item.finish()
    stats.rain = rain.mesh.count
    stats.snow = snow.mesh.count - stats.powder
    stats.rings = rings.mesh.count
    stats.splashes = splashes.mesh.count
    stats.impacts = current.impacts
    stats.groundSamples = current.groundSamples
    stats.roofSamples = current.roofSamples
    stats.intercepted = current.intercepted
    stats.received = current.received
    return stats
  }

  function dispose() {
    if (disposed) return
    disposed = true
    group.removeFromParent()
    rainMaterial.map = standardMap
    softMap?.dispose()
    for (const item of layers) item.dispose()
    for (const key of Object.keys(stats)) if (typeof stats[key] === 'number') stats[key] = 0
  }

  return { group, update, stats, dispose }
}
