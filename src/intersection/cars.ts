import { createVehicleContactShadow } from './vehicle-contact-shadow.ts'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { advanceVehicleLane, routePosition, VEHICLE_ROUTE_END, VEHICLE_STOP, type VehicleMotion } from './vehicle-motion.ts'
import type { CrossingAxis } from './traffic.ts'

type Style = 'sedan' | 'suv' | 'jeep'
type Car = VehicleMotion & { mesh: THREE.Group; wheels: THREE.Mesh[]; lane: Lane }
type Lane = { axis: CrossingAxis; sign: 1 | -1; offset: number; cars: Car[] }
type ExitingCar = { mesh: THREE.Group; lane: Lane; distance: number; speed: number; wheels: THREE.Mesh[] }

const PAINT_COLORS = ['#b0aea1', '#292d2c', '#bb8736', '#485f61', '#ddd9cb', '#73473d'] as const
const STYLES: Style[] = ['sedan', 'suv', 'sedan', 'jeep', 'suv', 'sedan', 'jeep', 'sedan']
const DRIVING_PROFILES = [
  { speed: 5.4, acceleration: 2.1 },
  { speed: 7.6, acceleration: 3.4 },
  { speed: 6.2, acceleration: 2.6 },
  { speed: 8.6, acceleration: 4.0 },
  { speed: 7.0, acceleration: 3.0 },
  { speed: 9.2, acceleration: 4.5 },
  { speed: 5.9, acceleration: 2.3 },
  { speed: 8.0, acceleration: 3.7 },
  { speed: 6.7, acceleration: 2.8 },
  { speed: 8.8, acceleration: 4.1 },
] as const
const WHEEL_RADIUS = .46

function metallicFlakeTexture() {
  const size = 128
  const pixels = new Uint8Array(size * size * 4)
  let seed = 54129
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  for (let i = 0; i < pixels.length; i += 4) {
    const fleck = random() > .988 ? 17 : 0
    const value = Math.min(255, Math.max(228, 244 + (random() - .5) * 11 + fleck))
    pixels[i] = pixels[i + 1] = pixels[i + 2] = value
    pixels[i + 3] = 255
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(12, 12)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

function material(color: THREE.ColorRepresentation, metalness = .12, roughness = .48) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness })
}

function part(parent: THREE.Group, dimensions: [number, number, number], position: [number, number, number], finish: THREE.Material, radius = 0) {
  const geometry = radius ? new RoundedBoxGeometry(...dimensions, 4, radius) : new THREE.BoxGeometry(...dimensions)
  const object = new THREE.Mesh(geometry, finish)
  object.position.set(...position)
  object.castShadow = true
  object.receiveShadow = true
  parent.add(object)
  return object
}

function beam(parent: THREE.Group, start: THREE.Vector3, end: THREE.Vector3, finish: THREE.Material, radius = .036) {
  const direction = end.clone().sub(start)
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, direction.length(), 8), finish)
  mesh.position.copy(start).add(end).multiplyScalar(.5)
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  mesh.castShadow = true
  parent.add(mesh)
}

function numberPlate(serial: number) {
  if (typeof document === 'undefined') return material('#137348', .04, .4)
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#126f44'
  ctx.fillRect(0, 0, 256, 64)
  ctx.strokeStyle = '#e7f2e8'
  ctx.lineWidth = 2
  ctx.strokeRect(4, 4, 248, 56)
  ctx.fillStyle = '#f6faf5'
  ctx.font = 'bold 38px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(`${14 + serial % 70}가 ${3100 + serial * 37}`, 128, 34, 240)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return new THREE.MeshBasicMaterial({ map: texture, toneMapped: false })
}

type ShapeSpec = {
  length: number; width: number; bodyHeight: number; shoulder: number; roof: number
  rearBase: number; rearRoof: number; frontRoof: number; frontBase: number; wheel: number
}

const SHAPES: Record<Style, ShapeSpec> = {
  sedan: { length: 5.12, width: 2.2, bodyHeight: .76, shoulder: 1.14, roof: 1.87, rearBase: -1.68, rearRoof: -.93, frontRoof: .92, frontBase: 1.57, wheel: 1.52 },
  suv: { length: 5.28, width: 2.32, bodyHeight: .86, shoulder: 1.22, roof: 2.16, rearBase: -2.05, rearRoof: -1.76, frontRoof: 1.18, frontBase: 1.72, wheel: 1.65 },
  jeep: { length: 4.86, width: 2.28, bodyHeight: .89, shoulder: 1.24, roof: 2.15, rearBase: -1.89, rearRoof: -1.75, frontRoof: 1.0, frontBase: 1.35, wheel: 1.42 },
}

function makeCar(style: Style, paint: string, serial: number, flakes: THREE.Texture, paintEnvironment?: THREE.Texture) {
  // A car's nose points along local +Z. Local parts stay together while its route turns the whole model.
  const root = new THREE.Group()
  const wheels: THREE.Mesh[] = []
  const spec = SHAPES[style]
  const { length, width, shoulder, roof } = spec
  const body = new THREE.MeshPhysicalMaterial({
    color: paint,
    metalness: .6,
    metalnessMap: flakes,
    roughness: .32,
    roughnessMap: flakes,
    bumpMap: flakes,
    bumpScale: .0025,
    clearcoat: .70,
    clearcoatRoughness: .24,
    envMapIntensity: .62,
    ...(paintEnvironment ? { envMap: paintEnvironment } : {}),
  })
  const glass = new THREE.MeshPhysicalMaterial({ color: '#24353c', metalness: .3, roughness: .18, clearcoat: .75, clearcoatRoughness: .1 })
  const rubber = material('#15191d', .02, .82)
  const dark = material('#232b30', .25, .54)
  const trim = material('#aeb7b8', .72, .26)
  const seam = material('#333b3e', .12, .7)
  const headlamp = new THREE.MeshPhysicalMaterial({ color: '#e8f1ee', emissive: '#b7c7c5', emissiveIntensity: .13, roughness: .17, clearcoat: .8 })
  const tailLamp = new THREE.MeshPhysicalMaterial({ color: '#a32029', emissive: '#771014', emissiveIntensity: .2, roughness: .22, clearcoat: .65 })

  // The continuous rounded lower body and sloped glass canopy replace stacked cuboids.
  part(root, [width, spec.bodyHeight, length], [0, .82, 0], body, .2)
  part(root, [width * .93, .2, length * .97], [0, .48, 0], dark, .08)
  const glassWidth = width * .84
  const side = new THREE.Shape()
  side.moveTo(spec.rearBase, shoulder)
  side.lineTo(spec.rearRoof, roof - .11)
  side.quadraticCurveTo(spec.rearRoof + .08, roof, spec.rearRoof + .22, roof)
  side.lineTo(spec.frontRoof - .2, roof)
  side.quadraticCurveTo(spec.frontRoof - .06, roof, spec.frontRoof, roof - .1)
  side.lineTo(spec.frontBase, shoulder)
  side.closePath()
  const canopy = new THREE.Mesh(new THREE.ExtrudeGeometry(side, {
    depth: glassWidth, steps: 1, bevelEnabled: true, bevelThickness: .035, bevelSize: .035, bevelSegments: 3, curveSegments: 6,
  }), glass)
  canopy.rotation.y = -Math.PI / 2
  canopy.position.x = glassWidth / 2
  canopy.castShadow = true
  root.add(canopy)
  part(root, [glassWidth + .14, .105, spec.frontRoof - spec.rearRoof + .16], [0, roof + .015, (spec.frontRoof + spec.rearRoof) / 2], body, .052)

  for (const sideSign of [-1, 1]) {
    const x = sideSign * (glassWidth / 2 + .045)
    beam(root, new THREE.Vector3(x, shoulder, spec.rearBase), new THREE.Vector3(x, roof - .04, spec.rearRoof + .08), body, .055)
    beam(root, new THREE.Vector3(x, roof - .04, spec.frontRoof - .06), new THREE.Vector3(x, shoulder, spec.frontBase), body, .055)
    beam(root, new THREE.Vector3(x, shoulder + .015, -.12), new THREE.Vector3(x, roof - .02, -.12), body, .044)
    beam(root, new THREE.Vector3(x, shoulder + .015, spec.rearBase), new THREE.Vector3(x, shoulder + .015, spec.frontBase), trim, .022)
    part(root, [.035, .33, .026], [sideSign * (width / 2 + .006), .98, -.21], seam, .008)
    for (const z of [-.62, .66]) part(root, [.07, .035, .22], [sideSign * (width / 2 + .055), 1.13, z], trim, .017)
    part(root, [.27, .13, .36], [sideSign * (width / 2 + .14), shoulder + .05, spec.frontBase - .13], body, .055)
    for (const z of [-spec.wheel, spec.wheel]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(WHEEL_RADIUS + .08, .045, 8, 22, Math.PI), dark)
      arch.rotation.y = Math.PI / 2
      arch.position.set(sideSign * (width / 2 + .025), .46, z)
      root.add(arch)
    }
  }

  if (style !== 'sedan') {
    for (const sideSign of [-1, 1]) {
      part(root, [.045, .075, spec.frontRoof - spec.rearRoof - .15], [sideSign * (glassWidth / 2 - .08), roof + .1, (spec.frontRoof + spec.rearRoof) / 2], trim, .018)
    }
  }
  for (const z of [-spec.wheel, spec.wheel]) for (const sideSign of [-1, 1]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, .28, 24), rubber)
    wheel.rotation.z = Math.PI / 2
    wheel.position.set(sideSign * (width / 2 - .06), .46, z)
    wheel.name = 'vehicle-wheel'
    wheel.castShadow = true
    root.add(wheel)
    wheels.push(wheel)
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .285, 20), trim)
    rim.rotation.z = Math.PI / 2
    rim.position.copy(wheel.position)
    root.add(rim)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .29, 12), dark)
    hub.rotation.z = Math.PI / 2
    hub.position.copy(wheel.position)
    root.add(hub)
  }
  for (const sideSign of [-1, 1]) {
    part(root, [.48, .16, .075], [sideSign * width * .34, 1.02, length / 2 + .015], headlamp, .045)
    part(root, [.47, .18, .075], [sideSign * width * .34, 1.02, -length / 2 - .015], tailLamp, .045)
  }
  part(root, [style === 'jeep' ? .95 : 1.1, .25, .065], [0, .91, length / 2 + .02], dark, .045)
  if (style === 'jeep') {
    for (let slot = -3; slot <= 3; slot++) part(root, [.07, .19, .07], [slot * .12, .91, length / 2 + .061], trim, .018)
    const spare = new THREE.Mesh(new THREE.CylinderGeometry(.39, .39, .22, 22), rubber)
    spare.rotation.x = Math.PI / 2
    spare.position.set(0, 1.19, -length / 2 - .18)
    spare.castShadow = true
    root.add(spare)
    const spareHub = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .225, 18), trim)
    spareHub.rotation.x = Math.PI / 2
    spareHub.position.copy(spare.position)
    root.add(spareHub)
  }
  const plate = numberPlate(serial)
  for (const face of [1, -1]) {
    part(root, [.92, .26, .045], [0, .67, face * (length / 2 + .04)], dark, .035)
    const text = new THREE.Mesh(new THREE.PlaneGeometry(.82, .19), plate)
    text.position.set(0, .67, face * (length / 2 + .067))
    if (face < 0) text.rotation.y = Math.PI
    text.name = 'green-license-plate'
    root.add(text)
  }
  root.add(createVehicleContactShadow(width + .85, length + .8))
  root.userData.vehicleStyle = style
  root.userData.paint = paint
  return { root, wheels }
}

export function createParkedSedan(paintEnvironment: THREE.Texture) {
  const { root } = makeCar('sedan', '#2464aa', 84, metallicFlakeTexture(), paintEnvironment)
  root.name = 'parked-blue-car'
  return root
}

export class CarEnsemble {
  readonly group = new THREE.Group()
  private lanes: Lane[] = []
  private nextEntryLane = 0
  private camera: THREE.PerspectiveCamera
  private frustum = new THREE.Frustum()
  private viewProjection = new THREE.Matrix4()
  private exiting: ExitingCar[] = []
  private displayScale: number

  constructor(camera: THREE.PerspectiveCamera, paintEnvironment?: THREE.Texture, displayScale = 1) {
    this.camera = camera
    this.displayScale = displayScale
    const flakes = metallicFlakeTexture()
    // The two centers on either side of the divider are the right-hand driving lanes.
    for (const axis of ['x', 'z'] as const) for (const sign of [1, -1] as const) for (const offset of [5.7, 9.5]) {
      this.lanes.push({ axis, sign, offset, cars: [] })
    }
    const phases = [35, 35, 3, 25, 19, 25, 8, 32]
    const candidates = this.lanes.map((lane, laneIndex) => {
      const choices: { lane: Lane; distance: number; serial: number }[] = []
      for (let index = 0; index < 4; index++) {
        const distance = -VEHICLE_ROUTE_END + index * 55 + phases[laneIndex]
        const point = this.pointOnLane(lane, distance)
        if (!this.inFrame(point, 1)) continue
        choices.push({ lane, distance, serial: laneIndex * 4 + index })
      }
      choices.sort((a, b) => Math.abs(a.distance) - Math.abs(b.distance))
      return choices
    })
    const selected: { lane: Lane; distance: number; serial: number }[] = []
    for (let round = 0; round < 4 && selected.length < 10; round++) {
      for (const choices of candidates) if (choices[round] && selected.length < 10) selected.push(choices[round])
    }
    // Narrow layouts can show fewer of the evenly spaced candidates. Fill visible gaps on free lanes.
    for (let distance = -58; distance <= 50 && selected.length < 10; distance += 10.5) {
      for (const [index, lane] of this.lanes.entries()) {
        if (selected.length === 10) break
        if (!this.inFrame(this.pointOnLane(lane, distance), .94)) continue
        if (selected.some(car => car.lane === lane && Math.abs(car.distance - distance) < 10)) continue
        selected.push({ lane, distance, serial: index * 4 + selected.length + 32 })
      }
    }
    for (const [visibleIndex, { lane, distance, serial }] of selected.entries()) {
      const style = STYLES[visibleIndex % STYLES.length]
      const { speed, acceleration } = DRIVING_PROFILES[visibleIndex % DRIVING_PROFILES.length]
      const { root, wheels } = makeCar(style, PAINT_COLORS[visibleIndex % PAINT_COLORS.length], serial, flakes, paintEnvironment)
      root.name = `vehicle-${serial + 1}`
      root.scale.setScalar(displayScale)
      this.group.add(root)
      lane.cars.push({ mesh: root, wheels, lane, distance, speed, acceleration, currentSpeed: speed })
    }
    for (const lane of this.lanes) lane.cars.sort((a, b) => a.distance - b.distance)
    this.update(0, 56)
  }

  private pointOnLane(lane: Lane, distance: number) {
    const along = lane.sign * routePosition(distance) * this.displayScale
    const across = (lane.axis === 'x' ? -lane.sign * lane.offset : lane.sign * lane.offset) * this.displayScale
    return new THREE.Vector3(lane.axis === 'x' ? along : across, .03, lane.axis === 'z' ? along : across)
  }

  private inFrame(point: THREE.Vector3, margin: number) {
    const clip = point.project(this.camera)
    return Math.abs(clip.x) < margin && Math.abs(clip.y) < margin && clip.z > -1 && clip.z < 1
  }

  private updateFrustum() {
    this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse))
  }

  private meshInFrame(mesh: THREE.Group) {
    return this.frustum.intersectsBox(new THREE.Box3().setFromObject(mesh))
  }

  private placeMesh(mesh: THREE.Group, lane: Lane, distance: number) {
    mesh.position.copy(this.pointOnLane(lane, distance))
    mesh.rotation.y = lane.axis === 'z' ? lane.sign === 1 ? 0 : Math.PI : lane.sign === 1 ? Math.PI / 2 : -Math.PI / 2
  }

  private entryDistance(lane: Lane) {
    for (let distance = -VEHICLE_ROUTE_END; distance < VEHICLE_STOP; distance += .5) {
      if (this.inFrame(this.pointOnLane(lane, distance), .94)) return distance
    }
    return null
  }

  private recycle(car: Car) {
    const former = car.lane
    if (this.meshInFrame(car.mesh)) {
      const mesh = car.mesh.clone(true)
      mesh.name = `${car.mesh.name}-exit`
      const wheels: THREE.Mesh[] = []
      mesh.traverse(object => { if (object instanceof THREE.Mesh && object.name === 'vehicle-wheel') wheels.push(object) })
      this.group.add(mesh)
      this.exiting.push({ mesh, lane: former, distance: car.distance, speed: car.speed, wheels })
    }
    former.cars.splice(former.cars.indexOf(car), 1)
    const options = this.lanes.flatMap((lane, index) => {
      const distance = this.entryDistance(lane)
      if (distance === null) return []
      const clearance = lane.cars.every(other => Math.abs(routePosition(other.distance) - distance) >= 10)
      return [{ lane, index, distance, clearance }]
    })
    const available = options.filter(option => option.clearance)
    const selected = (available.length ? available : options)
      .sort((a, b) => a.lane.cars.length - b.lane.cars.length ||
        (a.index - this.nextEntryLane + 8) % 8 - (b.index - this.nextEntryLane + 8) % 8)[0]
    car.lane = selected.lane
    car.distance = selected.distance
    selected.lane.cars.push(car)
    selected.lane.cars.sort((a, b) => a.distance - b.distance)
    this.nextEntryLane = (selected.index + 1) % this.lanes.length
    this.placeMesh(car.mesh, car.lane, car.distance)
  }

  update(dt: number, seconds: number) {
    this.updateFrustum()
    for (const lane of this.lanes) {
      const previousDistances = new Map(lane.cars.map(car => [car, car.distance]))
      advanceVehicleLane(lane.cars, lane.axis, dt, seconds)
      for (const car of lane.cars) {
        const movement = car.distance - (previousDistances.get(car) ?? car.distance)
        this.placeMesh(car.mesh, car.lane, car.distance)
        for (const wheel of car.wheels) wheel.rotation.x -= movement / WHEEL_RADIUS
      }
    }
    for (let i = this.exiting.length - 1; i >= 0; i--) {
      const car = this.exiting[i]
      car.distance += car.speed * dt
      this.placeMesh(car.mesh, car.lane, car.distance)
      for (const wheel of car.wheels) wheel.rotation.x -= car.speed * dt / WHEEL_RADIUS
      if (!this.meshInFrame(car.mesh)) {
        this.group.remove(car.mesh)
        this.exiting.splice(i, 1)
      }
    }
    for (const car of [...this.lanes.flatMap(lane => lane.cars)]) {
      if (routePosition(car.distance) > 0 && !this.inFrame(this.pointOnLane(car.lane, car.distance), 1)) this.recycle(car)
    }
  }
}
