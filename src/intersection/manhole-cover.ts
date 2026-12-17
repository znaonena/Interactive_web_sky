import { graphicFrame } from './graphic-focus.ts'
import * as THREE from 'three'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { createFeatheredGlowMaterial, HOVER_GLOW_OPACITY, HOVER_GLOW_REACH } from './hover-glow'

const lidRadius = 1.155
const textureSize = 256
const cutMaskSize = 768
const lidBase = .024
const lidDepth = .024
const lidBevel = .007
const lidTop = lidBase + lidDepth + lidBevel
const lidBottom = lidBase - lidBevel
const lidSlideDistance = .84
const rimTop = lidBottom - .001
const engraving = {
  depth: .03,
  bevel: .006,
  // Match the grid to the logo's typical stroke while preserving its original outline.
  strokeWidth: .048,
  floorLight: 85,
}

function logoEngravingMasks(outline: THREE.Vector2[], holes: THREE.Vector2[][]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = cutMaskSize
  const context = canvas.getContext('2d')!
  const scale = cutMaskSize / (2 * lidRadius)
  context.setTransform(scale, 0, 0, scale, cutMaskSize / 2, cutMaskSize / 2)
  context.lineJoin = 'round'

  function addLoop(path: Path2D, points: THREE.Vector2[]) {
    path.moveTo(points[0].x, points[0].y)
    for (const { x, y } of points.slice(1)) path.lineTo(x, y)
    path.closePath()
  }

  const outside = new Path2D()
  addLoop(outside, outline)
  context.fill(outside)
  // Let the grid enter the outer bevel before it stops, without crossing the open areas inside the logo.
  context.save()
  context.globalCompositeOperation = 'destination-out'
  context.lineWidth = 2 * (engraving.bevel + .006)
  context.stroke(outside)
  context.restore()
  const gridKeepout = context.getImageData(0, 0, cutMaskSize, cutMaskSize).data

  context.clearRect(-lidRadius, -lidRadius, 2 * lidRadius, 2 * lidRadius)
  const cut = new Path2D(outside)
  for (const hole of holes) addLoop(cut, hole)
  context.save()
  context.clip(cut, 'evenodd')
  context.fillStyle = '#ffffff'
  context.fillRect(-lidRadius, -lidRadius, 2 * lidRadius, 2 * lidRadius)
  const bevelSteps = 6
  for (let step = bevelSteps; step > 0; step--) {
    const inset = step / bevelSteps
    const gray = Math.round(255 * (step - 1) / bevelSteps)
    context.lineWidth = 2 * engraving.bevel * inset
    context.strokeStyle = `rgb(${gray}, ${gray}, ${gray})`
    context.stroke(cut)
  }
  context.restore()
  const logoCut = context.getImageData(0, 0, cutMaskSize, cutMaskSize).data
  return { gridKeepout, logoCut }
}

function plateGrooves(outline: THREE.Vector2[], holes: THREE.Vector2[][]) {
  const { gridKeepout, logoCut } = logoEngravingMasks(outline, holes)
  const pitch = .36
  const halfWidth = engraving.strokeWidth / 2
  const maxPixel = cutMaskSize - 1
  return (x: number, y: number) => {
    const column = THREE.MathUtils.clamp(Math.floor((x / (2 * lidRadius) + .5) * cutMaskSize), 0, maxPixel)
    const row = THREE.MathUtils.clamp(Math.floor((y / (2 * lidRadius) + .5) * cutMaskSize), 0, maxPixel)
    const pixel = (row * cutMaskSize + column) * 4
    const gridDistance = Math.min(Math.abs(x - Math.round(x / pitch) * pitch), Math.abs(y - Math.round(y / pitch) * pitch))
    const slotDistance = Math.max(Math.abs(Math.abs(x) - .69) - .045, Math.abs(y) - .091)
    const gridDepth = (1 - THREE.MathUtils.smoothstep(gridDistance, halfWidth - engraving.bevel, halfWidth)) *
      (1 - THREE.MathUtils.smoothstep(Math.hypot(x, y), 1.035, 1.082)) *
      (1 - gridKeepout[pixel + 3] / 255) *
      THREE.MathUtils.smoothstep(slotDistance, .024, .062)
    const logoDepth = (logoCut[pixel] / 255) * (logoCut[pixel + 3] / 255)
    return Math.max(gridDepth, logoDepth)
  }
}

function castIronMaps(random: () => number, grooveAt: (x: number, y: number) => number) {
  const size = textureSize
  const colors = new Uint8Array(size * size * 4)
  const relief = new Uint8Array(size * size)
  const treadShade = new Uint8Array(size * size)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const index = y * size + x
    const grain = random() - .5
    const pits = random() ** 6
    const mottle = Math.sin(x * .057 + y * .034) * Math.sin(y * .072 - x * .046)
    const rust = Math.max(0, mottle - .48) * 38
    const gray = 75 + 11 * mottle + 18 * grain - 17 * pits
    colors.set([gray + rust, gray - 3 + rust * .26, gray - 6 - rust * .2, 255], index * 4)
    relief[index] = 142 + 56 * grain - 76 * pits

    const px = (2 * (x + .5) / size - 1) * lidRadius
    const py = (2 * (y + .5) / size - 1) * lidRadius
    treadShade[index] = 255 - (255 - engraving.floorLight) * grooveAt(px, py)
  }
  const map = new THREE.DataTexture(colors, size, size)
  map.colorSpace = THREE.SRGBColorSpace
  const bumpMap = new THREE.DataTexture(relief, size, size, THREE.RedFormat)
  const treadAoMap = new THREE.DataTexture(treadShade, size, size, THREE.RedFormat)
  for (const texture of [map, bumpMap, treadAoMap]) {
    texture.generateMipmaps = true
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.magFilter = THREE.LinearFilter
    texture.anisotropy = 8
    texture.needsUpdate = true
  }
  return { map, bumpMap, treadAoMap }
}

function carveFace(shapes: THREE.Shape[], grooveAt: (x: number, y: number) => number) {
  const flat = new THREE.ShapeGeometry(shapes, 48)
  const triangles = new TessellateModifier(.020, 22).modify(flat)
  const lid = mergeVertices(triangles, .000001)
  flat.dispose()
  triangles.dispose()
  const positions = lid.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    positions.setZ(i, -engraving.depth * grooveAt(positions.getX(i), positions.getY(i)))
  }
  lid.computeVertexNormals()
  return lid
}

export function createManholeCover(logo: THREE.Shape, random: () => number, glowScale: number) {
  const cover = new THREE.Group()
  cover.name = 'sidewalk-manhole-cover'
  const lidGroup = new THREE.Group()
  lidGroup.name = 'manhole-sliding-lid'
  cover.add(lidGroup)
  const logoHeight = 1.48
  const toPlate = (points: THREE.Vector2[]) => points.map(({ x, y }) =>
    new THREE.Vector2(x * logoHeight, (y - .5) * logoHeight),
  )
  const { shape: outline, holes } = logo.extractPoints(24)
  const engravingOutline = toPlate(outline)
  const engravingHoles = holes.map(toPlate)

  const grooveAt = plateGrooves(engravingOutline, engravingHoles)
  const { map, bumpMap, treadAoMap } = castIronMaps(random, grooveAt)
  const iron = new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: .038, roughness: .82, metalness: .44 })
  const treadIron = iron.clone()
  treadIron.aoMap = treadAoMap
  const recessedIron = iron.clone()
  // The exposed sides use the same iron with reduced indirect light.
  recessedIron.aoMap = new THREE.DataTexture(new Uint8Array([engraving.floorLight]), 1, 1, THREE.RedFormat)
  recessedIron.aoMap.needsUpdate = true
  const wornIron = new THREE.MeshStandardMaterial({ color: '#756f65', roughness: .59, metalness: .47 })
  const seam = new THREE.MeshPhysicalMaterial({ color: '#151110', roughness: .96, specularIntensity: .15 })

  function layFlat(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], height: number, parent = cover) {
    const piece = new THREE.Mesh(geometry, material)
    piece.rotation.x = -Math.PI / 2
    piece.position.y = height
    piece.receiveShadow = true
    parent.add(piece)
    return piece
  }

  function mapPlate(geometry: THREE.BufferGeometry) {
    const positions = geometry.getAttribute('position')
    const uvs = geometry.getAttribute('uv')
    for (let i = 0; i < positions.count; i++) {
      uvs.setXY(i, .5 + positions.getX(i) / (2 * lidRadius), .5 + positions.getY(i) / (2 * lidRadius))
    }
    return geometry
  }

  const seat = new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(1.10, -.025), new THREE.Vector2(1.27, -.025),
    new THREE.Vector2(1.27, .006), new THREE.Vector2(1.245, rimTop - .006),
    new THREE.Vector2(1.193, rimTop - .006), new THREE.Vector2(1.176, .005), new THREE.Vector2(1.10, .005),
  ], 96), iron)
  seat.receiveShadow = true
  cover.add(seat)
  layFlat(new THREE.CircleGeometry(1.20, 96), seam, .012)

  const plate = new THREE.Shape()
  plate.absarc(0, 0, lidRadius, 0, 2 * Math.PI, false)
  for (const side of [-1, 1]) {
    const x = side * .69
    plate.holes.push(new THREE.Path([
      new THREE.Vector2(x - .045, -.091), new THREE.Vector2(x + .045, -.091),
      new THREE.Vector2(x + .045, .091), new THREE.Vector2(x - .045, .091),
    ]))
  }
  const lid = new THREE.ExtrudeGeometry(plate, {
    depth: lidDepth, bevelEnabled: true, bevelSize: engraving.bevel, bevelThickness: lidBevel, bevelSegments: 2, curveSegments: 48,
  })
  // Keep the beveled sides and replace the flat caps with the carved iron face.
  lid.groups = lid.groups.filter(group => group.materialIndex === 1).map(group => ({ ...group, materialIndex: 0 }))
  layFlat(mapPlate(lid), [recessedIron], lidBase, lidGroup)
  layFlat(new THREE.CircleGeometry(lidRadius, 96).rotateX(Math.PI), recessedIron, lidBottom, lidGroup)

  // Divide the face along the original logo contours so the tessellation keeps its fine detail.
  const logoShape = new THREE.Shape(engravingOutline)
  logoShape.holes = engravingHoles.map(points => new THREE.Path(points))
  const islands = engravingHoles.map(points => new THREE.Shape(points))
  plate.holes.push(new THREE.Path(engravingOutline))
  layFlat(mapPlate(carveFace([plate, logoShape, ...islands], grooveAt)), treadIron, lidTop, lidGroup)

  layFlat(new THREE.TorusGeometry(1.097, .012, 8, 96), wornIron, .052, lidGroup)
  const rimTubeRadius = .012
  // Seat the stationary rim below the lid so it clears the carved face during the slide.
  layFlat(new THREE.TorusGeometry(1.224, rimTubeRadius, 8, 96), wornIron, rimTop - rimTubeRadius)

  const glowReach = HOVER_GLOW_REACH * glowScale
  const innerRadius = lidRadius - .008
  const outerRadius = innerRadius + glowReach
  const ring = new THREE.RingGeometry(innerRadius, outerRadius, 96)
  const ringPositions = ring.getAttribute('position')
  const colors = new Float32Array(ringPositions.count * 4).fill(1)
  for (let i = 0; i < ringPositions.count; i++) {
    const radius = Math.hypot(ringPositions.getX(i), ringPositions.getY(i))
    colors[i * 4 + 3] = THREE.MathUtils.clamp((outerRadius - radius) / glowReach, 0, 1)
  }
  ring.setAttribute('color', new THREE.BufferAttribute(colors, 4))
  const glowMaterial = createFeatheredGlowMaterial()
  const halo = layFlat(ring, glowMaterial, lidTop + .002, lidGroup)
  halo.name = 'manhole-hover-glow'
  halo.visible = false

  const localRay = new THREE.Ray()
  const inverse = new THREE.Matrix4()
  const hit = new THREE.Vector3()
  const lidPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -lidTop)
  let hovered = false
  let opening = 0

  function pointsAtLid(ray: THREE.Ray, surface: THREE.Object3D) {
    surface.updateWorldMatrix(true, false)
    localRay.copy(ray).applyMatrix4(inverse.copy(surface.matrixWorld).invert())
    return localRay.intersectPlane(lidPlane, hit) !== null && hit.x * hit.x + hit.z * hit.z <= lidRadius * lidRadius
  }

  function setOpening(next: number) {
    if (next === opening) return
    opening = next
    const eased = THREE.MathUtils.smoothstep(opening, 0, 1)
    lidGroup.position.x = -lidSlideDistance * eased
    halo.visible = opening > 0
    glowMaterial.opacity = HOVER_GLOW_OPACITY * eased
  }

  return {
    group: cover,
    setGlowEnabled(enabled: boolean) {
      glowMaterial.visible = enabled
    },
    frame() {
      return graphicFrame(cover.matrixWorld, 2.54, 2.54, new THREE.Vector3(0, lidTop, 0),
        new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1))
    },
    hitsLid(ray: THREE.Ray) {
      return pointsAtLid(ray, cover) || (opening > 0 && pointsAtLid(ray, lidGroup))
    },
    pointAt(raycaster: THREE.Raycaster) {
      // The closed footprint stays active while the lid moves under a stationary pointer.
      hovered = this.hitsLid(raycaster.ray)
      return hovered
    },
    clear() { hovered = false },
    update(delta: number) {
      const next = THREE.MathUtils.clamp(opening + delta * (hovered ? 4 : -4), 0, 1)
      setOpening(next)
    },
  }
}
