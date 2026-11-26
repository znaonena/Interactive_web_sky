import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import contours from '../assets/logo-contours.json'
import { CAMERA_FOV, CAMERA_POSITION, CAMERA_TARGET } from './urban'
import { GROUND_SIZE } from './street-blocks'
import { PedestrianEnsemble } from './pedestrians'
import { CarEnsemble } from './cars'
import { SCENE_TRAFFIC_OFFSET_SECONDS, signalState, type CrossingAxis } from './traffic'

type Point = [number, number]
type TrafficSignal = { axis: CrossingAxis; red: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial }
type PedestrianSignal = { axis: CrossingAxis; stop: THREE.MeshBasicMaterial; walk: THREE.MeshBasicMaterial }
const LOGO_HEIGHT = 12.8
const INTERSECTION_SCALE = 1.45
const SIDEWALK_CORNER = 15.5
const SIDEWALK_CURB_RADIUS = 4
const SIDEWALK_OUTER_CORNER = 21.5
const ADVERTISEMENT_POSTER_URL = `${import.meta.env?.BASE_URL ?? '/'}posters/caodong-no-party-asia-tour.jpg`

function rng(seed = 7349821) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}

function makeAsphaltTexture() {
  const random = rng()
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  const image = ctx.createImageData(1024, 1024)
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = (random() - .5) * 32 + (random() - .5) * 12
    const value = Math.max(14, Math.min(88, 43 + grain))
    image.data[i] = value + 2
    image.data[i + 1] = value + 3
    image.data[i + 2] = value + 5
    image.data[i + 3] = 255
  }
  ctx.putImageData(image, 0, 0)
  for (let i = 0; i < 22000; i++) {
    const shade = random() > .43 ? 115 + random() * 65 : 10 + random() * 20
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${.07 + random() * .2})`
    const size = .25 + random() * 2.3
    ctx.fillRect(random() * 1024, random() * 1024, size, size * (.6 + random()))
  }
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(7,9,11,${.14 + random() * .2})`
    ctx.lineWidth = .5 + random() * 1.6
    ctx.beginPath()
    const x = random() * 1024, y = random() * 1024
    ctx.moveTo(x, y)
    ctx.lineTo(x + (random() - .5) * 90, y + (random() - .5) * 45)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(11, 11)
  texture.anisotropy = 8
  return texture
}

function makeBrickSidewalkTexture() {
  const random = rng(20261119)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#344a5c'
  ctx.fillRect(0, 0, 512, 512)

  const brickWidth = 128, brickHeight = 64, joint = 5
  const colors = ['#567e9a', '#5e86a2', '#4f7592', '#648aa5', '#4c718c', '#5a819e']
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 5; col++) {
      const x = col * brickWidth + (row % 2) * brickWidth / 2
      const y = row * brickHeight
      ctx.fillStyle = colors[Math.floor(random() * colors.length)]
      ctx.fillRect(x + joint / 2, y + joint / 2, brickWidth - joint, brickHeight - joint)
      ctx.fillStyle = 'rgba(218,241,250,.11)'
      ctx.fillRect(x + joint / 2 + 2, y + joint / 2 + 2, brickWidth - joint - 4, 2)
      ctx.fillStyle = 'rgba(27,48,61,.13)'
      ctx.fillRect(x + joint / 2 + 2, y + brickHeight - joint / 2 - 4, brickWidth - joint - 4, 2)
      for (let grain = 0; grain < 18; grain++) {
        ctx.fillStyle = random() < .5 ? 'rgba(35,66,80,.1)' : 'rgba(205,230,242,.09)'
        ctx.fillRect(x + joint + random() * (brickWidth - joint * 2), y + joint + random() * (brickHeight - joint * 2), 2 + random() * 9, 1 + random() * 3)
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  // The 512px tile spans four scene units: each brick is roughly 1 by .5 units.
  texture.repeat.set(1 / 4, 1 / 4)
  texture.anisotropy = 8
  return texture
}

function makePedestrianIcon(walking: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#ffffff'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 11
  ctx.beginPath()
  ctx.arc(64, 24, 10, 0, Math.PI * 2)
  ctx.fill()
  if (walking) {
    ctx.beginPath()
    ctx.moveTo(62, 42); ctx.lineTo(72, 75)
    ctx.moveTo(65, 52); ctx.lineTo(38, 67)
    ctx.moveTo(68, 53); ctx.lineTo(91, 43)
    ctx.moveTo(72, 75); ctx.lineTo(94, 105)
    ctx.moveTo(72, 75); ctx.lineTo(43, 106)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.moveTo(64, 43); ctx.lineTo(64, 78)
    ctx.moveTo(64, 48); ctx.lineTo(44, 73)
    ctx.moveTo(64, 48); ctx.lineTo(84, 73)
    ctx.moveTo(64, 78); ctx.lineTo(51, 108)
    ctx.moveTo(64, 78); ctx.lineTo(77, 108)
    ctx.stroke()
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function makeMetalTextures() {
  const random = rng(70517)
  const colorCanvas = document.createElement('canvas')
  const roughCanvas = document.createElement('canvas')
  colorCanvas.width = colorCanvas.height = roughCanvas.width = roughCanvas.height = 1024
  const c = colorCanvas.getContext('2d')!, r = roughCanvas.getContext('2d')!
  c.fillStyle = '#62686e'; c.fillRect(0, 0, 1024, 1024)
  r.fillStyle = '#a0a0a0'; r.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 3400; i++) {
    const x = random() * 1024, y = random() * 1024
    const length = 4 + random() ** 3 * 115
    c.strokeStyle = random() > .78 ? `rgba(173,185,190,${.08 + random() * .22})` : `rgba(3,5,7,${.1 + random() * .3})`
    c.lineWidth = .3 + random() * .7
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + length, y - length * .08); c.stroke()
    if (i % 3 === 0) {
      r.strokeStyle = `rgba(250,250,250,${.08 + random() * .35})`
      r.lineWidth = 1 + random() * 2
      r.beginPath(); r.moveTo(x, y); r.lineTo(x + length, y - length * .08); r.stroke()
    }
  }
  for (let i = 0; i < 140; i++) {
    const x = random() * 1024, y = random() * 1024
    c.fillStyle = `rgba(121,132,140,${random() * .13})`
    c.fillRect(x, y, 3 + random() * 33, 1 + random() * 8)
  }
  const map = new THREE.CanvasTexture(colorCanvas)
  map.colorSpace = THREE.SRGBColorSpace
  const roughnessMap = new THREE.CanvasTexture(roughCanvas)
  map.wrapS = map.wrapT = roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping
  return { map, roughnessMap }
}

function makePaintMask() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const random = rng(817)
  ctx.fillStyle = '#f4f4f4'; ctx.fillRect(0, 0, 512, 512)
  for (let i = 0; i < 9500; i++) {
    const gray = Math.floor(random() * 180)
    ctx.fillStyle = `rgb(${gray},${gray},${gray})`
    const radius = .4 + random() * 2
    ctx.fillRect(random() * 512, random() * 512, radius, radius * (1 + random() * 2))
  }
  for (let i = 0; i < 35; i++) {
    ctx.fillStyle = '#333333'
    ctx.fillRect(random() * 512, random() * 512, 1 + random() * 3, 10 + random() * 35)
  }
  return new THREE.CanvasTexture(canvas)
}

function makeGrimeTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const random = rng(71)
  for (let i = 0; i < 120; i++) {
    const x = random() * 512, y = random() * 512, radius = 10 + random() * 70
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, `rgba(6,10,13,${.08 + random() * .13})`)
    gradient.addColorStop(1, 'rgba(6,10,13,0)')
    ctx.fillStyle = gradient; ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }
  return new THREE.CanvasTexture(canvas)
}

function makeEnvironment(renderer: THREE.WebGLRenderer) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024; canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 0, 0, 512)
  gradient.addColorStop(0, '#737b85')
  gradient.addColorStop(.43, '#333a44')
  gradient.addColorStop(.51, '#1e2229')
  gradient.addColorStop(1, '#080a0d')
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1024, 512)
  const random = rng(8)
  for (let i = 0; i < 25; i++) {
    const x = random() * 1024, y = 100 + random() * 135
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 70)
    glow.addColorStop(0, 'rgba(232,239,244,.18)')
    glow.addColorStop(1, 'rgba(232,239,244,0)')
    ctx.fillStyle = glow; ctx.fillRect(x - 70, y - 70, 140, 140)
  }
  for (const [x, y, w, h] of [[85, 170, 78, 17], [290, 116, 13, 84], [620, 155, 115, 11], [882, 102, 18, 104]]) {
    ctx.fillStyle = '#c7d0d8'; ctx.fillRect(x, y, w, h)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.mapping = THREE.EquirectangularReflectionMapping
  const pmrem = new THREE.PMREMGenerator(renderer)
  const environment = pmrem.fromEquirectangular(texture).texture
  texture.dispose(); pmrem.dispose()
  return environment
}

function pathFromPoints(points: Point[], target: THREE.Path) {
  target.moveTo(points[0][0], points[0][1])
  for (let i = 1; i < points.length; i++) target.lineTo(points[i][0], points[i][1])
  target.closePath()
}

export class IntersectionScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, .1, 320)
  private resizeObserver: ResizeObserver
  private frame = 0
  private stage: HTMLElement
  private disposed = false
  private surfaceTextures: THREE.Texture[] = []
  private trafficSignals: TrafficSignal[] = []
  private pedestrianSignals: PedestrianSignal[] = []
  private pedestrians?: PedestrianEnsemble
  private cars: CarEnsemble
  readonly ready: Promise<void>

  constructor(canvas: HTMLCanvasElement, stage: HTMLElement) {
    this.stage = stage
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.42
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color('#788d9b')
    this.scene.fog = new THREE.FogExp2('#788d9b', .0035)
    this.scene.environment = makeEnvironment(this.renderer)
    this.camera.position.copy(CAMERA_POSITION)
    this.camera.lookAt(CAMERA_TARGET)
    this.camera.aspect = Math.max(1, stage.clientWidth) / Math.max(1, stage.clientHeight)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()

    this.addLights()
    this.addRoad()
    this.addSidewalks()
    const advertisementReady = this.addAdvertisementBuilding()
    this.addSignals()
    const paintRoom = new RoomEnvironment()
    const paintPmrem = new THREE.PMREMGenerator(this.renderer)
    const paintEnvironment = paintPmrem.fromScene(paintRoom, .08).texture
    paintRoom.dispose()
    paintPmrem.dispose()
    this.cars = new CarEnsemble(this.camera, paintEnvironment, INTERSECTION_SCALE)
    this.scene.add(this.cars.group)
    this.addLogo()
    this.ready = Promise.all([this.loadSurfaceAssets(), this.loadPedestrians(), advertisementReady]).then(() => {})
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(stage)
    this.resize()
    this.render()
  }

  private async addAdvertisementBuilding() {
    const width = 24, height = 30, depth = 26
    const innerBlockEdge = SIDEWALK_OUTER_CORNER * INTERSECTION_SCALE
    const building = new THREE.Group()
    building.name = 'advertisement-corner-building'
    // The whole footprint and entrance canopy sit beyond the brick sidewalk's inner edge.
    building.position.set(innerBlockEdge + width / 2 + 2.3, 0, -innerBlockEdge - depth / 2 - 1)
    this.scene.add(building)

    const concrete = new THREE.MeshStandardMaterial({ color: '#777e83', roughness: .94 })
    const trim = new THREE.MeshStandardMaterial({ color: '#555d63', roughness: .82 })
    const glass = new THREE.MeshStandardMaterial({ color: '#2b3b45', metalness: .34, roughness: .3 })
    const litGlass = new THREE.MeshStandardMaterial({ color: '#9b9e99', emissive: '#d3cbb1', emissiveIntensity: .26, roughness: .48 })
    const part = (size: [number, number, number], position: [number, number, number], material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
      mesh.position.set(...position)
      mesh.castShadow = true
      mesh.receiveShadow = true
      building.add(mesh)
      return mesh
    }

    part([width, height, depth], [0, height / 2, 0], concrete).name = 'advertisement-building-body'
    part([width + .4, .25, depth + .4], [0, height + .125, 0], trim).name = 'advertisement-building-roof'
    for (let y = 4; y < height - .5; y += 3.6) part([.15, .15, depth], [-width / 2 - .075, y, 0], trim)
    for (let y = 5.8; y + 1.325 < height - .35; y += 3.6) {
      for (const [index, z] of [-10, -6, -2, 2, 6, 10].entries()) {
        part([.12, 2.65, 3.25], [-width / 2 - .065, y, z], trim)
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 2.35), (index + Math.round(y)) % 7 === 0 ? litGlass : glass)
        pane.rotation.y = -Math.PI / 2
        pane.position.set(-width / 2 - .135, y, z)
        building.add(pane)
      }
    }
    part([.14, 3.45, 2.9], [-width / 2 - .08, 1.75, 6.4], trim)
    const entrance = new THREE.Mesh(new THREE.PlaneGeometry(2.55, 3.15), glass)
    entrance.rotation.y = -Math.PI / 2
    entrance.position.set(-width / 2 - .16, 1.75, 6.4)
    building.add(entrance)
    part([1.2, .16, 3.5], [-width / 2 - .7, 3.7, 6.4], trim)
    for (const z of [-depth / 2 - .14, depth / 2 + .14]) part([width + .35, .52, .28], [0, height + .52, z], concrete)
    part([.28, .52, depth + .35], [width / 2 + .14, height + .52, 0], concrete)
    for (const x of [-3, 3]) part([2.3, 1.05, 2.8], [x, height + .8, -3], trim)

    const print = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ toneMapped: false }),
    )
    print.name = 'advertisement-full-facade-print'
    print.position.set(0, height / 2, depth / 2 + .015)
    building.add(print)

    const texture = await new THREE.TextureLoader().loadAsync(ADVERTISEMENT_POSTER_URL)
    if (this.disposed) { texture.dispose(); return }
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    print.material.map = texture
    print.material.needsUpdate = true
    this.render()
  }

  private async loadSurfaceAssets() {
    const textureLoader = new THREE.TextureLoader()
    const [color, normal, roughness, environment] = await Promise.all([
      textureLoader.loadAsync(`${import.meta.env.BASE_URL}textures/asphalt-color.jpg`),
      textureLoader.loadAsync(`${import.meta.env.BASE_URL}textures/asphalt-normal.jpg`),
      textureLoader.loadAsync(`${import.meta.env.BASE_URL}textures/asphalt-roughness.jpg`),
      new HDRLoader().setDataType(THREE.FloatType).loadAsync(`${import.meta.env.BASE_URL}textures/industrial-sunset.hdr`),
    ])
    if (this.disposed) { [color, normal, roughness, environment].forEach(texture => texture.dispose()); return }
    for (const texture of [color, normal, roughness]) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping
      texture.repeat.set(GROUND_SIZE / 4.5, GROUND_SIZE / 4.5)
      texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    }
    color.colorSpace = THREE.SRGBColorSpace
    const road = this.scene.getObjectByName('asphalt') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
    road.material.map?.dispose()
    road.material.map = color
    road.material.bumpMap = null
    road.material.normalMap = normal
    road.material.normalScale.set(.5, .5)
    road.material.roughnessMap = roughness
    road.material.roughness = .73
    road.material.color.set('#a3a7a4')
    road.material.needsUpdate = true
    environment.mapping = THREE.EquirectangularReflectionMapping
    // Retain the photographed HDR luminance while giving chrome neutral silver reflections.
    const pixels = environment.image.data as Float32Array
    for (let i = 0; i < pixels.length; i += 4) {
      const luminance = pixels[i] * .2126 + pixels[i + 1] * .7152 + pixels[i + 2] * .0722
      for (let channel = 0; channel < 3; channel++) pixels[i + channel] = pixels[i + channel] * .2 + luminance * .8
    }
    environment.needsUpdate = true
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment?.dispose()
    this.scene.environment = pmrem.fromEquirectangular(environment).texture
    this.scene.environmentRotation.y = 1.4
    environment.dispose()
    pmrem.dispose()
    this.render()
  }

  private async loadPedestrians() {
    const pedestrians = await PedestrianEnsemble.load()
    if (this.disposed) return
    this.pedestrians = pedestrians
    pedestrians.group.scale.setScalar(INTERSECTION_SCALE)
    pedestrians.group.position.y = -.34 * INTERSECTION_SCALE + .025
    this.scene.add(pedestrians.group)
    this.startAnimation()
  }

  private addLights() {
    this.scene.add(new THREE.HemisphereLight('#e9f2ff', '#8b8072', 1.5))
    const sun = new THREE.DirectionalLight('#ffe0ad', 2.8)
    sun.position.set(-26, 44, 18)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.camera.left = sun.shadow.camera.bottom = -34
    sun.shadow.camera.right = sun.shadow.camera.top = 34
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 90
    sun.shadow.bias = -.00025
    sun.shadow.normalBias = .025
    this.scene.add(sun)
    const rim = new THREE.DirectionalLight('#bfd2dd', .75)
    rim.position.set(7, 13, -17)
    this.scene.add(rim)
  }

  private addRoad() {
    const asphalt = makeAsphaltTexture()
    const roadMaterial = new THREE.MeshStandardMaterial({ map: asphalt, bumpMap: asphalt, bumpScale: .038, roughness: .99, metalness: .02 })
    const grimeTexture = makeGrimeTexture()
    grimeTexture.wrapS = grimeTexture.wrapT = THREE.RepeatWrapping
    this.surfaceTextures.push(grimeTexture)
    roadMaterial.onBeforeCompile = shader => {
      shader.uniforms.grimeMap = { value: grimeTexture }
      shader.fragmentShader = 'uniform sampler2D grimeMap;\n' + shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 1.0 - texture2D(grimeMap, vMapUv / 8.0).a * 0.45;')
    }
    const road = new THREE.Mesh(new THREE.PlaneGeometry(GROUND_SIZE, GROUND_SIZE), roadMaterial)
    road.rotation.x = -Math.PI / 2
    road.name = 'asphalt'
    road.receiveShadow = true
    this.scene.add(road)

    // Four roadside crossings frame the center; diagonal crossings leave the logo clear.
    const paintMask = makePaintMask()
    const paintDepth = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', alphaMap: paintMask, roughness: .9, transparent: true, opacity: .95, depthWrite: false, ...paintDepth })
    for (const side of [-1, 1]) {
      for (let i = -9; i <= 9; i++) {
        this.mark(.72, 10, i * 1.2, side * 17, white)
        this.mark(10, .72, side * 17, i * 1.2, white)
      }
      this.mark(10.7, .28, side * 5.75, side * 24.2, white)
      this.mark(.28, 10.7, side * 24.2, -side * 5.75, white)
      for (const offset of [-.16, .16]) {
        this.mark(.09, 102, offset, side * 77, white)
        this.mark(102, .09, side * 77, offset, white)
      }
      for (const lane of [-7.6, -3.8, 3.8, 7.6]) {
        for (let distance = 29; distance < 124; distance += 9) {
          this.mark(.11, 3.6, lane, side * distance, white)
          this.mark(3.6, .11, side * distance, lane, white)
        }
      }
    }
    for (const angle of [Math.PI / 4, -Math.PI / 4]) {
      for (let step = -10; step <= 10; step++) {
        if (Math.abs(step) < 5) continue
        const distance = step * 1.2
        this.mark(6.2, .7, Math.sin(angle) * distance, Math.cos(angle) * distance, white, .014, angle)
      }
    }
  }

  private addSidewalks() {
    const bricks = makeBrickSidewalkTexture()
    this.surfaceTextures.push(bricks)
    const paving = new THREE.MeshStandardMaterial({ map: bricks, roughness: .95, metalness: 0, side: THREE.DoubleSide })
    const curb = new THREE.MeshStandardMaterial({ color: '#8a8277', roughness: .9 })
    const sidewalk = new THREE.Shape()
    const outer = GROUND_SIZE / (2 * INTERSECTION_SCALE), back = SIDEWALK_OUTER_CORNER, edge = 11.5, corner = SIDEWALK_CORNER
    sidewalk.moveTo(edge, outer)
    sidewalk.lineTo(back, outer)
    sidewalk.lineTo(back, back)
    sidewalk.lineTo(outer, back)
    sidewalk.lineTo(outer, edge)
    sidewalk.lineTo(corner, edge)
    sidewalk.absarc(corner, corner, SIDEWALK_CURB_RADIUS, -Math.PI / 2, -Math.PI, true)
    sidewalk.lineTo(edge, outer)
    const geometry = new THREE.ShapeGeometry(sidewalk, 24)
    geometry.rotateX(-Math.PI / 2)
    geometry.rotateY(-Math.PI / 2)

    const curbPoints: THREE.Vector2[] = [new THREE.Vector2(edge, outer), new THREE.Vector2(edge, corner)]
    for (let step = 1; step <= 12; step++) {
      const angle = Math.PI + Math.PI / 2 * step / 12
      curbPoints.push(new THREE.Vector2(corner + Math.cos(angle) * SIDEWALK_CURB_RADIUS, corner + Math.sin(angle) * SIDEWALK_CURB_RADIUS))
    }
    curbPoints.push(new THREE.Vector2(outer, edge))

    for (let index = 0; index < 4; index++) {
      const quadrant = new THREE.Group()
      quadrant.name = `brick-sidewalk-${index}`
      quadrant.rotation.y = index * Math.PI / 2
      quadrant.scale.setScalar(INTERSECTION_SCALE)
      this.scene.add(quadrant)

      const surface = new THREE.Mesh(geometry, paving)
      surface.position.y = .014
      surface.receiveShadow = true
      quadrant.add(surface)

      for (let i = 1; i < curbPoints.length; i++) {
        const from = curbPoints[i - 1], to = curbPoints[i]
        const rim = new THREE.Mesh(new THREE.BoxGeometry(.12, .035, from.distanceTo(to) + .015), curb)
        rim.position.set((from.x + to.x) / 2, .019, (from.y + to.y) / 2)
        rim.rotation.y = Math.atan2(to.x - from.x, to.y - from.y)
        rim.receiveShadow = true
        quadrant.add(rim)
      }
    }
  }

  private addSignals() {
    const mastMaterial = new THREE.MeshStandardMaterial({ color: '#343b3d', metalness: .55, roughness: .52 })
    const housing = new THREE.MeshStandardMaterial({ color: '#171c1d', metalness: .2, roughness: .65 })
    const rim = new THREE.MeshStandardMaterial({ color: '#52595a', metalness: .4, roughness: .5 })
    const darkGlass = new THREE.MeshStandardMaterial({ color: '#0a1111', roughness: .3 })
    const stopIcon = makePedestrianIcon(false), walkIcon = makePedestrianIcon(true)
    this.surfaceTextures.push(stopIcon, walkIcon)
    const mastHeight = 6.4, footRadius = .43
    // The rounded curb faces the road in the lower-left quadrant of each sidewalk.
    // Move from its diagonal midpoint toward the brick so the whole base stays on the sidewalk.
    const mastAt = SIDEWALK_CORNER - (SIDEWALK_CURB_RADIUS - footRadius - .12) / Math.SQRT2
    const armReach = mastAt - 10.6
    const trafficByAxis = {} as Record<CrossingAxis, TrafficSignal>
    const pedestrianByAxis = {} as Record<CrossingAxis, PedestrianSignal>

    for (const axis of ['x', 'z'] as const) {
      const red = new THREE.MeshStandardMaterial({ color: '#461b19', emissive: '#ff3129', emissiveIntensity: 0, roughness: .3 })
      const amber = new THREE.MeshStandardMaterial({ color: '#4a3214', emissive: '#ffb327', emissiveIntensity: 0, roughness: .3 })
      const green = new THREE.MeshStandardMaterial({ color: '#173b29', emissive: '#3bff78', emissiveIntensity: 0, roughness: .3 })
      const traffic = { axis, red, amber, green }
      trafficByAxis[axis] = traffic
      this.trafficSignals.push(traffic)

      const stop = new THREE.MeshBasicMaterial({ map: stopIcon, color: '#ff4c39', transparent: true, depthWrite: false, toneMapped: false })
      const walk = new THREE.MeshBasicMaterial({ map: walkIcon, color: '#113e2b', transparent: true, depthWrite: false, toneMapped: false })
      const pedestrian = { axis, stop, walk }
      pedestrianByAxis[axis] = pedestrian
      this.pedestrianSignals.push(pedestrian)
    }

    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const axis: CrossingAxis = sx === sz ? 'x' : 'z'
      const signal = new THREE.Group()
      signal.name = `shared-signal-mast-${sx}-${sz}`
      signal.position.set(sx * mastAt * INTERSECTION_SCALE, 0, sz * mastAt * INTERSECTION_SCALE)
      signal.scale.setScalar(INTERSECTION_SCALE)
      this.scene.add(signal)

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(.34, footRadius, .36, 16), mastMaterial)
      foot.position.y = .18
      signal.add(foot)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.2, .26, mastHeight, 16), mastMaterial)
      pole.position.y = mastHeight / 2
      pole.castShadow = true
      signal.add(pole)
      const elbow = new THREE.Mesh(new THREE.SphereGeometry(.2, 16, 12), mastMaterial)
      elbow.position.y = mastHeight
      signal.add(elbow)

      // Alternate arms by corner so adjacent masts never cross above the intersection.
      const armX = axis === 'z' ? -sx : 0
      const armZ = axis === 'x' ? -sz : 0
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(.16, .19, armReach, 12), mastMaterial)
      arm.position.set(armX * armReach / 2, mastHeight, armZ * armReach / 2)
      if (axis === 'x') arm.rotation.x = Math.PI / 2
      else arm.rotation.z = Math.PI / 2
      arm.castShadow = true
      signal.add(arm)
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .32, 12), mastMaterial)
      hanger.position.set(armX * armReach, mastHeight - .16, armZ * armReach)
      signal.add(hanger)

      const vehicleHead = new THREE.Group()
      vehicleHead.name = `vehicle-signal-head-${axis}`
      vehicleHead.position.set(armX * armReach, 5.7, armZ * armReach)
      // Face the lane approaching this side of the intersection.
      vehicleHead.rotation.y = axis === 'x' ? sx * Math.PI / 2 : sz === 1 ? 0 : Math.PI
      signal.add(vehicleHead)
      const vehicleCase = new THREE.Mesh(new THREE.BoxGeometry(2.5, .85, .42), housing)
      vehicleCase.castShadow = true
      vehicleHead.add(vehicleCase)
      const traffic = trafficByAxis[axis]
      for (const [offset, lens] of [[-.75, traffic.red], [0, traffic.amber], [.75, traffic.green]] as const) {
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(.28, .045, 8, 24), rim)
        bezel.position.set(offset, 0, .24)
        vehicleHead.add(bezel)
        const light = new THREE.Mesh(new THREE.SphereGeometry(.245, 20, 12), lens)
        light.scale.z = .23
        light.position.set(offset, 0, .245)
        vehicleHead.add(light)
      }

      const pedestrianMount = new THREE.Group()
      pedestrianMount.position.y = 3
      signal.add(pedestrianMount)
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(2.35, .09, .12), mastMaterial)
      bracket.position.z = -.12
      pedestrianMount.add(bracket)
      for (const [walkAxis, offset] of [['x', -.62], ['z', .62]] as const) {
        const pedestrian = pedestrianByAxis[walkAxis]
        const head = new THREE.Group()
        head.name = `pedestrian-signal-head-${walkAxis}`
        head.position.x = offset
        // Each crossing display faces people arriving from its sidewalk end.
        head.rotation.y = walkAxis === 'x' ? sx * Math.PI / 2 : sz === 1 ? 0 : Math.PI
        pedestrianMount.add(head)
        const caseMesh = new THREE.Mesh(new THREE.BoxGeometry(.96, 1.65, .3), housing)
        caseMesh.castShadow = true
        head.add(caseMesh)
        for (const [height, icon] of [[.4, pedestrian.stop], [-.4, pedestrian.walk]] as const) {
          const pane = new THREE.Mesh(new THREE.BoxGeometry(.76, .68, .025), darkGlass)
          pane.position.set(0, height, .165)
          head.add(pane)
          const symbol = new THREE.Mesh(new THREE.PlaneGeometry(.59, .58), icon)
          symbol.position.set(0, height, .182)
          head.add(symbol)
        }
      }
    }
    this.updateTrafficSignals(SCENE_TRAFFIC_OFFSET_SECONDS)
    this.updatePedestrianSignals(SCENE_TRAFFIC_OFFSET_SECONDS)
  }

  private updateTrafficSignals(seconds: number) {
    const state = signalState(seconds)
    const clearingAxis: CrossingAxis = state.window % 2 === 0 ? 'x' : 'z'
    for (const signal of this.trafficSignals) {
      const green = state.vehicleGreenAxis === signal.axis
      const amber = state.vehicleGreenAxis === null && state.phaseSeconds < 29 && clearingAxis === signal.axis
      signal.red.color.set(green || amber ? '#461b19' : '#f14a37')
      signal.red.emissiveIntensity = green || amber ? 0 : 2.3
      signal.amber.color.set(amber ? '#ffd064' : '#4a3214')
      signal.amber.emissiveIntensity = amber ? 2.2 : 0
      signal.green.color.set(green ? '#62ed91' : '#173b29')
      signal.green.emissiveIntensity = green ? 2.3 : 0
    }
  }

  private updatePedestrianSignals(seconds: number) {
    const greenAxis = signalState(seconds).pedestrianGreenAxis
    for (const signal of this.pedestrianSignals) {
      const walk = greenAxis === signal.axis
      signal.stop.color.set(walk ? '#4b1a16' : '#ff4c39')
      signal.walk.color.set(walk ? '#4cff80' : '#113e2b')
    }
  }

  private addLogo() {
    const shape = new THREE.Shape()
    pathFromPoints(contours.outer as Point[], shape)
    for (const holePoints of contours.holes) {
      const hole = new THREE.Path()
      pathFromPoints(holePoints as Point[], hole)
      shape.holes.push(hole)
    }
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: .022, steps: 1, bevelEnabled: true, bevelThickness: .0022, bevelSize: .0025, bevelSegments: 3, curveSegments: 1 })
    geometry.translate(0, 0, -.011)
    const smoothGeometry = toCreasedNormals(geometry, Math.PI / 3)
    const textures = makeMetalTextures()
    const material = new THREE.MeshPhysicalMaterial({ color: '#eef2f5', map: textures.map, roughness: .37, roughnessMap: textures.roughnessMap, bumpMap: textures.roughnessMap, bumpScale: .006, metalness: .96, clearcoat: .18, clearcoatRoughness: .15, envMapIntensity: 2.6 })
    const logo = new THREE.Mesh(smoothGeometry, material)
    logo.name = 'logo'
    logo.scale.setScalar(LOGO_HEIGHT)
    logo.rotation.y = Math.atan2(this.camera.position.x, this.camera.position.z) - .18
    logo.position.y = .0025 * LOGO_HEIGHT + .01
    logo.castShadow = true
    logo.receiveShadow = true
    this.scene.add(logo)

    // Both lower legs are supported where the extruded metal meets the asphalt.
    const foot = new THREE.MeshStandardMaterial({ color: '#161b20', metalness: .86, roughness: .36 })
    for (const side of [-1, 1]) {
      const low = contours.outer.filter(([x]) => Math.sign(x) === side).reduce((a, b) => a[1] < b[1] ? a : b)
      const height = low[1] * LOGO_HEIGHT + .01
      const base = new THREE.Mesh(new THREE.BoxGeometry(.36, height, .3), foot)
      const point = new THREE.Vector3(low[0] * LOGO_HEIGHT, height / 2, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), logo.rotation.y)
      base.rotation.y = logo.rotation.y
      base.position.copy(point)
      base.castShadow = true
      base.receiveShadow = true
      this.scene.add(base)
    }
  }

  private mark(w: number, d: number, x: number, z: number, material: THREE.Material, y = .012, angle = 0) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * INTERSECTION_SCALE, d * INTERSECTION_SCALE), material)
    mesh.rotation.set(-Math.PI / 2, angle, 0, 'YXZ')
    mesh.position.set(x * INTERSECTION_SCALE, y, z * INTERSECTION_SCALE)
    mesh.receiveShadow = true
    this.scene.add(mesh)
  }

  private resize() {
    const width = this.stage.clientWidth, height = this.stage.clientHeight
    if (!width || !height) return
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.fov = CAMERA_FOV
    this.camera.position.copy(CAMERA_POSITION)
    this.camera.lookAt(CAMERA_TARGET)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    this.render()
  }

  private render = () => {
    if (this.pedestrians) return
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(() => this.renderer.render(this.scene, this.camera))
  }

  private startAnimation() {
    cancelAnimationFrame(this.frame)
    let previous = performance.now()
    const cycleStart = previous
    const tick = (now: number) => {
      if (this.disposed) return
      const seconds = (now - cycleStart) / 1000
      const trafficSeconds = seconds + SCENE_TRAFFIC_OFFSET_SECONDS
      this.updateTrafficSignals(trafficSeconds)
      this.updatePedestrianSignals(trafficSeconds)
      this.cars.update(Math.min((now - previous) / 1000, .05), trafficSeconds)
      this.pedestrians?.update(Math.min((now - previous) / 1000, .05), trafficSeconds)
      previous = now
      this.renderer.render(this.scene, this.camera)
      this.frame = requestAnimationFrame(tick)
    }
    this.frame = requestAnimationFrame(tick)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.scene.traverse(object => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach(material => {
          for (const value of Object.values(material)) if (value instanceof THREE.Texture) value.dispose()
          material.dispose()
        })
      }
    })
    this.scene.environment?.dispose()
    this.surfaceTextures.forEach(texture => texture.dispose())
    this.renderer.dispose()
  }
}
