import * as THREE from 'three'

export function makeConcrete([red, green, blue] = [130, 125, 116], colorVariation = 1) {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  const relief = new Uint8Array(size * size)

  function grainAt(x: number, y: number) {
    let hash = Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263)
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177)
    return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296
  }

  function noise(x: number, y: number, cells: number) {
    const u = x * cells / size, v = y * cells / size
    const i = Math.floor(u), j = Math.floor(v)
    const sx = THREE.MathUtils.smoothstep(u - i, 0, 1)
    const sy = THREE.MathUtils.smoothstep(v - j, 0, 1)
    const nextX = (i + 1) % cells, nextY = (j + 1) % cells
    const a = THREE.MathUtils.lerp(grainAt(i, j), grainAt(nextX, j), sx)
    const b = THREE.MathUtils.lerp(grainAt(i, nextY), grainAt(nextX, nextY), sx)
    return THREE.MathUtils.lerp(a, b, sy)
  }

  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const index = y * size + x
    const mottling = 24 * (noise(x, y, 5) - .5) + 19 * (noise(x, y, 17) - .5)
    const aggregate = noise(x, y, 71) - .5
    const sand = grainAt(x, y) - .5
    const pits = Math.max(0, .34 - noise(x, y, 109)) / .34
    const variation = (mottling + 35 * aggregate + 17 * sand - 33 * pits) * colorVariation
    pixels.set([
      THREE.MathUtils.clamp(red + variation, 0, 255),
      THREE.MathUtils.clamp(green + variation, 0, 255),
      THREE.MathUtils.clamp(blue + variation, 0, 255),
      255,
    ], index * 4)
    relief[index] = 142 + mottling * .45 + 88 * aggregate + 33 * sand - 68 * pits
  }
  const map = new THREE.DataTexture(pixels, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  const bumpMap = new THREE.DataTexture(relief, size, size, THREE.RedFormat)
  for (const texture of [map, bumpMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.generateMipmaps = true
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.magFilter = THREE.LinearFilter
    texture.anisotropy = 8
    texture.needsUpdate = true
  }
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: .22, roughness: .98 })
}
