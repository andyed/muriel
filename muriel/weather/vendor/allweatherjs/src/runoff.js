// Metres, seconds, +Y up. The leaf supplies its current deformed surface.
// Only airborne contacts and the distribution of rain use a coarse mesh.
const clamp = (x, max = 1) => Math.max(0, Math.min(max, x))
const point = () => ({ x: 0, y: 0, z: 0 })
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z
const cols = 4, rows = 6, lift = .58

function delta(out, a, b, scale = 1) {
  out.x = (a.x - b.x) * scale
  out.y = (a.y - b.y) * scale
  out.z = (a.z - b.z) * scale
}

function cross(out, a, b) {
  out.x = a.y * b.z - a.z * b.y
  out.y = a.z * b.x - a.x * b.z
  out.z = a.x * b.y - a.y * b.x
}

function read(leaf, u, v, out) {
  out.x = out.y = out.z = NaN
  leaf.surface(u, v, out)
  if (!Number.isFinite(out.x) || !Number.isFinite(out.y) || !Number.isFinite(out.z)) {
    throw new TypeError('Expected finite leaf coordinates')
  }
}

function leafState(leaf) {
  if (typeof leaf?.surface !== 'function') throw new TypeError('A leaf needs surface(u, v, out)')
  if (leaf.area !== undefined && !(Number.isFinite(leaf.area) && leaf.area > 0)) {
    throw new RangeError('Expected a positive leaf area in square metres')
  }
  const vertices = [], faces = []
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const k = vertices.length
    vertices.push({ u: i / cols, v: j / rows, ...point(), dx: 0, dy: 0, dz: 0 })
    if (!i || !j) continue
    const a = vertices[k - cols - 2], b = vertices[k - 1], c = vertices[k - cols - 1], d = vertices[k]
    faces.push({ a, b, c, area: 0 }, { a: d, b: c, c: b, area: 0 })
  }
  return { leaf, vertices, faces, area: 0, projected: 0, frame: -2, head: -1, credit: 0, rain: 0 }
}

function slot() {
  return { id: 0, leaf: -1, u: 0, v: 0, ...point(), nx: 0, ny: 1, nz: 0,
    vx: 0, vy: 0, vz: 0, radius: 0, flying: false, speed: 0, pin: 0,
    du: 0, dv: 0, slope: 0, age: 0, source: -1, mx: 0, my: 0, mz: 0, outlet: 0 }
}

/** Persistent macro droplets on parametrised leaves. Read drops[0..count) after update. */
export function createLeafRunoff({
  leaves, seed = 1, capacity = 256, groundAt = () => 0, onImpact, directRain = true
} = {}) {
  if (!Array.isArray(leaves)) throw new TypeError('Expected an array of leaves')
  if (typeof directRain !== 'boolean') throw new TypeError('Expected a boolean directRain')
  if (!Number.isInteger(seed)) throw new TypeError('Expected an integer runoff seed')
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError('Expected a positive integer capacity')
  if (typeof groundAt !== 'function' || (onImpact != null && typeof onImpact !== 'function')) {
    throw new TypeError('Expected groundAt and onImpact functions')
  }
  const blades = leaves.map(leafState), drops = Array.from({ length: capacity }, slot)
  const next = new Int32Array(capacity)
  const stats = { count: 0, attached: 0, flying: 0, time: 0, spawned: 0, merged: 0,
    dripped: 0, caught: 0, landed: 0, evaporated: 0, escaped: 0, overflow: 0 }
  const a = point(), b = point(), uAxis = point(), vAxis = point(), normal = point()
  const patch = {}, contact = { leaf: -1, u: 0, v: 0, mx: 0, my: 0, mz: 0 }
  let state, frame, rain, water, windX, windZ, drying
  function random() {
    state = Math.imul(1664525, state) + 1013904223 >>> 0
    return state / 4294967296
  }
  function reset() {
    for (const key in stats) stats[key] = 0
    state = seed >>> 0
    frame = 0
    patch.frame = -1
    for (const blade of blades) {
      blade.frame = -2
      blade.head = -1
      blade.credit = random()
    }
  }

  function rimCost(leaf, u, v, spread) {
    read(leaf, u, v, b)
    delta(normal, b, a)
    return spread * Math.sqrt(dot(normal, normal)) + normal.y
  }

  function tangents(leaf, u, v) {
    const e = .004, vi = Math.max(e, Math.min(1 - e, v))
    const l = clamp(u - e), r = clamp(u + e), s = clamp(v - e), t = clamp(v + e)
    read(leaf, r, vi, a)
    read(leaf, l, vi, b)
    delta(uAxis, a, b, 1 / (r - l))
    read(leaf, u, t, a)
    read(leaf, u, s, b)
    delta(vAxis, a, b, 1 / (t - s))
    cross(normal, uAxis, vAxis)
    return dot(normal, normal)
  }

  // Resolve gravity against the full surface metric. This also handles
  // skewed parameter lines and a blade narrowing to zero width at its tip.
  function place(p) {
    const { leaf } = blades[p.leaf], { u, v } = p
    const det = tangents(leaf, u, v)
    if (det > 1e-22) {
      const inv = (normal.y < 0 ? -1 : 1) / Math.sqrt(det)
      p.nx = normal.x * inv
      p.ny = normal.y * inv
      p.nz = normal.z * inv
      p.slope = Math.sqrt(p.nx * p.nx + p.nz * p.nz)
      const k = p.slope > 1e-8 ? 1 / (det * p.slope) : 0
      const uv = dot(uAxis, vAxis)
      p.du = (uv * vAxis.y - dot(vAxis, vAxis) * uAxis.y) * k
      p.dv = (uv * uAxis.y - dot(uAxis, uAxis) * vAxis.y) * k
      // Above the capillary scale, a pool on a nearly level blade spreads
      // to a rim. Model a single outlet instead of a growing film mesh.
      const spread = clamp((p.radius - .0026) * 210)
      if (spread > p.slope) {
        const width = Math.sqrt(dot(uAxis, uAxis)), length = Math.sqrt(dot(vAxis, vAxis))
        if (!p.outlet) {
          // Prefer the nearest low edge and keep it through small gusts.
          read(leaf, u, v, a)
          const left = rimCost(leaf, 0, v, spread), right = rimCost(leaf, 1, v, spread)
          const base = rimCost(leaf, u, 0, spread), tip = rimCost(leaf, u, 1, spread)
          p.outlet = Math.min(left, right) < Math.min(base, tip) ? (left < right ? -1 : 1) : (base < tip ? -2 : 2)
        }
        p.slope = spread
        p.du = Math.abs(p.outlet) === 1 ? p.outlet / width : 0
        p.dv = Math.abs(p.outlet) === 2 ? p.outlet / (2 * length) : 0
      }
    } else {
      p.ny = 1
      p.nx = p.nz = p.du = p.dv = p.slope = 0
    }
    read(leaf, u, v, a)
    p.x = a.x + lift * p.radius * p.nx
    p.y = a.y + lift * p.radius * p.ny
    p.z = a.z + lift * p.radius * p.nz
  }

  function addDrop(leaf, u, v, radius = .001) {
    if (!Number.isInteger(leaf) || !blades[leaf] || !(radius > 0) || !Number.isFinite(radius) ||
      !Number.isFinite(u) || !Number.isFinite(v) || u < 0 || u > 1 || v < 0 || v > 1) {
      throw new RangeError('Invalid leaf, UV or radius')
    }
    if (stats.count === capacity) { stats.overflow++; return null }
    const p = drops[stats.count]
    p.leaf = leaf
    p.u = u
    p.v = v
    p.radius = radius
    p.outlet = 0
    place(p)
    p.vx = p.vy = p.vz = p.speed = p.age = 0
    p.source = -1
    p.flying = false
    p.pin = .78 + .44 * random()
    p.id = ++stats.spawned
    p.mx = p.my = p.mz = 0
    stats.count++
    stats.attached++
    return p
  }

  // Refresh once per host frame, including a swept box for moving leaves.
  function mesh(blade) {
    if (blade.frame === frame) return
    const moved = blade.frame === frame - 1
    blade.frame = frame
    blade.x0 = blade.y0 = blade.z0 = Infinity
    blade.x1 = blade.y1 = blade.z1 = -Infinity
    for (const p of blade.vertices) {
      const { x, y, z } = p
      read(blade.leaf, p.u, p.v, p)
      p.dx = moved ? p.x - x : 0
      p.dy = moved ? p.y - y : 0
      p.dz = moved ? p.z - z : 0
      blade.x0 = Math.min(blade.x0, p.x, p.x - p.dx)
      blade.y0 = Math.min(blade.y0, p.y, p.y - p.dy)
      blade.z0 = Math.min(blade.z0, p.z, p.z - p.dz)
      blade.x1 = Math.max(blade.x1, p.x, p.x - p.dx)
      blade.y1 = Math.max(blade.y1, p.y, p.y - p.dy)
      blade.z1 = Math.max(blade.z1, p.z, p.z - p.dz)
    }
    let area = 0, projected = 0
    for (const face of blade.faces) {
      delta(uAxis, face.b, face.a)
      delta(vAxis, face.c, face.a)
      cross(normal, uAxis, vAxis)
      const length = Math.sqrt(dot(normal, normal))
      area += .5 * length
      const vertical = Math.abs(normal.y)
      const wind = (normal.x * windX + normal.z * windZ) / 6
      face.area = projected += .5 * clamp(vertical - (normal.y < 0 ? -wind : wind), 1.6 * length)
    }
    blade.area = area
    blade.projected = projected
  }

  function feed(blade, index, dt) {
    if (!blade.rain || !blade.projected) return
    const rate = 480 * (blade.leaf.area ?? blade.area) * blade.rain * blade.projected / blade.area
    blade.credit += Math.min(4, rate * dt)
    while (blade.credit >= 1) {
      blade.credit -= 1
      const target = random() * blade.projected
      let i = 0
      while (i < blade.faces.length - 1 && blade.faces[i].area <= target) i++
      const { a, b, c } = blade.faces[i]
      const r = Math.sqrt(random()), s = r * random()
      addDrop(index, clamp(a.u * (1 - r) + b.u * (r - s) + c.u * s),
        clamp(a.v * (1 - r) + b.v * (r - s) + c.v * s), .00046 + .00116 * random() ** 2)
    }
  }

  function slide(p, dt, elapsed) {
    // Measure support motion across the host frame. The wind animation
    // has advanced once, even if this update needs several physics steps.
    if (elapsed) {
      const x = p.x, y = p.y, z = p.z
      place(p)
      p.mx = (p.x - x) / elapsed
      p.my = (p.y - y) / elapsed
      p.mz = (p.z - z) / elapsed
    }
    const exposure = blades[p.leaf].rain
    const incidence = clamp(p.ny - (windX * p.nx + windZ * p.nz) / 6, 1.6)
    const radius = p.radius + .00019 * exposure * incidence * dt
    const area = radius * radius - drying * dt
    if (area <= 0) { stats.evaporated++; return false }
    const old = p.radius
    p.radius = Math.sqrt(area)
    // Weight grows as r³, contact-line resistance as r. A moving contact
    // line needs less force to keep going than a pinned one needs to start.
    const pin = p.pin * (.00082 / p.radius) ** 2 * (1 - .38 * water)
    const drive = p.slope - pin * (p.speed > .0001 ? .57 : 1)
    p.speed = clamp((p.speed + dt * 5.4 * drive) / (1 + dt * 19), .35)
    const x = p.x, y = p.y, z = p.z
    if (p.speed) {
      p.u = clamp(p.u + p.du * p.speed * dt)
      p.v = clamp(p.v + p.dv * p.speed * dt)
      place(p)
    } else {
      const rise = lift * (p.radius - old)
      p.x += rise * p.nx
      p.y += rise * p.ny
      p.z += rise * p.nz
    }
    p.vx = p.mx + (p.x - x) / dt
    p.vy = p.my + (p.y - y) / dt
    p.vz = p.mz + (p.z - z) / dt
    if (p.u > 0 && p.u < 1 && p.v > 0 && p.v < 1) { p.age = 0; return true }
    const load = (p.radius / .0011) ** 2 / (p.pin * (1 - .24 * water))
    p.age = Math.max(0, p.age + dt * (load - 1))
    if (p.age >= .064) {
      p.source = p.leaf
      p.leaf = -1
      p.flying = true
      p.age = 0
      p.vy -= .025
      stats.flying++
      stats.dripped++
    }
    return true
  }

  function absorb(p, q) {
    const m = p.radius ** 3, n = q.radius ** 3, t = n / (m + n)
    p.u += (q.u - p.u) * t
    p.v += (q.v - p.v) * t
    p.speed += (q.speed - p.speed) * t
    p.vx += (q.vx - p.vx) * t
    p.vy += (q.vy - p.vy) * t
    p.vz += (q.vz - p.vz) * t
    p.radius = Math.cbrt(m + n)
    place(p)
    stats.merged++
  }

  function ground(x, z) {
    const y = groundAt(x, z)
    if (y !== null && !Number.isFinite(y)) throw new TypeError('Invalid ground height')
    return y
  }

  // Only the nearest hit pays for this correction. Intersect the path
  // with the true tangent plane and project the residual back into UV.
  function refine(x, y, z, dx, dy, dz, r) {
    const leaf = blades[contact.leaf].leaf
    for (let i = 0; i < 2; i++) {
      const { u, v } = contact, det = tangents(leaf, u, v)
      const approach = normal.x * dx + normal.y * dy + normal.z * dz
      if (det < 1e-22 || Math.abs(approach) < 1e-12) return
      read(leaf, u, v, a)
      const offset = (normal.y < 0 ? -1 : 1) * lift * r * Math.sqrt(det)
      const t = ((a.x - x) * normal.x + (a.y - y) * normal.y + (a.z - z) * normal.z + offset) / approach
      if (t < 0 || t > 1) return
      a.x = x + t * dx - a.x
      a.y = y + t * dy - a.y
      a.z = z + t * dz - a.z
      const uv = dot(uAxis, vAxis), au = dot(a, uAxis), av = dot(a, vAxis)
      const du = (au * dot(vAxis, vAxis) - av * uv) / det
      const dv = (av * dot(uAxis, uAxis) - au * uv) / det
      if (Math.abs(du) > 1 / cols || Math.abs(dv) > 1 / rows) return
      contact.u = clamp(u + du)
      contact.v = clamp(v + dv)
      if (du * du + dv * dv < 1e-12) return
    }
  }

  // Rain segments share one swept bound per host frame. The vast majority
  // miss the patch without any per-leaf work.
  function sweep(x0, y0, z0, x1, y1, z1, r, source, start, end, fraction) {
    if (patch.frame !== frame) {
      patch.x0 = patch.y0 = patch.z0 = Infinity
      patch.x1 = patch.y1 = patch.z1 = -Infinity
      for (const blade of blades) {
        mesh(blade)
        patch.x0 = Math.min(patch.x0, blade.x0)
        patch.y0 = Math.min(patch.y0, blade.y0)
        patch.z0 = Math.min(patch.z0, blade.z0)
        patch.x1 = Math.max(patch.x1, blade.x1)
        patch.y1 = Math.max(patch.y1, blade.y1)
        patch.z1 = Math.max(patch.z1, blade.z1)
      }
      patch.frame = frame
    }
    const minX = Math.min(x0, x1) - r, maxX = Math.max(x0, x1) + r
    const minY = Math.min(y0, y1) - r, maxY = Math.max(y0, y1) + r
    const minZ = Math.min(z0, z1) - r, maxZ = Math.max(z0, z1) + r
    if (maxY < patch.y0 || minY > patch.y1 || maxX < patch.x0 || minX > patch.x1 ||
        maxZ < patch.z0 || minZ > patch.z1) return null
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0
    contact.leaf = -1
    for (let i = 0; i < blades.length; i++) {
      if (i === source) continue
      const blade = blades[i]
      if (maxY < blade.y0 || minY > blade.y1 || maxX < blade.x0 || minX > blade.x1 ||
          maxZ < blade.z0 || minZ > blade.z1) continue
      for (const f of blade.faces) {
        const { a: origin, b: left, c: right } = f
        delta(uAxis, left, origin)
        delta(vAxis, right, origin)
        cross(normal, uAxis, vAxis)
        const det = dot(normal, normal)
        if (det < 1e-22) continue
        // Sweep in the local frame of this moving triangle. Translation
        // is exact. A bending triangle uses its mean vertex velocity.
        const mx = (origin.dx + left.dx + right.dx) / 3
        const my = (origin.dy + left.dy + right.dy) / 3
        const mz = (origin.dz + left.dz + right.dz) / 3
        a.x = x0 - origin.x + mx * (1 - start)
        a.y = y0 - origin.y + my * (1 - start)
        a.z = z0 - origin.z + mz * (1 - start)
        b.x = dx - mx * (end - start)
        b.y = dy - my * (end - start)
        b.z = dz - mz * (end - start)
        const scale = (normal.y < 0 ? -1 : 1) / Math.sqrt(det)
        const at = dot(a, normal) * scale - lift * r, approach = -dot(b, normal) * scale
        if (at < 0 || approach <= 0 || at > approach) continue
        const k = at / approach
        if (k >= fraction) continue
        a.x += k * b.x
        a.y += k * b.y
        a.z += k * b.z
        const uv = dot(uAxis, vAxis), au = dot(a, uAxis), av = dot(a, vAxis)
        const j = (au * dot(vAxis, vAxis) - av * uv) / det
        const l = (av * dot(uAxis, uAxis) - au * uv) / det
        if (j < -1e-9 || l < -1e-9 || j + l > 1 + 1e-9) continue
        fraction = k
        contact.leaf = i
        contact.mx = mx
        contact.my = my
        contact.mz = mz
        contact.u = clamp(origin.u + j * (left.u - origin.u) + l * (right.u - origin.u))
        contact.v = clamp(origin.v + j * (left.v - origin.v) + l * (right.v - origin.v))
      }
    }
    if (contact.leaf < 0) return null
    const { mx, my, mz } = contact, span = end - start
    refine(x0 + mx * (1 - start), y0 + my * (1 - start), z0 + mz * (1 - start),
      dx - mx * span, dy - my * span, dz - mz * span, r)
    return contact
  }

  // The precipitation field sweeps the tip of a visible streak. A full
  // pool can suppress its bead but cannot make the leaf permeable.
  function intercept(x0, y0, z0, x1, y1, z1, radius = .001, end = 1) {
    if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(z0) ||
        !Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(z1) ||
        !Number.isFinite(radius) || radius <= 0 || !Number.isFinite(end) || end < 0 || end > 1) {
      throw new RangeError('Invalid rain segment')
    }
    const hit = sweep(x0, y0, z0, x1, y1, z1, 0, -1, 0, end, 2)
    if (!hit) return false
    addDrop(hit.leaf, hit.u, hit.v, radius)
    return true
  }

  function fly(p, dt, start, end) {
    p.age += dt
    const drag = dt * clamp(.0011 / p.radius, 2)
    p.vx += (windX - p.vx) * drag
    p.vy -= 9.81 * dt + p.vy * drag
    p.vz += (windZ - p.vz) * drag
    const dx = p.vx * dt, dy = p.vy * dt, dz = p.vz * dt
    const x = p.x + dx, y = p.y + dy, z = p.z + dz, r = p.radius
    const floor = ground(x, z)
    let fraction = 2
    if (floor !== null && y - r <= floor) {
      const previous = ground(p.x, p.z)
      const above = Math.max(0, p.y - r - (previous ?? floor))
      fraction = above ? above / (above + (floor + r - y)) : 0
    }
    const hit = sweep(p.x, p.y, p.z, x, y, z, r, p.source, start, end, fraction)
    if (hit || fraction <= 1) {
      stats.flying--
      if (!hit) {
        p.x += fraction * dx
        p.z += fraction * dz
        p.y = (ground(p.x, p.z) ?? floor) + r
        stats.landed++
        onImpact?.(p, -1)
        return false
      }
      p.leaf = hit.leaf
      p.u = hit.u
      p.v = hit.v
      p.flying = false
      p.speed = p.age = 0
      p.outlet = 0
      p.mx = p.my = p.mz = 0
      place(p)
      stats.caught++
      onImpact?.(p, hit.leaf)
    } else {
      p.x = x
      p.y = y
      p.z = z
      if (p.age > 4) { stats.flying--; stats.escaped++; return false }
    }
    return true
  }

  function update(weather, dt) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Expected nonnegative seconds')
    if (!dt) return stats
    rain = weather.rain ?? 0
    water = weather.leafWater ?? weather.wetness ?? 0
    windX = weather.windX ?? 0
    windZ = weather.windZ ?? 0
    if (!Number.isFinite(rain) || !Number.isFinite(water) || !Number.isFinite(windX) || !Number.isFinite(windZ)) {
      throw new TypeError('Expected finite runoff controls')
    }
    rain = clamp(rain)
    water = clamp(water)
    drying = 2.4e-8 * (1 - water) * (1 - rain) * (1 + .08 * Math.hypot(windX, windZ))
    frame++
    for (const blade of blades) {
      const exposure = blade.leaf.visibility ?? 1
      if (!Number.isFinite(exposure)) throw new TypeError('Expected finite leaf visibility')
      blade.rain = rain * clamp(exposure)
      if (blade.rain || (!directRain && rain)) mesh(blade)
    }
    const elapsed = Math.min(dt, .1), steps = Math.ceil(60 * elapsed), h = elapsed / steps
    for (let k = 0; k < steps; k++) {
      for (let i = 0; i < blades.length; i++) {
        blades[i].head = -1
        if (directRain) feed(blades[i], i, h)
      }
      for (let i = 0; i < stats.count;) {
        const p = drops[i]
        let keep = p.flying ? fly(p, h, k / steps, (k + 1) / steps) : slide(p, h, k ? 0 : elapsed)
        if (keep && !p.flying) {
          const blade = blades[p.leaf]
          for (let j = blade.head; j >= 0; j = next[j]) {
            const q = drops[j]
            if ((p.x - q.x) ** 2 + (p.y - q.y) ** 2 + (p.z - q.z) ** 2 > (p.radius + q.radius) ** 2) continue
            absorb(q, p)
            keep = false
            break
          }
          if (keep) { next[i] = blade.head; blade.head = i }
        }
        if (keep) i++
        else { drops[i] = drops[--stats.count]; drops[stats.count] = p }
      }
      stats.time += h
    }
    if (stats.flying) for (const blade of blades) mesh(blade)
    stats.attached = stats.count - stats.flying
    return stats
  }
  reset()
  return { drops, stats, get count() { return stats.count }, reset, addDrop, intercept, update }
}
