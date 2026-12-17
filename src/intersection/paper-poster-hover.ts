import { graphicFrame } from './graphic-focus.ts'
import * as THREE from 'three'
import { createFeatheredGlowMaterial, HOVER_GLOW_OPACITY, HOVER_GLOW_REACH } from './hover-glow.ts'

type Prints = THREE.InstancedMesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
type Sheets = THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>
type ActivePoster = {
  print: Prints
  index: number
  sheetIndex: number
  printMatrix: THREE.Matrix4
  sheetMatrix: THREE.Matrix4
}

const segments = 16
const stride = segments + 1
const perimeter = Array.from({ length: segments * 4 }, (_, index) => {
  const step = index % segments
  if (index < segments) return step
  if (index < segments * 2) return step * stride + segments
  if (index < segments * 3) return segments * stride + segments - step
  return (segments - step) * stride
})

export class PaperPosterHover {
  readonly group = new THREE.Group()
  private readonly prints: Prints[]
  private readonly sheets: Sheets
  private readonly sheetIndices: number[][]
  private readonly front: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  private readonly surface: THREE.BufferAttribute
  private readonly flat: Float32Array
  private readonly uv: THREE.BufferAttribute
  private readonly rim: THREE.BufferAttribute
  private readonly glow: THREE.MeshBasicMaterial
  private readonly glowReach: number
  private readonly activeMatrix = new THREE.Matrix4()
  private active?: ActivePoster
  private hovered = false
  private lift = 0

  constructor(prints: Prints[], sheets: Sheets, sheetIndices: number[][], glowScale: number) {
    sheets.computeBoundingBox()
    this.prints = prints
    this.sheets = sheets
    this.sheetIndices = sheetIndices
    const { width, height } = prints[0].geometry.parameters
    const surfaceGeometry = new THREE.PlaneGeometry(width, height, segments, segments)
    this.surface = surfaceGeometry.getAttribute('position') as THREE.BufferAttribute
    this.surface.setUsage(THREE.DynamicDrawUsage)
    const normals = surfaceGeometry.getAttribute('normal') as THREE.BufferAttribute
    normals.setUsage(THREE.DynamicDrawUsage)
    this.uv = surfaceGeometry.getAttribute('uv') as THREE.BufferAttribute
    this.flat = (this.surface.array as Float32Array).slice()
    this.front = new THREE.Mesh(surfaceGeometry, prints[0].material)
    this.front.name = 'poster-flap'
    const back = sheets.material.clone()
    back.side = THREE.BackSide

    this.glowReach = HOVER_GLOW_REACH * glowScale

    const colors = new Float32Array(2 * perimeter.length * 4).fill(1)
    const indices: number[] = []
    for (let i = 0; i < perimeter.length; i++) {
      colors[i * 4 + 3] = 0
      const next = (i + 1) % perimeter.length
      const inner = perimeter.length
      indices.push(i, next, inner + i, inner + i, next, inner + next)
    }
    const glowGeometry = new THREE.BufferGeometry()
    this.rim = new THREE.BufferAttribute(new Float32Array(2 * perimeter.length * 3), 3)
    this.rim.setUsage(THREE.DynamicDrawUsage)
    glowGeometry.setAttribute('position', this.rim)
    glowGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 4))
    glowGeometry.setIndex(indices)
    this.glow = createFeatheredGlowMaterial()
    const glow = new THREE.Mesh(glowGeometry, this.glow)
    glow.name = 'poster-hover-glow'
    glow.frustumCulled = false
    this.group.name = 'hovered-poster'
    this.group.visible = false
    this.group.add(this.front, new THREE.Mesh(surfaceGeometry, back), glow)
  }

  frameAt(raycaster: THREE.Raycaster) {
    if (!this.posterAt(raycaster)) return
    const bounds = this.sheets.boundingBox!
    const size = bounds.getSize(new THREE.Vector3())
    const center = bounds.getCenter(new THREE.Vector3())
    center.z = bounds.max.z
    const frame = graphicFrame(this.sheets.matrixWorld, size.x + 2 * this.glowReach, size.y + 2 * this.glowReach, center)
    frame.maxDistance = size.y
    frame.cropToBounds = true
    return frame
  }

  textureAt(raycaster: THREE.Raycaster) {
    return this.posterAt(raycaster)?.print.material.map
  }

  private posterAt(raycaster: THREE.Raycaster) {
    const hit = raycaster.intersectObjects(this.prints, false)[0]
    const flap = this.active && raycaster.intersectObject(this.front, false)[0]
    if (flap && (!hit || flap.distance < hit.distance)) return this.active
    if (hit?.instanceId !== undefined) return { print: hit.object as Prints, index: hit.instanceId }
  }

  pointAt(raycaster: THREE.Raycaster) {
    const poster = this.posterAt(raycaster)
    if (!poster) {
      this.clear()
      return false
    }
    this.hovered = true
    const { print, index } = poster
    if (this.active?.print === print && this.active.index === index) return true
    this.restore()
    const sheetIndex = this.sheetIndices[this.prints.indexOf(print)][index]
    const printMatrix = new THREE.Matrix4()
    const sheetMatrix = new THREE.Matrix4()
    print.getMatrixAt(index, printMatrix)
    this.sheets.getMatrixAt(sheetIndex, sheetMatrix)
    this.active = { print, index, sheetIndex, printMatrix, sheetMatrix }

    // The selected print and paper backing move behind the wall while the flap takes their place.
    this.setInstanceDepth(print, index, printMatrix)
    this.setInstanceDepth(this.sheets, sheetIndex, sheetMatrix)
    this.front.material = print.material
    this.group.position.setFromMatrixPosition(printMatrix)
    this.group.visible = true
    this.group.updateWorldMatrix(true, true)
    this.update(0, 0)
    return true
  }

  clear() {
    this.hovered = false
  }

  update(time: number, delta: number) {
    if (!this.active) return
    this.lift = THREE.MathUtils.clamp(this.lift + delta * (this.hovered ? 5 : -5), 0, 1)
    if (!this.hovered && this.lift === 0) {
      this.restore()
      return
    }
    const amount = THREE.MathUtils.smoothstep(this.lift, 0, 1)
    for (let i = 0; i < this.surface.count; i++) {
      const u = this.uv.getX(i), v = this.uv.getY(i)
      const corner = amount * THREE.MathUtils.smoothstep(u, .49, 1) * THREE.MathUtils.smoothstep(v, .53, 1)
      const flutter = .68 + .26 * Math.sin(time * 10 - u * 2 + v * 2) + .09 * Math.sin(time * 17 - v * 4)
      this.surface.setXYZ(i, this.flat[3 * i] - corner * .36, this.flat[3 * i + 1] - corner * .25, corner * flutter)
    }
    this.surface.needsUpdate = true
    this.front.geometry.computeVertexNormals()
    this.front.geometry.computeBoundingSphere()

    for (const [index, vertex] of perimeter.entries()) {
      const u = this.uv.getX(vertex), v = this.uv.getY(vertex)
      const dx = u === 0 ? -1 : u === 1 ? 1 : 0
      const dy = v === 0 ? -1 : v === 1 ? 1 : 0
      const x = this.surface.getX(vertex), y = this.surface.getY(vertex), z = this.surface.getZ(vertex) + .009
      this.rim.setXYZ(index, x + dx * this.glowReach, y + dy * this.glowReach, z)
      this.rim.setXYZ(perimeter.length + index, x, y, z)
    }
    this.rim.needsUpdate = true
    this.glow.opacity = amount * HOVER_GLOW_OPACITY
  }

  private setInstanceDepth(mesh: THREE.InstancedMesh, index: number, matrix: THREE.Matrix4) {
    this.activeMatrix.copy(matrix)
    this.activeMatrix.elements[14] -= .2
    mesh.setMatrixAt(index, this.activeMatrix)
    mesh.instanceMatrix.needsUpdate = true
  }

  restore() {
    if (!this.active) return
    const { print, index, sheetIndex, printMatrix, sheetMatrix } = this.active
    print.setMatrixAt(index, printMatrix)
    print.instanceMatrix.needsUpdate = true
    this.sheets.setMatrixAt(sheetIndex, sheetMatrix)
    this.sheets.instanceMatrix.needsUpdate = true
    this.group.visible = false
    this.active = undefined
    this.lift = 0
  }
}
