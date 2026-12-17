import { BufferGeometry, DoubleSide, Float32BufferAttribute, Mesh, MeshBasicMaterial } from 'three'

export const HOVER_GLOW_COLOR = '#fff4e2'
// Reach in the parked truck model's local dimensions.
export const HOVER_GLOW_REACH = .48
export const HOVER_GLOW_OPACITY = .5

export function createFeatheredGlowMaterial() {
  const material = new MeshBasicMaterial({
    color: HOVER_GLOW_COLOR, vertexColors: true, transparent: true, depthWrite: false,
    toneMapped: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })
  // The vertex alpha stores distance across the glow, and the shader smooths that distance.
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      'diffuseColor.a *= smoothstep(0.0, 1.0, vColor.a);',
    )
  }
  return material
}

export function createFeatheredSignGlow(width: number, height: number, radius: number, reach: number) {
  const steps = 12
  const count = 4 * (steps + 1)
  const position: number[] = []
  const colors: number[] = []
  const indices: number[] = []
  for (let corner = 0; corner < 4; corner++) {
    const start = corner * Math.PI / 2
    const middle = start + Math.PI / 4
    const x = Math.sign(Math.cos(middle)) * (width / 2 - radius)
    const y = Math.sign(Math.sin(middle)) * (height / 2 - radius)
    for (let step = 0; step <= steps; step++) {
      const angle = start + step * Math.PI / (2 * steps)
      const dx = Math.cos(angle), dy = Math.sin(angle)
      position.push(x + dx * radius, y + dy * radius, 0)
      position.push(x + dx * (radius + reach), y + dy * (radius + reach), 0)
      colors.push(1, 1, 1, 1, 1, 1, 1, 0)
      const current = 2 * (corner * (steps + 1) + step)
      const next = (current + 2) % (2 * count)
      indices.push(current, current + 1, next, current + 1, next + 1, next)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  const material = createFeatheredGlowMaterial()
  material.opacity = HOVER_GLOW_OPACITY
  const glow = new Mesh(geometry, material)
  glow.visible = false
  return glow
}
