import { framedView, type GraphicFrame } from './graphic-focus'
import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import contours from '../assets/logo-contours.json'
import { CAMERA_FOV, CAMERA_POSITION, CAMERA_TARGET, ROAD_HALF } from './urban'
import { SIDEWALK_OUTER_EDGE } from './routes'
import { GROUND_SIZE } from './street-blocks'
import { createOuterBuildings } from './buildings'
import { createCornerGiftShop } from './gift-shop'
import type { PaperPosterHover } from './paper-poster-hover'
import { ProjectedLogoShadow, placeSunForShadowTip, sampleDaylight } from './sun-interaction'
import { PedestrianEnsemble } from './pedestrians'
import { CarEnsemble, createParkedSedan } from './cars'
import { CROSSWALK_CENTER_DISTANCE, CROSSWALK_DEPTH } from './crossing'
import { createParkedTruck } from './parked-truck'
import { createManholeCover } from './manhole-cover'
import { PARKING_BOUNDARIES, TRUCK_PARKING, TRUCK_PARKING_END } from './truck-parking'
import { SCENE_TRAFFIC_OFFSET_SECONDS, signalState, type CrossingAxis } from './traffic'

type Point = [number, number]
type FocusTarget = { subject: 'truck' | 'manhole' | 'posters' | 'storefront' | 'graffiti'; frame: GraphicFrame; destination?: 'music' | 'social' | 'shopProduct' }
type CameraView = ReturnType<typeof framedView>
type TrafficSignal = { axis: CrossingAxis; red: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial }
type PedestrianSignal = { axis: CrossingAxis; stop: THREE.MeshBasicMaterial; walk: THREE.MeshBasicMaterial }
const LOGO_HEIGHT = 12.8
const LOGO_GROUND_CLEARANCE = .65
const LOGO_FLOAT_AMPLITUDE = .22
const LOGO_FLOAT_PERIOD = 3.8
const INTERSECTION_SCALE = 1.45
const SIDEWALK_CORNER = 15.5
const SIDEWALK_CURB_RADIUS = 4
// Keep the original three-lot block depth when moving the frontage toward the road.
const BUILDING_BLOCK_DEPTH = GROUND_SIZE / 2 - 21.5 * INTERSECTION_SCALE
const SIDEWALK_CURB_HEIGHT = .035
const SIDEWALK_CURB_Y = .019
const PARKING_CENTER_Z = -(TRUCK_PARKING.roadLine + TRUCK_PARKING.curbLine) / 2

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
    const value = 68 + grain * .65
    image.data[i] = value + 5
    image.data[i + 1] = value + 1
    image.data[i + 2] = value - 6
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
  ctx.fillStyle = '#68645b'
  ctx.fillRect(0, 0, 512, 512)

  const brickWidth = 128, brickHeight = 64, joint = 5
  const colors = ['#999286', '#a19a8e', '#656563', '#9e9387', '#575856', '#a0998b']
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 5; col++) {
      const x = col * brickWidth + (row % 2) * brickWidth / 2
      const y = row * brickHeight
      ctx.fillStyle = colors[Math.floor(random() * colors.length)]
      ctx.fillRect(x + joint / 2, y + joint / 2, brickWidth - joint, brickHeight - joint)
      ctx.fillStyle = 'rgba(226,219,198,.10)'
      ctx.fillRect(x + joint / 2 + 2, y + joint / 2 + 2, brickWidth - joint - 4, 2)
      ctx.fillStyle = 'rgba(55,50,40,.14)'
      ctx.fillRect(x + joint / 2 + 2, y + brickHeight - joint / 2 - 4, brickWidth - joint - 4, 2)
      for (let grain = 0; grain < 18; grain++) {
        ctx.fillStyle = random() < .5 ? 'rgba(59,53,44,.12)' : 'rgba(221,214,193,.10)'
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
    const gray = Math.floor(72 + random() * 124)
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

function createLogoShape() {
  const shape = new THREE.Shape()
  pathFromPoints(contours.outer as Point[], shape)
  for (const holePoints of contours.holes) {
    const hole = new THREE.Path()
    pathFromPoints(holePoints as Point[], hole)
    shape.holes.push(hole)
  }
  return shape
}

export class IntersectionScene {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, .1, 320)
  private readonly overviewCamera: THREE.PerspectiveCamera
  private resizeObserver: ResizeObserver
  private frame = 0
  private stage: HTMLElement
  private disposed = false
  private surfaceTextures: THREE.Texture[] = []
  private trafficSignals: TrafficSignal[] = []
  private pedestrianSignals: PedestrianSignal[] = []
  private pedestrians?: PedestrianEnsemble
  private cars: CarEnsemble
  private skyLight!: THREE.HemisphereLight
  private sunLight!: THREE.DirectionalLight
  private rimLight!: THREE.DirectionalLight
  private readonly logo: THREE.Mesh
  private readonly logoRestY: number
  private readonly logoShadow: ProjectedLogoShadow
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  private readonly parkedTruck: ReturnType<typeof createParkedTruck>
  private readonly giftShop: ReturnType<typeof createCornerGiftShop>
  private readonly posterHover?: PaperPosterHover
  private manholeCover?: ReturnType<typeof createManholeCover>
  private lastPointer?: PointerEvent
  private focus?: FocusTarget
  private readonly overview = {
    center: CAMERA_TARGET, distance: CAMERA_POSITION.distanceTo(CAMERA_TARGET), fov: CAMERA_FOV, near: .1,
    rotation: new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().lookAt(CAMERA_POSITION, CAMERA_TARGET, new THREE.Vector3(0, 1, 0))),
  }
  private viewCenter = CAMERA_TARGET.clone()
  private daylightExposure = 1.42
  private transition?: { start: number; from: CameraView; fromExposure: number }
  private previewOpen = false
  private targetPointer = new THREE.Vector2()
  private smoothedPointer = new THREE.Vector2()
  private pointerNdc = new THREE.Vector2()
  private pointerRaycaster = new THREE.Raycaster()
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0))
  private groundCursor = new THREE.Vector3()
  private sunPosition = new THREE.Vector3()
  readonly ready: Promise<void>

  private setPointerNdc(clientX: number, clientY: number) {
    const bounds = this.stage.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return false
    this.pointerNdc.set(2 * (clientX - bounds.left) / bounds.width - 1, 1 - 2 * (clientY - bounds.top) / bounds.height)
    return true
  }

  private setClickRay(clientX: number, clientY: number) {
    if (this.disposed || !this.setPointerNdc(clientX, clientY)) return false
    const { x, y } = this.pointerNdc
    if (Math.abs(x) > 1 || Math.abs(y) > 1) return false
    this.pointerRaycaster.setFromCamera(this.pointerNdc, this.camera)
    return true
  }

  private truckHit() {
    return this.pointerRaycaster.intersectObject(this.parkedTruck.hitTarget)[0]
  }

  private onPointerMove = (event: PointerEvent) => {
    this.lastPointer = event
    if (this.previewOpen || this.transition) return
    if (!this.setPointerNdc(event.clientX, event.clientY)) {
      this.onPointerLeave()
      return
    }
    const { x, y } = this.pointerNdc
    if (!this.focus) this.targetPointer.set(THREE.MathUtils.clamp(x, -1, 1), THREE.MathUtils.clamp(-y, -1, 1))
    if (event.pointerType === 'touch' || event.target !== this.renderer.domElement ||
      Math.abs(x) > 1 || Math.abs(y) > 1) {
      this.onPointerLeave()
      return
    }
    this.pointerRaycaster.setFromCamera(this.pointerNdc, this.camera)
    const subject = this.focus?.subject
    const overTruck = (!subject || subject === 'truck') && !!this.truckHit()
    const overPoster = !subject && this.posterHover?.pointAt(this.pointerRaycaster)
    const overManhole = (!subject || subject === 'manhole') && this.manholeCover?.pointAt(this.pointerRaycaster)
    this.parkedTruck.setLightsOn(overTruck, overTruck && !subject)
    const canHoverShop = (!subject || subject === 'storefront') && !(overTruck || overPoster || overManhole)
    const overShop = canHoverShop && this.giftShop.pointAt(this.pointerRaycaster.ray)
    if (!canHoverShop) this.giftShop.setHovered(false)
    const clickable = this.focus ? this.focus.destination && (overTruck || overManhole || overShop === 'storefront') : overTruck || overPoster || overManhole || overShop
    this.stage.classList.toggle('over-graphic', !!clickable)
    this.render()
  }
  private onPointerLeave = () => {
    this.parkedTruck.setLightsOn(false)
    this.giftShop.setHovered(false)
    this.posterHover?.clear()
    this.manholeCover?.clear()
    this.stage.classList.remove('over-graphic')
    this.render()
  }
  private onWindowBlur = () => {
    this.lastPointer = undefined
    if (!this.focus && !this.transition) this.targetPointer.set(0, 0)
    this.onPointerLeave()
  }

  constructor(canvas: HTMLCanvasElement, stage: HTMLElement) {
    this.stage = stage
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = this.daylightExposure
    this.scene.background = new THREE.Color('#aba99c')
    this.scene.fog = new THREE.FogExp2('#aba99c', .0019)
    this.scene.environment = makeEnvironment(this.renderer)
    this.camera.position.copy(CAMERA_POSITION)
    this.camera.lookAt(CAMERA_TARGET)
    this.camera.aspect = Math.max(1, stage.clientWidth) / Math.max(1, stage.clientHeight)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()

    this.overviewCamera = this.camera.clone()
    this.addLights()
    this.addRoad()
    const logoShape = createLogoShape()
    this.addSidewalks(logoShape)
    this.parkedTruck = createParkedTruck()
    this.parkVehicle(this.parkedTruck.group, TRUCK_PARKING.truckStall, TRUCK_PARKING.truckScale)
    this.parkedTruck.group.updateWorldMatrix(true, true)
    const posterLoader = new THREE.TextureLoader()
    const [wallPoster, tourPoster] = ['no-party-wall-poster-aged.webp', 'asia-tour-wall-poster-aged.webp'].map(file => {
      const texture = posterLoader.load(`${import.meta.env.BASE_URL}posters/${file}`)
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
      return texture
    })
    const shopSign = posterLoader.load(`${import.meta.env.BASE_URL}textures/caodong-gift-shop.jpg`)
    const standingSign = posterLoader.load(`${import.meta.env.BASE_URL}textures/caodong-standing-sign.jpg`)
    const shopGraffiti = posterLoader.load(`${import.meta.env.BASE_URL}textures/caodong-shop-graffiti.png`)
    const shopPosters = posterLoader.load(`${import.meta.env.BASE_URL}textures/graffiti-wall-posters.webp`)
    const paperRelief = posterLoader.load(`${import.meta.env.BASE_URL}textures/graffiti-wall-paper-relief.webp`)
    paperRelief.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    for (const texture of [shopSign, standingSign, shopGraffiti, shopPosters]) {
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    }
    this.surfaceTextures.push(shopGraffiti)
    const buildingEdge = SIDEWALK_OUTER_EDGE * INTERSECTION_SCALE
    this.giftShop = createCornerGiftShop(buildingEdge, shopSign, standingSign, this.parkedTruck.group.scale.x,
      shopGraffiti, { print: shopPosters, relief: paperRelief })
    this.scene.add(this.giftShop)
    const outerBuildings = createOuterBuildings(
      buildingEdge, buildingEdge + BUILDING_BLOCK_DEPTH, wallPoster, tourPoster, this.parkedTruck.group.scale.x,
    )
    this.posterHover = outerBuildings.posterHover
    this.scene.add(outerBuildings)
    this.logo = this.createLogo(logoShape)
    this.logoRestY = this.logo.position.y
    this.logoShadow = new ProjectedLogoShadow(logoShape, this.logo)
    this.logoShadow.receiveOn(this.scene)
    this.scene.add(this.logo)
    this.addSignals()
    const paintRoom = new RoomEnvironment()
    const paintPmrem = new THREE.PMREMGenerator(this.renderer)
    const paintEnvironment = paintPmrem.fromScene(paintRoom, .08).texture
    paintRoom.dispose()
    paintPmrem.dispose()
    const parkedCar = createParkedSedan(paintEnvironment)
    this.parkVehicle(parkedCar, TRUCK_PARKING.sedanStall, 1.3)
    this.logoShadow.receiveOn(parkedCar)
    this.cars = new CarEnsemble(this.overviewCamera, paintEnvironment, INTERSECTION_SCALE)
    this.logoShadow.receiveOn(this.cars.group)
    this.scene.add(this.cars.group)
    this.applyDaylight(0)
    window.addEventListener('pointermove', this.onPointerMove, { passive: true })
    window.addEventListener('blur', this.onWindowBlur)
    stage.addEventListener('pointerleave', this.onPointerLeave)
    this.ready = Promise.all([this.loadSurfaceAssets(), this.loadPedestrians()]).then(() => {})
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(stage)
    this.resize()
    this.render()
  }

  private targetAtRay(): FocusTarget | undefined {
    if (this.truckHit()) return { subject: 'truck', frame: this.parkedTruck.frame(), destination: 'music' }
    if (this.manholeCover?.hitsLid(this.pointerRaycaster.ray)) {
      return { subject: 'manhole', frame: this.manholeCover.frame(), destination: 'social' }
    }
    const poster = this.posterHover?.frameAt(this.pointerRaycaster)
    if (poster) return { subject: 'posters', frame: poster }
    const shop = this.giftShop.graphicAt(this.pointerRaycaster.ray)
    if (shop) return { subject: shop, frame: this.giftShop.frameFor(shop), destination: shop === 'storefront' ? 'shopProduct' : undefined }
  }

  private hitsDestination() {
    if (this.focus?.destination === 'music') return !!this.truckHit()
    if (this.focus?.destination === 'social') return !!this.manholeCover?.hitsLid(this.pointerRaycaster.ray)
    if (this.focus?.destination === 'shopProduct') return this.giftShop.graphicAt(this.pointerRaycaster.ray) === 'storefront'
    return false
  }

  clickGraphic(clientX: number, clientY: number) {
    if (this.previewOpen || this.transition || !this.setClickRay(clientX, clientY)) return
    if (this.focus) return this.hitsDestination() ? this.focus.destination : undefined
    const target = this.targetAtRay()
    if (!target) return
    this.focus = target
    this.logoShadow.hide()
    this.startCameraMove()
    return { subject: target.subject }
  }

  leaveFocus() {
    if (!this.focus) return
    const subject = this.focus.subject
    this.focus = undefined
    this.startCameraMove()
    return subject
  }

  private startCameraMove() {
    const subject = this.focus?.subject
    this.posterHover?.restore()
    this.manholeCover?.setGlowEnabled(!subject)
    this.giftShop.setFocused(subject === 'storefront')
    this.onPointerLeave()
    this.transition = { start: performance.now(), fromExposure: this.renderer.toneMappingExposure, from: {
      center: this.viewCenter.clone(), rotation: this.camera.quaternion.clone(),
      distance: this.camera.position.distanceTo(this.viewCenter), fov: this.camera.fov, near: this.camera.near,
    } }
    this.updateCrop()
    this.updateCamera(performance.now())
  }

  private updateCrop() {
    const frame = this.focus?.frame
    const aspect = this.camera.aspect
    const cropAspect = frame?.cropToBounds ? frame.width / frame.height : aspect
    const x = this.focus?.subject === 'storefront' ? 0 : 50 * Math.max(0, 1 - cropAspect / aspect)
    const y = 50 * Math.max(0, 1 - aspect / cropAspect)
    this.renderer.domElement.style.clipPath = `inset(${y}% ${x}%)`
  }

  private updateCamera(now: number) {
    const to = this.focus ? framedView(this.focus.frame, this.camera.aspect) : this.overview
    const move = this.transition
    const progress = move && !this.reducedMotion.matches
      ? THREE.MathUtils.clamp((now - move.start) / 850, 0, 1) : 1
    const t = THREE.MathUtils.smootherstep(progress, 0, 1)
    const exposure = this.daylightExposure * (this.focus?.subject === 'truck' ? 1.12 : 1)
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(move?.fromExposure ?? exposure, exposure, t)
    const from = move?.from ?? to
    this.viewCenter.lerpVectors(from.center, to.center, t)
    this.camera.quaternion.slerpQuaternions(from.rotation, to.rotation, t)
    const distance = from.distance * (to.distance / from.distance) ** t
    this.camera.position.set(0, 0, distance).applyQuaternion(this.camera.quaternion).add(this.viewCenter)
    this.camera.near = THREE.MathUtils.lerp(from.near, to.near, t)
    this.camera.fov = THREE.MathUtils.lerp(from.fov, to.fov, t)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    if (move && progress === 1) {
      this.transition = undefined
      const pointer = this.lastPointer
      if (pointer && document.elementFromPoint(pointer.clientX, pointer.clientY) === this.renderer.domElement) {
        this.onPointerMove(pointer)
      }
    }
  }

  setPreviewOpen(open: boolean) {
    this.previewOpen = open
    if (open) this.onPointerLeave()
  }

  private parkVehicle(vehicle: THREE.Group, stall: number, scale = 1) {
    const stallCenter = (PARKING_BOUNDARIES[stall] + PARKING_BOUNDARIES[stall + 1]) / 2
    vehicle.scale.setScalar(INTERSECTION_SCALE * scale)
    vehicle.position.set(stallCenter * INTERSECTION_SCALE, 0, PARKING_CENTER_Z * INTERSECTION_SCALE)
    vehicle.rotation.y = -Math.PI / 2
    this.scene.add(vehicle)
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
    road.material.normalScale.set(.32, .32)
    road.material.roughnessMap = roughness
    road.material.roughness = .98
    // Balance the red aggregate in the photographed asphalt to a weathered grey-brown.
    road.material.color.set('#daf4ed')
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
    this.skyLight = new THREE.HemisphereLight('#e9f2ff', '#8b8072', 1.1)
    this.scene.add(this.skyLight)
    this.sunLight = new THREE.DirectionalLight('#ffe0ad', 3.1)
    this.sunLight.target.position.set(0, 0, 0)
    this.scene.add(this.sunLight.target, this.sunLight)
    this.rimLight = new THREE.DirectionalLight('#bfd2dd', .45)
    this.rimLight.position.set(7, 13, -17)
    this.scene.add(this.rimLight)
  }

  private applyDaylight(deltaSeconds: number) {
    if (!this.previewOpen) {
      const blend = deltaSeconds === 0 ? 1 : 1 - Math.exp(-deltaSeconds * 4.5)
      this.smoothedPointer.lerp(this.targetPointer, blend)
    }
    const lighting = sampleDaylight(this.smoothedPointer.x, this.smoothedPointer.y)

    // Keep the original daylight controls while the viewing camera moves in close.
    this.pointerNdc.set(this.targetPointer.x, -this.targetPointer.y)
    this.pointerRaycaster.setFromCamera(this.pointerNdc, this.overviewCamera)
    if (!this.pointerRaycaster.ray.intersectPlane(this.groundPlane, this.groundCursor)) this.groundCursor.set(0, 0, 0)
    placeSunForShadowTip(this.logoShadow.apex, this.groundCursor, this.sunPosition)
    this.sunLight.position.copy(this.sunPosition)
    this.sunLight.color.copy(lighting.sun)
    this.sunLight.intensity = lighting.sunIntensity
    this.skyLight.color.copy(lighting.sky)
    this.skyLight.groundColor.copy(lighting.ground)
    this.skyLight.intensity = lighting.skyIntensity
    this.rimLight.color.copy(lighting.rim)
    this.rimLight.intensity = lighting.rimIntensity
    const background = this.scene.background as THREE.Color
    background.copy(lighting.background)
    if (this.scene.fog) this.scene.fog.color.copy(lighting.background)
    this.scene.environmentIntensity = lighting.environmentIntensity
    this.daylightExposure = lighting.exposure
    this.renderer.toneMappingExposure = this.daylightExposure
    this.logoShadow.update(this.sunPosition, this.groundCursor, lighting.shadowOpacity, lighting.penumbra)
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

    const paintMask = makePaintMask()
    const paintDepth = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
    const white = new THREE.MeshStandardMaterial({ color: '#ebe7d9', alphaMap: paintMask, roughness: .9, transparent: true, opacity: .95, depthWrite: false, ...paintDepth })
    for (const side of [-1, 1]) {
      const axis = side * CROSSWALK_CENTER_DISTANCE
      for (let i = -9; i <= 9; i++) {
        this.mark(.72, CROSSWALK_DEPTH, i * 1.2, axis, white)
        this.mark(CROSSWALK_DEPTH, .72, axis, i * 1.2, white)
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
    const diagonalWidth = 6.2
    const stripeSpacing = 1.2
    const stripeDepth = .7
    // The innermost stripe ends where it meets the perpendicular crossing at both corners.
    const meetingDistance = diagonalWidth / 2
    const firstStripe = Math.ceil(meetingDistance / stripeSpacing)
    for (const angle of [Math.PI / 4, -Math.PI / 4]) {
      for (let step = -10; step <= 10; step++) {
        const stripe = Math.abs(step)
        if (stripe < firstStripe) continue
        const outerEdge = stripe * stripeSpacing + stripeDepth / 2
        const innerEdge = stripe === firstStripe ? meetingDistance : outerEdge - stripeDepth
        const distance = Math.sign(step) * (innerEdge + outerEdge) / 2
        this.mark(diagonalWidth, outerEdge - innerEdge, Math.sin(angle) * distance, Math.cos(angle) * distance, white, .014, angle)
      }
    }

    const { firstBoundary, roadLine, curbLine } = TRUCK_PARKING
    const lineWidth = .115
    const length = TRUCK_PARKING_END - firstBoundary + lineWidth
    const center = (firstBoundary + TRUCK_PARKING_END) / 2
    this.mark(length, lineWidth, center, -roadLine, white)
    this.mark(length, lineWidth, center, -curbLine, white)
    for (const boundary of PARKING_BOUNDARIES) {
      this.mark(lineWidth, curbLine - roadLine - lineWidth, boundary, PARKING_CENTER_Z, white)
    }
  }

  private addSidewalks(logoShape: THREE.Shape) {
    const bricks = makeBrickSidewalkTexture()
    this.surfaceTextures.push(bricks)
    const paving = new THREE.MeshStandardMaterial({ map: bricks, roughness: .95, metalness: 0, side: THREE.DoubleSide })
    const curb = new THREE.MeshStandardMaterial({ color: '#8e897d', roughness: .9 })
    const outer = GROUND_SIZE / (2 * INTERSECTION_SCALE), back = SIDEWALK_OUTER_EDGE, edge = ROAD_HALF, corner = SIDEWALK_CORNER
    const parkingCurb = [
      new THREE.Vector2(edge, TRUCK_PARKING_END + TRUCK_PARKING.taper),
      new THREE.Vector2(TRUCK_PARKING.sidewalkEdge, TRUCK_PARKING_END),
      new THREE.Vector2(TRUCK_PARKING.sidewalkEdge, TRUCK_PARKING.firstBoundary),
      new THREE.Vector2(edge, TRUCK_PARKING.firstBoundary - TRUCK_PARKING.taper),
    ]
    function pavingGeometry(bay: readonly THREE.Vector2[]) {
      const sidewalk = new THREE.Shape()
      sidewalk.moveTo(edge, outer)
      sidewalk.lineTo(back, outer)
      sidewalk.lineTo(back, back)
      sidewalk.lineTo(outer, back)
      sidewalk.lineTo(outer, edge)
      // Shape coordinates map to local z and x when the paving lies flat.
      for (const point of bay) sidewalk.lineTo(point.y, point.x)
      sidewalk.lineTo(corner, edge)
      sidewalk.absarc(corner, corner, SIDEWALK_CURB_RADIUS, -Math.PI / 2, -Math.PI, true)
      sidewalk.closePath()
      return new THREE.ShapeGeometry(sidewalk, 24).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2)
    }
    const geometry = pavingGeometry([])
    const parkingGeometry = pavingGeometry(parkingCurb)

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

      const hasTruckBay = index === 1
      const surface = new THREE.Mesh(hasTruckBay ? parkingGeometry : geometry, paving)
      surface.position.y = .014
      surface.receiveShadow = true
      quadrant.add(surface)

      if (index === 0) {
        this.manholeCover = createManholeCover(logoShape, rng(20381), TRUCK_PARKING.truckScale)
        const { group: cover } = this.manholeCover
        cover.position.set(edge + 2.6, surface.position.y, CROSSWALK_CENTER_DISTANCE)
        cover.rotation.y = Math.atan2(CAMERA_POSITION.x, CAMERA_POSITION.z) - quadrant.rotation.y
        quadrant.add(cover)
      }

      const points = hasTruckBay ? [curbPoints[0], ...parkingCurb, ...curbPoints.slice(1)] : curbPoints
      for (let i = 1; i < points.length; i++) {
        const from = points[i - 1], to = points[i]
        const rim = new THREE.Mesh(new THREE.BoxGeometry(.12, SIDEWALK_CURB_HEIGHT, from.distanceTo(to) + .015), curb)
        rim.position.set((from.x + to.x) / 2, SIDEWALK_CURB_Y, (from.y + to.y) / 2)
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
      const red = !green && !amber
      signal.red.color.set(red ? '#f14a37' : '#461b19')
      signal.red.emissiveIntensity = red ? 2.3 : 0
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

  private createLogo(shape: THREE.Shape) {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: .022, steps: 1, bevelEnabled: true, bevelThickness: .0022, bevelSize: .0025, bevelSegments: 3, curveSegments: 1 })
    geometry.translate(0, 0, -.011)
    const smoothGeometry = toCreasedNormals(geometry, Math.PI / 3)
    const textures = makeMetalTextures()
    const material = new THREE.MeshPhysicalMaterial({ color: '#eef2f5', map: textures.map, roughness: .42, roughnessMap: textures.roughnessMap, bumpMap: textures.roughnessMap, bumpScale: .006, metalness: .96, clearcoat: .18, clearcoatRoughness: .15, envMapIntensity: 2.05 })
    const logo = new THREE.Mesh(smoothGeometry, material)
    logo.name = 'logo'
    logo.scale.setScalar(LOGO_HEIGHT)
    logo.rotation.y = Math.atan2(this.camera.position.x, this.camera.position.z) - .18
    smoothGeometry.computeBoundingBox()
    logo.position.y = LOGO_GROUND_CLEARANCE - smoothGeometry.boundingBox!.min.y * logo.scale.y
    logo.castShadow = true
    logo.receiveShadow = true
    return logo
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
    this.overviewCamera.aspect = this.camera.aspect
    this.overviewCamera.updateProjectionMatrix()
    this.updateCrop()
    this.updateCamera(performance.now())
    this.render()
  }

  private render = () => {
    if (this.pedestrians) return
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(() => this.renderFrame())
  }

  private renderFrame() {
    this.parkedTruck.outline.update(this.renderer, this.camera)
    this.renderer.render(this.scene, this.camera)
  }

  private startAnimation() {
    cancelAnimationFrame(this.frame)
    let previous = performance.now()
    let seconds = 0
    const tick = (now: number) => {
      if (this.disposed) return
      const elapsed = (now - previous) / 1000
      if (this.transition) this.updateCamera(now)
      const overviewActive = !this.focus && !this.transition
      if (this.pedestrians) this.pedestrians.group.visible = overviewActive
      seconds += elapsed
      const lift = this.reducedMotion.matches ? 0 : LOGO_FLOAT_AMPLITUDE * Math.sin(2 * Math.PI * seconds / LOGO_FLOAT_PERIOD)
      this.logo.position.y = this.logoRestY + lift
      const trafficSeconds = seconds + SCENE_TRAFFIC_OFFSET_SECONDS
      const delta = Math.min(elapsed, .05)
      this.updateTrafficSignals(trafficSeconds)
      this.updatePedestrianSignals(trafficSeconds)
      if (overviewActive) {
        this.logoShadow.syncPose(this.logo)
        this.applyDaylight(delta)
      }
      this.cars.update(delta, trafficSeconds)
      this.pedestrians?.update(delta, trafficSeconds)
      this.posterHover?.update(seconds, elapsed)
      this.manholeCover?.update(elapsed)
      this.giftShop.updateBeadCurtain(seconds, delta)
      previous = now
      this.renderFrame()
      this.frame = requestAnimationFrame(tick)
    }
    this.frame = requestAnimationFrame(tick)
  }

  dispose() {
    this.disposed = true
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('blur', this.onWindowBlur)
    this.stage.removeEventListener('pointerleave', this.onPointerLeave)
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.parkedTruck.outline.dispose()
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
    this.logoShadow.dispose()
    this.renderer.dispose()
  }
}
