import * as THREE from 'three'
import { BLOCK_EXTENT, checkBuildingClearances, createStreetExtensions } from './street-blocks.ts'
import { cornerSignalState } from './traffic.ts'

export const ROAD_HALF = 11.5
export const CAMERA_FOV = 30
export const CAMERA_TARGET = new THREE.Vector3(0, 6, 0)
export const CAMERA_POSITION = new THREE.Vector3(-24, 76, 82)
const BUILDING_FLOORS = 10
const GROUND_FLOOR_HEIGHT = 4.6
const FLOOR_HEIGHT = 3.6
const BUILDING_HEIGHT = GROUND_FLOOR_HEIGHT + (BUILDING_FLOORS - 1) * FLOOR_HEIGHT
// Replace this file to change the printed outdoor advertisement.
const FACADE_POSTER_URL = `${import.meta.env?.BASE_URL ?? '/'}posters/caodong-asia-tour.png`

function randomSequence(seed: number) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function canvasTexture(draw: (ctx: CanvasRenderingContext2D) => void, width = 1024, height = 512) {
  const canvas = document.createElement('canvas')
  canvas.width = width; canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

function shopTexture(seed: number) {
  const random = randomSequence(seed)
  return canvasTexture(ctx => {
    ctx.fillStyle = '#a3987b'; ctx.fillRect(0, 0, 1024, 512)
    for (let bay = 0; bay < 5; bay++) {
      const x = bay * 205
      const gradient = ctx.createLinearGradient(x, 0, x, 512)
      gradient.addColorStop(0, '#f3e3bd'); gradient.addColorStop(.3, '#b8a782'); gradient.addColorStop(.8, '#615a4a'); gradient.addColorStop(1, '#bcb8a9')
      ctx.fillStyle = gradient; ctx.fillRect(x + 8, 8, 187, 496)
      ctx.fillStyle = '#eee1bd'; ctx.fillRect(x + 25, 20, 145, 5)
      ctx.fillStyle = '#5a5140'; ctx.fillRect(x + 26, 75, 143, 7)
      for (let j = 0; j < 5; j++) {
        const px = x + 35 + j * 27, top = 110 + random() * 20
        ctx.fillStyle = ['#44443f', '#b7a98f', '#e2d6ba', '#302f2c', '#8e7e68'][j]
        ctx.fillRect(px, top, 18, 200 + random() * 60)
        ctx.fillStyle = '#c0bda9'; ctx.fillRect(px + 8, 88, 2, top - 88)
      }
      ctx.fillStyle = '#b5a98f'; ctx.fillRect(x + 22, 354, 155, 16)
      ctx.fillStyle = '#665d50'; ctx.fillRect(x + 22, 370, 155, 57)
      ctx.fillStyle = 'rgba(255,249,220,.2)'; ctx.beginPath(); ctx.moveTo(x + 80, 10); ctx.lineTo(x + 150, 10); ctx.lineTo(x + 50, 510); ctx.lineTo(x + 12, 510); ctx.fill()
    }
  })
}

function signTexture(text: string, background = '#242c2d', color = '#e3dbca') {
  return canvasTexture(ctx => {
    ctx.fillStyle = background; ctx.fillRect(0, 0, 1024, 256)
    ctx.fillStyle = color; ctx.font = '500 80px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(text, 512, 136, 930)
    ctx.fillStyle = color + '60'; ctx.fillRect(55, 224, 914, 1)
  }, 1024, 256)
}

function castConcreteMaterial(tone: 'gray' | 'white' = 'gray') {
  const random = randomSequence(815)
  const white = tone === 'white'
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(512, 512)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = (white ? 229 : 143) + (random() - .5) * (white ? 16 : 24)
    pixels.data[i] = value + 2; pixels.data[i + 1] = value + 2; pixels.data[i + 2] = value
    pixels.data[i + 3] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  ctx.strokeStyle = white ? 'rgba(94,101,98,.2)' : 'rgba(56,61,59,.35)'; ctx.lineWidth = 1.6
  ctx.strokeRect(0, 0, 256, 512); ctx.strokeRect(256, 0, 256, 512)
  for (const x of [28, 228, 284, 484]) for (const y of [32, 256, 480]) {
    ctx.fillStyle = white ? '#adb3ae' : '#68706a'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fill()
  }
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = 'rgba(60,63,59,.035)'
    ctx.fillRect(random() * 512, random() * 512, 1 + random() * 9, 15 + random() * 180)
  }
  const map = new THREE.CanvasTexture(canvas), bumpMap = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  for (const texture of [map, bumpMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(1 / 4, 1 / 3.6); texture.anisotropy = 8
  }
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: .012, roughness: .93 })
}

function bannerWeaveTexture() {
  const random = randomSequence(417)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(256, 256)
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const i = (y * 256 + x) * 4
    const fiber = (x % 3 === 0 ? 7 : -2) + (y % 5 === 0 ? 4 : -1)
    const value = 128 + fiber + (random() - .5) * 12
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value
    pixels.data[i + 3] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(20, 26)
  texture.anisotropy = 8
  return texture
}

// Meter-based UVs keep the facade texture consistent across walls, piers and bands.
function masonryUV(mesh: THREE.Mesh<THREE.BoxGeometry>) {
  const positions = mesh.geometry.getAttribute('position'), normals = mesh.geometry.getAttribute('normal'), uv = mesh.geometry.getAttribute('uv')
  for (let i = 0; i < positions.count; i++) {
    const nx = Math.abs(normals.getX(i)), ny = Math.abs(normals.getY(i))
    const u = nx > .5 ? positions.getZ(i) + mesh.position.z : positions.getX(i) + mesh.position.x
    const v = ny > .5 ? positions.getZ(i) + mesh.position.z : positions.getY(i) + mesh.position.y
    uv.setXY(i, u, v)
  }
}

export function createRoadSymbol(kind: 'straight' | 'left' | 'right' | 'speed' | 'bus') {
  const texture = canvasTexture(ctx => {
    ctx.fillStyle = '#edece3'; ctx.strokeStyle = '#edece3'; ctx.lineWidth = 28; ctx.lineJoin = 'miter'; ctx.lineCap = 'square'
    if (kind === 'speed' || kind === 'bus') {
      ctx.font = kind === 'speed' ? '700 280px Arial' : '700 120px Arial'
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      ctx.fillText(kind === 'speed' ? '30' : 'BUS', 256, 256, 460)
    } else {
      ctx.beginPath(); ctx.moveTo(256, 465); ctx.lineTo(256, 160)
      if (kind !== 'straight') ctx.lineTo(kind === 'left' ? 100 : 412, 160)
      ctx.stroke()
      ctx.beginPath()
      if (kind === 'straight') { ctx.moveTo(256, 38); ctx.lineTo(180, 180); ctx.lineTo(332, 180) }
      else if (kind === 'left') { ctx.moveTo(24, 160); ctx.lineTo(147, 75); ctx.lineTo(147, 245) }
      else { ctx.moveTo(488, 160); ctx.lineTo(365, 75); ctx.lineTo(365, 245) }
      ctx.closePath(); ctx.fill()
    }
    const random = randomSequence(116)
    ctx.globalCompositeOperation = 'destination-out'
    for (let i = 0; i < 2200; i++) ctx.fillRect(random() * 512, random() * 512, .7 + random() * 2, .7 + random() * 3)
  }, 512, 512)
  return new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: .9, opacity: .8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
}

export function createUrbanContext(concrete: THREE.Texture) {
  const city = new THREE.Group()
  city.name = 'urban-streetscape'
  const iron = new THREE.MeshStandardMaterial({ color: '#252a29', roughness: .46, metalness: .75 })
  const dark = new THREE.MeshStandardMaterial({ color: '#111615', roughness: .7, metalness: .3 })
  const curb = new THREE.MeshStandardMaterial({ color: '#868984', roughness: .87 })
  const paving = new THREE.MeshStandardMaterial({ map: concrete, roughness: .93, bumpMap: concrete, bumpScale: .008 })
  const brass = new THREE.MeshStandardMaterial({ color: '#a39b61', roughness: .8 })
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff4d7', emissive: '#fff0c7', emissiveIntensity: 2.4 })
  const off = new THREE.MeshStandardMaterial({ color: '#0a1713', roughness: .4 })
  const signalFixtures: Array<{ cornerIndex: number; red: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial; walk: THREE.MeshStandardMaterial }> = []

  const box = (parent: THREE.Object3D, size: [number, number, number], position: [number, number, number], material: THREE.Material, cast = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
    mesh.position.set(...position); mesh.castShadow = cast; mesh.receiveShadow = true; parent.add(mesh)
    return mesh
  }
  const cylinder = (parent: THREE.Object3D, radius: number, height: number, position: [number, number, number], material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.08, height, 10), material)
    mesh.position.set(...position); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh)
    return mesh
  }
  const panel = (parent: THREE.Object3D, w: number, h: number, x: number, y: number, z: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
    mesh.position.set(x, y, z); parent.add(mesh); return mesh
  }

  const addPrintedPoster = (facade: THREE.Object3D) => {
    // Wrap the entire left facade over its existing ground-floor piers.
    // The extra black fabric above the undistorted 4:5 artwork is cropped by the fixed camera.
    const width = 23.3, height = width / .8, bottomY = .45
    const centerY = bottomY + height / 2
    const wallHeight = BUILDING_HEIGHT - bottomY - .08
    const wallCenterY = bottomY + wallHeight / 2
    const texture = new THREE.TextureLoader().load(FACADE_POSTER_URL)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    const weave = bannerWeaveTexture()
    const print = new THREE.MeshStandardMaterial({ map: texture, bumpMap: weave, bumpScale: .006, roughness: .96, metalness: 0 })
    const backing = new THREE.MeshStandardMaterial({ color: '#252725', bumpMap: weave, bumpScale: .006, roughness: .96 })
    const frame = new THREE.MeshStandardMaterial({ color: '#3d4240', roughness: .75, metalness: .55 })
    const fastener = new THREE.MeshStandardMaterial({ color: '#939792', roughness: .7, metalness: .6 })
    box(facade, [width + .12, wallHeight + .12, .08], [0, wallCenterY, .47], backing, true)

    const geometry = new THREE.PlaneGeometry(width, height, 48, 96)
    const positions = geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), y = positions.getY(i)
      const edge = Math.pow(Math.abs(x) / (width / 2), 5)
      const bow = .017 * (1 - (x / (width / 2)) ** 2)
      const wrinkle = .022 * Math.sin(y * 1.75 + x * .53) * edge + .007 * Math.sin(x * 2.4 + y * .42)
      positions.setZ(i, bow + wrinkle)
    }
    geometry.computeVertexNormals()
    const banner = new THREE.Mesh(geometry, print)
    banner.name = 'printed-outdoor-poster'
    banner.position.set(0, centerY, .54)
    banner.castShadow = true
    banner.receiveShadow = true
    facade.add(banner)

    const halfW = width / 2
    for (const x of [-halfW - .06, halfW + .06]) {
      box(facade, [.14, wallHeight + .26, .13], [x, wallCenterY, .57], frame, true)
      for (let i = 0; i < 5; i++) {
        const y = bottomY + .65 + i * (wallHeight - 1.3) / 4
        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .025, 12), fastener)
        bolt.rotation.x = Math.PI / 2
        bolt.position.set(x, y, .65)
        facade.add(bolt)
      }
    }
    for (const y of [bottomY - .06, bottomY + wallHeight + .06]) box(facade, [width + .26, .14, .13], [0, y, .57], frame, true)
  }

  // The curved curb leaves room for the diagonal pedestrian crossings.
  const pavementShape = new THREE.Shape()
  pavementShape.moveTo(ROAD_HALF, BLOCK_EXTENT)
  pavementShape.lineTo(BLOCK_EXTENT, BLOCK_EXTENT); pavementShape.lineTo(BLOCK_EXTENT, ROAD_HALF)
  pavementShape.lineTo(15.5, ROAD_HALF)
  pavementShape.absarc(15.5, 15.5, 4, -Math.PI / 2, -Math.PI, true)
  pavementShape.lineTo(ROAD_HALF, BLOCK_EXTENT)
  const pavementGeometry = new THREE.ExtrudeGeometry(pavementShape, { depth: .28, bevelEnabled: false, curveSegments: 20 })
  const uv = pavementGeometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) - ROAD_HALF) / 55, (uv.getY(i) - ROAD_HALF) / 55)
  pavementGeometry.rotateX(-Math.PI / 2)
  // Geometry was drawn in XY; rotate it into the positive XZ quadrant.
  pavementGeometry.rotateY(-Math.PI / 2)

  const names = ['CHAO DONG', 'ATELIER / 04', 'FORM & OBJECT', 'NIGHT COFFEE']
  for (let cornerIndex = 0; cornerIndex < 4; cornerIndex++) {
    const corner = new THREE.Group()
    corner.rotation.y = cornerIndex * Math.PI / 2
    city.add(corner)
    const pavement = new THREE.Mesh(pavementGeometry, paving)
    pavement.position.y = .04; pavement.receiveShadow = true; corner.add(pavement)

    const curbPoints: THREE.Vector2[] = [new THREE.Vector2(ROAD_HALF, BLOCK_EXTENT), new THREE.Vector2(ROAD_HALF, 15.5)]
    for (let i = 1; i <= 20; i++) {
      const angle = Math.PI + (Math.PI / 2) * i / 20
      curbPoints.push(new THREE.Vector2(15.5 + Math.cos(angle) * 4, 15.5 + Math.sin(angle) * 4))
    }
    curbPoints.push(new THREE.Vector2(BLOCK_EXTENT, ROAD_HALF))
    for (let i = 1; i < curbPoints.length; i++) {
      const a = curbPoints[i - 1], b = curbPoints[i]
      const edge = box(corner, [.2, .18, a.distanceTo(b) + .025], [(a.x + b.x) / 2, .26, (a.y + b.y) / 2], curb)
      edge.rotation.y = Math.atan2(b.x - a.x, b.y - a.y)
    }

    // Tactile routes, pedestrian barriers, curb cuts and small service objects.
    box(corner, [.45, .022, 22], [13.3, .333, 27], brass)
    box(corner, [22, .022, .45], [27, .333, 13.3], brass)
    box(corner, [1.6, .025, .6], [12.5, .335, 17], brass)
    box(corner, [.6, .025, 1.6], [17, .335, 12.5], brass)
    for (let j = 0; j < 9; j++) {
      box(corner, [.035, .026, .45], [23 + j * .25, .349, 13.3], curb)
      box(corner, [.45, .026, .035], [13.3, .349, 23 + j * .25], curb)
    }
    for (let j = 0; j < 6; j++) {
      const z = 24 + j * 2.2
      cylinder(corner, .035, 1.05, [12.05, .85, z], iron)
      if (j < 5) {
        box(corner, [.045, .045, 2.2], [12.05, 1.24, z + 1.1], iron)
        box(corner, [.035, .035, 2.2], [12.05, .72, z + 1.1], iron)
      }
    }
    box(corner, [.75, 1.2, .55], [15.8, .92, 22.5], iron, true)
    box(corner, [.78, .06, .6], [15.8, 1.55, 22.5], dark)
    box(corner, [.35, .035, .22], [15.8, 1.59, 22.5], off)
    box(corner, [1.6, .32, .65], [24.5, .93, 15.8], dark, true)
    for (const x of [24, 25]) box(corner, [.09, .6, .5], [x, .55, 15.8], iron)

    // Two slender illuminated street lamps and an overhead traffic signal per corner.
    for (const [x, z] of [[14.4, 20.4], [29, 13.8]]) {
      cylinder(corner, .11, 7.8, [x, 4.22, z], iron)
      cylinder(corner, .2, .6, [x, .62, z], iron)
      box(corner, [2.3, .09, .1], [x - 1.05, 8, z], iron)
      box(corner, [.8, .17, .35], [x - 2.1, 7.98, z], dark)
      box(corner, [.67, .025, .25], [x - 2.1, 7.88, z], lamp)
      for (const y of [1.3, 4.9, 6.4]) cylinder(corner, .14, .07, [x, y, z], curb)
      const flag = panel(corner, .8, 1.9, x + .48, 5.5, z, new THREE.MeshStandardMaterial({ map: signTexture('FORM', '#63352b', '#e9dcc6'), side: THREE.DoubleSide, roughness: .8 }))
      flag.rotation.z = -.025
    }
    const streetLight = new THREE.PointLight('#ffedcc', 45, 22, 2)
    streetLight.position.set(13, 7.5, 19); corner.add(streetLight)
    cylinder(corner, .095, 6.3, [12.4, 3.47, 23], iron)
    box(corner, [5, .1, .12], [10, 6.55, 23], iron)
    box(corner, [1.65, .59, .32], [7.8, 6.25, 23], dark, true)
    const redLens = new THREE.MeshStandardMaterial({ color: '#7c3028', emissive: '#ff321d', emissiveIntensity: 0, roughness: .4 })
    const greenLens = new THREE.MeshStandardMaterial({ color: '#275c38', emissive: '#34ff75', emissiveIntensity: 0, roughness: .4 })
    for (let i = 0; i < 3; i++) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(.18, 12, 8), i === 0 ? redLens : i === 2 ? greenLens : off)
      bulb.scale.z = .35; bulb.position.set(7.28 + i * .52, 6.25, 22.8); corner.add(bulb)
    }
    cylinder(corner, .055, 3.1, [14.4, 1.87, 13.7], iron)
    box(corner, [.4, .68, .26], [14.4, 3.23, 13.7], dark)
    const walkLens = new THREE.MeshStandardMaterial({ color: '#7c3028', emissive: '#ff321d', emissiveIntensity: 0, roughness: .45 })
    box(corner, [.18, .25, .022], [14.4, 3.33, 13.55], walkLens)
    // The overhead head controls the perpendicular road; this small lens controls the crossing.
    signalFixtures.push({ cornerIndex, red: redLens, green: greenLens, walk: walkLens })
    const direction = new THREE.MeshStandardMaterial({ map: signTexture('↑  CENTRAL', '#25424d'), roughness: .7 })
    panel(corner, 2.6, .65, 12.5, 4.8, 23.15, direction)

    // Three distinct ten-storey buildings; the existing camera intentionally crops their roofs.
    if (cornerIndex !== 0) {
      const style = cornerIndex === 2 ? 'white-concrete' : cornerIndex === 1 ? 'curtain-wall' : 'original-frame'
      const isConcrete = style === 'white-concrete', isGlass = style === 'curtain-wall'
      const building = new THREE.Group()
      building.name = `building-${style}`
      building.userData = { style, floors: BUILDING_FLOORS, height: BUILDING_HEIGHT }
      corner.add(building)
      const height = BUILDING_HEIGHT
      const stone = isConcrete ? castConcreteMaterial('white') : new THREE.MeshStandardMaterial({ color: isGlass ? '#515c61' : '#555953', roughness: isGlass ? .5 : .85, metalness: isGlass ? .5 : 0 })
      const frame = new THREE.MeshStandardMaterial({ color: isGlass ? '#9ca9ae' : '#292e2c', roughness: isGlass ? .26 : .4, metalness: isGlass ? .88 : .65 })
      const limestone = new THREE.MeshStandardMaterial({ color: isConcrete ? '#d8d9d3' : '#a49387', roughness: .86 })
      const cladBox = (parent: THREE.Object3D, size: [number, number, number], position: [number, number, number], cast = false) => {
        const mesh = box(parent, size, position, stone, cast)
        if (isConcrete) masonryUV(mesh)
        return mesh
      }
      const glass = new THREE.MeshPhysicalMaterial({ color: '#313c40', roughness: .17, metalness: .55, envMapIntensity: 1.3, clearcoat: .5 })
      const litGlass = new THREE.MeshStandardMaterial({ color: '#9e9c87', emissive: '#b6aa7f', emissiveIntensity: .38, roughness: .38, metalness: .25 })
      const curtainGlass = new THREE.MeshPhysicalMaterial({ color: '#9dbdc7', roughness: .1, metalness: .35, envMapIntensity: 2, clearcoat: 1, clearcoatRoughness: .08, transparent: true, opacity: .57, side: THREE.DoubleSide, depthWrite: false })
      curtainGlass.forceSinglePass = true
      const spandrelGlass = new THREE.MeshPhysicalMaterial({ color: '#3b6475', roughness: .14, metalness: .68, envMapIntensity: 1.8, clearcoat: .8 })

      if (isGlass) {
        // Real floor plates, set-back core and lighting remain visible through the curtain wall.
        const floorMaterial = new THREE.MeshStandardMaterial({ color: '#58636a', roughness: .72 })
        const coreMaterial = new THREE.MeshStandardMaterial({ color: '#323c42', roughness: .8 })
        box(building, [7, height, 7], [31.5, height / 2, 31.5], coreMaterial, true)
        for (let floor = 0; floor < BUILDING_FLOORS; floor++) {
          const y = floor === 0 ? .4 : GROUND_FLOOR_HEIGHT + (floor - 1) * FLOOR_HEIGHT
          const slab = box(building, [23.8, .16, 23.8], [30, y, 30], floorMaterial, true)
          slab.name = `floor-slab-${floor + 1}`
          for (const x of [21, 26, 35, 39]) {
            box(building, [2.4, .035, .18], [x, y + (floor === 0 ? 3.8 : 2.95), 21.2], lamp)
          }
          if (floor > 0) {
            box(building, [2.1, .72, 1.05], [23.5, y + .45, 22.4], coreMaterial)
            box(building, [1.5, .72, 1.05], [36.5, y + .45, 22.4], coreMaterial)
          }
        }
        for (const x of [19.2, 40.8]) for (const z of [19.2, 40.8]) box(building, [.26, height, .26], [x, height / 2, z], frame)
        box(building, [23.95, .2, 23.95], [30, height, 30], frame, true)
        box(building, [4, 1, 1.4], [27, .95, 21.5], limestone)
      } else {
        cladBox(building, [24, height - GROUND_FLOOR_HEIGHT, 24], [30, GROUND_FLOOR_HEIGHT + (height - GROUND_FLOOR_HEIGHT) / 2, 30], true)
        box(building, [24.35, .25, 24.35], [30, height + .16, 30], isConcrete ? limestone : curb, true)
        if (isConcrete) {
          box(building, [24.5, .35, 24.5], [30, height - .5, 30], limestone, true)
          cladBox(building, [24.2, .6, 24.2], [30, height - 1, 30])
        }
        box(building, [24, .17, 24], [30, .37, 30], curb)
        box(building, [23.8, .16, 23.8], [30, 4.5, 30], lamp)
      }

      const shopMap = shopTexture(39 + cornerIndex)
      const shop = new THREE.MeshStandardMaterial({ map: shopMap, emissiveMap: shopMap, emissive: '#fff0cf', emissiveIntensity: .72, roughness: .35, metalness: .15 })
      const signMap = signTexture(names[cornerIndex], isConcrete ? '#363b3b' : '#242c2d')
      const storefrontSign = new THREE.MeshStandardMaterial({ map: signMap, emissiveMap: signMap, emissive: '#e3d7b9', emissiveIntensity: .5, roughness: .55 })
      for (const side of isGlass ? [0, 1, 2, 3] : [0, 1]) {
        const facade = new THREE.Group()
        facade.name = `facade-${side}`
        const isPosterFacade = isConcrete && side === 0
        const placements: [number, number, number][] = [[30, 17.94, Math.PI], [17.94, 30, -Math.PI / 2], [30, 42.06, 0], [42.06, 30, Math.PI / 2]]
        const [x, z, angle] = placements[side]
        facade.position.set(x, 0, z); facade.rotation.y = angle
        building.add(facade)

        if (isGlass) {
          panel(facade, 23.85, 4.13, 0, 2.47, .08, curtainGlass)
          for (let x = -12; x <= 12; x += 3) box(facade, [.045, height, .11], [x, height / 2, .16], frame)
          if (side < 2) {
            panel(facade, 5, .38, 0, 3.8, .23, storefrontSign)
            for (const x of [-1, 0, 1]) box(facade, [.035, 2.8, .08], [x, 1.8, .23], frame)
          }
        } else {
          if (isPosterFacade) cladBox(facade, [23.7, 3.8, .22], [0, 2.4, .11])
          else panel(facade, 23.7, 3.8, 0, 2.4, .04, shop)
          cladBox(facade, [24, .52, .22], [0, 4.15, .13])
          panel(facade, 7.7, .45, 0, 4.17, .26, storefrontSign)
          if (isConcrete) {
            for (let bay = 0; bay <= 6; bay++) cladBox(facade, [.62, 4.15, .42], [-11.7 + bay * 3.9, 2.43, .23], true)
            box(facade, [24.25, .18, .62], [0, 4.5, .28], limestone)
            box(facade, [24, .45, .3], [0, .62, .2], limestone)
          } else {
            for (let bay = 0; bay < 9; bay++) box(facade, [.095, 4.1, .22], [-11.8 + bay * 2.95, 2.42, .2], frame)
            box(facade, [24, .09, .24], [0, 1, .2], frame)
          }
        }

        // Explicit nine upper storeys plus the ground floor: ten floors for every style.
        for (let floor = 0; floor < BUILDING_FLOORS - 1; floor++) {
          if (isPosterFacade) continue
          const y = GROUND_FLOOR_HEIGHT + floor * FLOOR_HEIGHT + FLOOR_HEIGHT / 2
          const level = new THREE.Group()
          level.name = `upper-floor-${floor + 2}`
          level.position.y = y
          facade.add(level)
          if (isConcrete) {
            for (let bay = 0; bay < 6; bay++) {
              const x = -9.75 + bay * 3.9
              box(level, [1.94, 2.62, .14], [x, 0, .13], frame)
              panel(level, 1.7, 2.35, x, 0, .21, (bay + floor * 3) % 7 === 0 ? litGlass : glass)
              box(level, [.055, 2.35, .09], [x, 0, .26], frame)
              box(level, [1.7, .055, .09], [x, -.3, .26], frame)
              box(level, [2.12, .16, .4], [x, -1.3, .22], limestone)
              box(level, [2.08, .22, .25], [x, 1.33, .17], limestone)
            }
          } else if (isGlass) {
            for (let bay = 0; bay < 8; bay++) {
              panel(level, 2.95, 3.22, -10.5 + bay * 3, .13, .085, curtainGlass)
            }
            panel(level, 24, .34, 0, -1.6, .09, spandrelGlass)
            box(level, [24, .045, .13], [0, -1.8, .16], frame)
          } else {
            for (let bay = 0; bay < 8; bay++) {
              const x = -10.5 + bay * 3
              panel(level, 2.65, 2.6, x, 0, .075, (bay + floor + cornerIndex) % 5 === 0 ? litGlass : glass)
              box(level, [.055, 2.65, .13], [x, 0, .15], frame)
            }
            cladBox(level, [24, .16, .28], [0, 1.4, .18])
          }
        }
        if (!isGlass && !isConcrete) for (let x = -12; x <= 12; x += 6) box(facade, [.24, height - 4.5, .35], [x, 4.5 + (height - 4.5) / 2, .2], frame)
        if (isConcrete) for (const x of [-11.85, 11.85]) cladBox(facade, [.38, height - 4.6, .3], [x, (height + 4.6) / 2, .13])
        if (isPosterFacade) addPrintedPoster(facade)
        if (side < 2) {
          const shopLight = new THREE.PointLight(isGlass ? '#dcebf1' : '#ffe2ac', 110, 25, 2)
          shopLight.position.set(0, 3.5, 2.4); facade.add(shopLight)
        }
      }
      box(building, [3.4, 1.1, 2.5], [27, height + .8, 28], iron, true)
      for (let j = 0; j < 8; j++) box(building, [3.2, .04, .07], [27, height + 1.38, 27 + j * .28], dark)
      if (!isGlass) {
        const blade = panel(building, 1.25, 4.4, 18, 7.5, 18, new THREE.MeshStandardMaterial({ map: signTexture('OPEN', '#ece8d7', '#353b3c'), emissive: '#e9e3d0', emissiveIntensity: .45, side: THREE.DoubleSide }))
        blade.rotation.y = -Math.PI / 4
      }
    }

    if (cornerIndex === 2) {
      // The far corner is rotated 180 degrees: +local X reads screen-left,
      // and +local Z reads screen-right beside the white concrete building.
      const low = new THREE.Group()
      low.name = 'building-brick-left-single-storey'
      low.userData = { floors: 1, height: 4.8 }
      corner.add(low)
      const plaster = new THREE.MeshStandardMaterial({ color: '#9b998c', roughness: .92 })
      const roof = new THREE.MeshStandardMaterial({ color: '#343d3b', roughness: .82, metalness: .18 })
      const trim = new THREE.MeshStandardMaterial({ color: '#3b4b46', roughness: .46, metalness: .45 })
      box(low, [14, 4.45, 24], [50, 2.575, 30], plaster, true)
      box(low, [14.5, .22, 24.4], [50, 4.91, 30], roof, true)
      box(low, [14.5, .3, .18], [50, 5.16, 18], plaster)
      box(low, [14.5, .3, .18], [50, 5.16, 42.1], plaster)
      for (const x of [42.85, 57.15]) box(low, [.18, .3, 24.4], [x, 5.16, 30], plaster)
      for (let x = 44; x < 57; x += 1.2) box(low, [.025, .018, 23.8], [x, 5.04, 30], iron)
      box(low, [2.1, .65, 2.4], [52.5, 5.36, 26], iron, true)
      for (let i = 0; i < 7; i++) box(low, [1.8, .025, .07], [52.5, 5.7, 25.2 + i * .25], dark)
      cylinder(low, .18, .65, [46, 5.36, 27], iron)

      const shopfront = new THREE.Group()
      shopfront.position.set(50, 0, 17.93); shopfront.rotation.y = Math.PI
      low.add(shopfront)
      const lowMap = shopTexture(117)
      const lowGlass = new THREE.MeshStandardMaterial({ map: lowMap, emissiveMap: lowMap, emissive: '#f4e2ba', emissiveIntensity: .6, roughness: .35, metalness: .18 })
      panel(shopfront, 12.4, 3.25, 0, 2.15, .08, lowGlass)
      for (const x of [-6.3, -2.1, 2.1, 6.3]) box(shopfront, [.12, 3.5, .19], [x, 2.2, .2], trim)
      box(shopfront, [13.5, .55, .2], [0, 4.1, .2], trim)
      const sign = signTexture('WORKSHOP', '#3b4b46', '#e2dac2')
      panel(shopfront, 6.5, .48, 0, 4.1, .32, new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: '#e9dfc5', emissiveIntensity: .35 }))
      box(shopfront, [13.8, .12, 1.25], [0, 3.78, .65], trim, true)
      box(shopfront, [13.1, .025, .075], [0, 3.7, 1.1], lamp)
      for (const x of [-5.8, 5.8]) box(shopfront, [.045, 2.1, .045], [x, 2.67, 1.1], trim)

      const tower = new THREE.Group()
      tower.name = 'building-brick-right-concrete'
      // Leave clearance for the entrance canopy facing the neighboring concrete wall.
      tower.position.z = 1.4
      const towerFloors = 12
      const towerHeight = GROUND_FLOOR_HEIGHT + (towerFloors - 1) * FLOOR_HEIGHT
      tower.userData = { floors: towerFloors, height: towerHeight }
      corner.add(tower)
      const concreteWall = castConcreteMaterial()
      const concreteBox = (parent: THREE.Object3D, size: [number, number, number], position: [number, number, number], cast = false) => {
        const mesh = box(parent, size, position, concreteWall, cast)
        masonryUV(mesh)
        return mesh
      }
      const window = new THREE.MeshPhysicalMaterial({ color: '#35464c', metalness: .5, roughness: .22, envMapIntensity: 1.5, clearcoat: .4 })
      const litWindow = new THREE.MeshStandardMaterial({ color: '#b1ae96', emissive: '#b9ad89', emissiveIntensity: .28, roughness: .4, metalness: .15 })
      concreteBox(tower, [20, towerHeight, 16], [28, towerHeight / 2 + .32, 51], true)
      concreteBox(tower, [20.35, .3, 16.35], [28, towerHeight + .42, 51], true)
      for (const side of [0, 1]) {
        const facade = new THREE.Group()
        facade.name = `concrete-facade-${side}`
        facade.position.set(side === 0 ? 17.94 : 28, 0, side === 0 ? 51 : 42.94)
        facade.rotation.y = side === 0 ? -Math.PI / 2 : Math.PI
        tower.add(facade)
        const width = side === 0 ? 16 : 20
        const bays = side === 0 ? 4 : 5
        for (let floor = 0; floor < towerFloors; floor++) {
          const y = floor === 0 ? 2.25 : GROUND_FLOOR_HEIGHT + (floor - 1) * FLOOR_HEIGHT + 1.8
          const level = new THREE.Group()
          level.name = `concrete-floor-${floor + 1}`
          level.position.y = y; facade.add(level)
          for (let bay = 0; bay < bays; bay++) {
            const x = -width / 2 + 2 + bay * 4
            box(level, [2.95, 2.35, .12], [x, 0, .1], dark)
            panel(level, 2.7, 2.12, x, 0, .18, (bay + floor * 2) % 8 === 0 ? litWindow : window)
            box(level, [.065, 2.15, .1], [x, 0, .24], iron)
            concreteBox(level, [3.25, .18, .4], [x, -1.23, .19])
          }
          concreteBox(level, [width, .34, .38], [0, 1.64, .17])
        }
        for (let x = -width / 2; x <= width / 2; x += 4) concreteBox(facade, [.38, towerHeight, .3], [x, towerHeight / 2 + .32, .13])
        box(facade, [3.2, 3.1, .18], [0, 1.92, .25], dark)
        panel(facade, 2.6, 2.75, 0, 1.95, .36, window)
        box(facade, [.065, 2.8, .12], [0, 1.95, .44], iron)
        concreteBox(facade, [4.1, .22, 1.2], [0, 3.8, .7], true)
        panel(facade, .58, .8, 2.4, 2.7, .36, new THREE.MeshStandardMaterial({ map: signTexture('02', '#7a807a', '#e7e8dd'), roughness: .8 }))
      }
      box(tower, [3.6, 1.1, 2.5], [27, towerHeight + 1.1, 51], iron, true)
    }

    if (cornerIndex !== 0) {
      corner.add(createStreetExtensions(cornerIndex))
      const random = randomSequence(cornerIndex * 124)
      const leaf = new THREE.MeshStandardMaterial({ color: '#26342a', roughness: 1 })
      const bark = new THREE.MeshStandardMaterial({ color: '#39362c', roughness: 1 })
      for (const z of [31.5, 42]) {
        box(corner, [2.1, .25, 2.1], [14.7, .4, z], dark)
        cylinder(corner, .11, 4.7, [14.7, 2.7, z], bark)
        for (let i = 0; i < 9; i++) {
          const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), leaf)
          foliage.position.set(14.7 + (random() - .5) * 2.1, 4.6 + random() * 1.8, z + (random() - .5) * 2.1)
          foliage.scale.set(1, .7 + random() * .55, .85); foliage.castShadow = true; corner.add(foliage)
        }
      }
    }
  }

  // Grates and covers are flush with the road surface.
  for (const [x, z] of [[-10.8, -21], [10.8, 25], [-26, 10.8], [22, -10.8]]) {
    box(city, [.62, .022, 1.6], [x, .02, z], dark)
    for (let j = -3; j <= 3; j++) box(city, [.5, .014, .045], [x, .038, z + j * .2], iron)
  }
  for (const [x, z] of [[-7.5, 5], [6, -8], [20, 4], [-5, 30]]) {
    cylinder(city, .55, .035, [x, .025, z], iron)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(.48, .014, 6, 36), dark)
    rim.rotation.x = -Math.PI / 2; rim.position.set(x, .048, z); city.add(rim)
    for (let i = -2; i <= 2; i++) box(city, [.68, .008, .018], [x, .047, z + i * .12], dark)
  }
  city.userData.buildingClearances = checkBuildingClearances(city)
  const updateSignals = (seconds: number) => {
    for (const fixture of signalFixtures) {
      const { pedestrianGreen, vehicleGreen } = cornerSignalState(fixture.cornerIndex, seconds)
      fixture.red.emissiveIntensity = vehicleGreen ? 0 : 2.5
      fixture.green.emissiveIntensity = vehicleGreen ? 2.5 : 0
      fixture.walk.color.set(pedestrianGreen ? '#2c8c4a' : '#9d382c')
      fixture.walk.emissive.set(pedestrianGreen ? '#35ff75' : '#ff321d')
      fixture.walk.emissiveIntensity = 1.5
    }
  }
  updateSignals(0)
  return { city, updateSignals }
}
