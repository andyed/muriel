// The r185 automatic mipmap pass uses 2D render attachments. The static
// noise field already exists in memory, so build the smaller RG8 volumes
// once at upload time. There is no GPU readback or per-frame conversion.
export function volumeLevels(base) {
  const levels = [base]
  let { width, data } = base
  if (!Number.isInteger(width) || width < 1 || base.height !== width || base.depth !== width ||
    !(data instanceof Uint8Array) || data.length !== 2 * width ** 3) {
    throw new TypeError('Expected a cubic RG8 noise field')
  }
  while (width > 1) {
    const n = Math.floor(width / 2)
    const row = 2 * width, plane = width * row
    const bytes = new Uint8Array(2 * n ** 3)
    let k = 0
    for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      for (let channel = 0; channel < 2; channel++) {
        if (width === 3) {
          // Both supported noise sizes end in 3x3x3. Include all sides.
          let sum = 0
          for (let i = channel; i < data.length; i += 2) sum += data[i]
          bytes[k++] = Math.round(sum / 27)
          continue
        }
        const i = 2 * (plane * z + row * y + x * 2) + channel, j = i + plane
        const sum = data[i] + data[i + 2] + data[i + row] + data[i + row + 2] +
          data[j] + data[j + 2] + data[j + row] + data[j + row + 2]
        bytes[k++] = (sum + 4) >> 3
      }
    }
    levels.push({ data: bytes, width: n, height: n, depth: n })
    width = n
    data = bytes
  }
  return levels
}

function installLevels(volume, upload) {
  if (!volume.generateMipmaps) return
  volume.mipmaps = volumeLevels(volume.image)
  volume.generateMipmaps = false
  volume.unpackAlignment = 1
  const previous = volume.onUpdate
  volume.onUpdate = function (texture) {
    upload(texture.mipmaps)
    if (previous) previous.call(this, texture)
  }
}

// Install before the first upload. Three binds the 3D texture and sets
// unpackAlignment before calling onUpdate, including after context restore.
// The hook changes no pixel-store flags, texture units or bindings.
export function prepareVolumeGL(renderer, volume) {
  installLevels(volume, levels => {
    const gl = renderer.getContext()
    for (let level = 1; level < levels.length; level++) {
      const { width, data } = levels[level]
      gl.texSubImage3D(gl.TEXTURE_3D, level, 0, 0, 0,
        width, width, width, gl.RG, gl.UNSIGNED_BYTE, data)
    }
  })
}

export function prepareVolume(renderer, volume) {
  // Three uploads the base slices itself. Write the remaining levels into
  // the same GPU texture, preserving native trilinear filtering and wrapping.
  installLevels(volume, levels => {
    const { backend } = renderer
    const { texture } = backend.get(volume)
    for (let level = 1; level < levels.length; level++) {
      const { width, data } = levels[level]
      backend.device.queue.writeTexture({ texture, mipLevel: level }, data,
        { bytesPerRow: width * 2, rowsPerImage: width }, [width, width, width])
    }
  })
}
