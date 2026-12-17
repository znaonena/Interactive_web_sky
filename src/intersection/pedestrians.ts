import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { canStartCrossing, signalState } from './traffic.ts'
import type { CrossingAxis } from './traffic.ts'
import { crossingPose } from './crossing.ts'
import type { CrossingRoute } from './crossing.ts'
import { SIDEWALK_OUTER_EDGE, closestPathDistance, crossingExcursion, pathLength, pathPose, sidewalkRoute } from './routes.ts'
import type { Point, SidewalkRoute } from './routes.ts'
import { pedestrianLightMaterial, prepareLightCoordinates } from './pedestrian-lights.ts'
import { attachProceduralGait } from './procedural-gait.ts'
import type { ProceduralGait } from './procedural-gait.ts'
import { advanceWalkingGesture, createWalkingGesture, solveArmReach } from './walking-gestures.ts'
import type { WalkingGesture } from './walking-gestures.ts'

type TimeSlot = '07:00' | '12:00' | '14:00' | '18:00' | '20:00'
type Motion = 'idle' | 'walk' | 'phone'
type WaitingBehavior = 'phone' | 'forward' | 'look-around'
type CrosswalkRoute = CrossingRoute & { speed: number; surface: 'crosswalk' }
type Route = CrosswalkRoute | SidewalkRoute
type PersonSpec = {
  id: string
  model: string
  height: number
  position: [number, number, number]
  heading: number
  motion: Motion
  waiting?: WaitingBehavior
  timeSlot?: TimeSlot
  route?: Route
  signalDelay?: number
  backpack?: boolean
  gestureSide?: 'l' | 'r'
}

const CHARACTER_SCALE = 2

// Stable, world-space anchors reserved for a later shadow study. No shadow data is generated here.
export const SHADOW_REFERENCE_PEDESTRIANS = [
  { time: '07:00', id: 'daniel-0700', position: [-15.2, .34, -15.0] },
  { time: '12:00', id: 'priya-1200', position: [15.4, .34, -14.3] },
  { time: '14:00', id: 'morgan-1400', position: [-15.1, .34, 15.8] },
  { time: '18:00', id: 'nora-1800', position: [22.0, .34, -16.0] },
  { time: '20:00', id: 'leo-2000', position: [-20.3, .34, 16.1] },
] as const

const PEOPLE: PersonSpec[] = [
  { id: 'daniel-0700', model: 'daniel', height: 1.79, position: [-15.2, .34, -15], heading: 2.5, motion: 'walk', timeSlot: '07:00', route: sidewalkRoute([-15.2, -15], .88) },
  { id: 'priya-1200', model: 'priya', height: 1.65, position: [15.4, .34, -14.3], heading: -.6, motion: 'walk', timeSlot: '12:00', route: sidewalkRoute([15.4, -14.3], .91) },
  { id: 'morgan-1400', model: 'morgan', height: 1.68, position: [-15.1, .34, 15.8], heading: 1.1, motion: 'walk', timeSlot: '14:00', route: sidewalkRoute([-15.1, 15.8], .86) },
  { id: 'nora-1800', model: 'nora', height: 1.59, position: [22, .34, -16], heading: -2.2, motion: 'walk', timeSlot: '18:00', route: sidewalkRoute([22, -16], .96) },
  { id: 'leo-2000', model: 'leo', height: 1.12, position: [-20.3, .34, 16.1], heading: 1.8, motion: 'walk', timeSlot: '20:00', route: sidewalkRoute([-20.3, 16.1], .78) },
  { id: 'jordan-crossing', model: 'jordan', height: 1.85, position: [-12.2, .34, 16.4], heading: Math.PI / 2, motion: 'walk', waiting: 'phone', route: { from: [-12.2, 17], to: [12.2, 17], speed: 1.18, surface: 'crosswalk', lane: .6 } },
  { id: 'harper-crossing', model: 'harper', height: 1.68, position: [-16.4, .34, -12.2], heading: 0, motion: 'walk', waiting: 'forward', route: { from: [-17, -12.2], to: [-17, 12.2], speed: 1.05, surface: 'crosswalk', lane: .6 } },
  { id: 'maya-sidewalk', model: 'maya', height: 1.70, position: [-16.4, .34, 19], heading: 0, motion: 'walk', route: sidewalkRoute([-16.4, 19], .95) },
  { id: 'sam-dog-walker', model: 'sam', height: 1.77, position: [12.2, .34, -16.25], heading: -Math.PI / 2, motion: 'walk', waiting: 'look-around', route: { from: [12.2, -17], to: [-12.2, -17], speed: .82, surface: 'crosswalk', lane: .75 }, signalDelay: .4, backpack: true, gestureSide: 'l' },
  { id: 'theo-backpack', model: 'theo', height: 1.57, position: [-16.2, .34, -22], heading: -1.7, motion: 'walk', route: sidewalkRoute([-16.2, -22], .92) },
  { id: 'jordan-east-crossing', model: 'jordan', height: 1.81, position: [18, .34, -12.2], heading: 0, motion: 'walk', waiting: 'forward', route: { from: [17, -12.2], to: [17, 12.2], speed: 1.12, surface: 'crosswalk', lane: 1 } },
  { id: 'harper-south-crossing', model: 'harper', height: 1.65, position: [-12.2, .34, -17.5], heading: Math.PI / 2, motion: 'walk', waiting: 'phone', route: { from: [-12.2, -17], to: [12.2, -17], speed: 1.07, surface: 'crosswalk', lane: .5 } },
  { id: 'maya-north-crossing', model: 'maya', height: 1.72, position: [-12.2, .34, 15.4], heading: Math.PI / 2, motion: 'walk', waiting: 'look-around', route: { from: [-12.2, 17], to: [12.2, 17], speed: 1.11, surface: 'crosswalk', lane: 1.6 } },
  { id: 'sam-west-crossing', model: 'sam', height: 1.74, position: [-15.4, .34, -12.2], heading: 0, motion: 'walk', waiting: 'phone', route: { from: [-17, -12.2], to: [-17, 12.2], speed: 1.04, surface: 'crosswalk', lane: 1.6 } },
  { id: 'owen-parcel', model: 'owen', height: 1.79, position: [-21, .34, -15.5], heading: .8, motion: 'walk', route: sidewalkRoute([-21, -15.5], .89) },
  { id: 'mei-waiting', model: 'mei', height: 1.52, position: [16, .34, -27], heading: -.8, motion: 'walk', route: sidewalkRoute([16, -27], .83) },
  { id: 'taylor-clipboard', model: 'taylor', height: 1.68, position: [-16, .34, 27], heading: .6, motion: 'walk', route: sidewalkRoute([-16, 27], .94) },
  { id: 'riley-waiting', model: 'riley', height: 1.73, position: [-24, .34, 15.3], heading: 2.4, motion: 'walk', route: sidewalkRoute([-24, 15.3], .97) },
  { id: 'amara-office', model: 'amara', height: 1.66, position: [16, .34, -34], heading: -1.4, motion: 'walk', route: sidewalkRoute([16, -34], .93) },
  { id: 'sage-waiting', model: 'sage', height: 1.76, position: [-16, .34, -30], heading: 1.9, motion: 'walk', route: sidewalkRoute([-16, -30], .87) },
  { id: 'priya-skateboard', model: 'priya', height: 1.65, position: [-36, .34, -16], heading: Math.PI / 2, motion: 'walk', route: sidewalkRoute([-36, -16], 1.55) },
  { id: 'harper-dog-crossing', model: 'harper', height: 1.68, position: [-12.2, .34, -17.85], heading: Math.PI / 2, motion: 'walk', waiting: 'look-around', route: { from: [-12.2, -17], to: [12.2, -17], speed: .9, surface: 'crosswalk', lane: .85 }, backpack: true, gestureSide: 'l' },
]

type CrossingState = {
  atEnd: boolean; startTime: number | null; lastWindow: number; delay: number
  stage: 'waiting' | 'crossing' | 'outbound' | 'inbound'; distance: number
  excursion?: ReturnType<typeof crossingExcursion>
}
type SidewalkState = {
  distance: number; direction: 1 | -1
  entryFrom: Point; entryTo: Point; entryLength: number; entryTraveled: number
}
type GestureRig = {
  upperArm: THREE.Object3D; lowerArm: THREE.Object3D
  hand: THREE.Object3D; head: THREE.Object3D; side: number
}
type WaitingPose = {
  behavior: WaitingBehavior
  head: THREE.Object3D
  blend: number
  time: number
  glancePeriod: number
  glanceDirection: number
  phone?: { object: THREE.Group; rig: GestureRig; grip: THREE.Object3D }
}
type Actor = {
  spec: PersonSpec; pivot: THREE.Group; mixer?: THREE.AnimationMixer
  elapsed: number; heading: number; crossing?: CrossingState
  sidewalk?: SidewalkState
  walkAction?: THREE.AnimationAction; idleAction?: THREE.AnimationAction; walking?: boolean
  proceduralGait?: ProceduralGait
  gesture?: WalkingGesture
  gestureRig?: GestureRig
  gestureBase?: Map<THREE.Object3D, THREE.Quaternion>
  root?: { bone: THREE.Object3D; restPosition: THREE.Vector3 }; waitingPose?: WaitingPose
}

function crossingAxis(route: CrosswalkRoute): CrossingAxis {
  return Math.abs(route.to[0] - route.from[0]) > Math.abs(route.to[1] - route.from[1]) ? 'x' : 'z'
}

function crossingDuration(route: CrosswalkRoute) {
  return Math.hypot(route.to[0] - route.from[0], route.to[1] - route.from[1]) / (route.speed * CHARACTER_SCALE)
}

function routeIsOnSurface(route: Route, x: number, z: number) {
  const ax = Math.abs(x), az = Math.abs(z)
  if (route.surface === 'crosswalk') {
    return (ax <= 13.5 && Math.abs(az - 17) <= 2.1)
      || (az <= 13.5 && Math.abs(ax - 17) <= 2.1)
  }
  return ax >= 13.1 && az >= 13.1 && Math.min(ax, az) <= SIDEWALK_OUTER_EDGE
}

export function validateRoutes() {
  const walkingSpeeds = new Set<number>()
  for (const person of PEOPLE) {
    if (!person.route) throw new Error(`${person.id} has no route`)
    if (person.motion === 'walk') {
      if (walkingSpeeds.has(person.route.speed)) throw new Error(`${person.id} shares another walker's speed`)
      walkingSpeeds.add(person.route.speed)
    }
    if (person.route.surface === 'sidewalk') {
      const length = pathLength(person.route.points)
      for (let step = 0; step <= 240; step++) {
        const { x, z } = pathPose(person.route.points, length * step / 240, 1)
        if (!routeIsOnSurface(person.route, x, z)) throw new Error(`${person.id} leaves its sidewalk at ${x.toFixed(2)}, ${z.toFixed(2)}`)
      }
      continue
    }
    for (const forward of [true, false]) {
      for (let step = 0; step <= 120; step++) {
        const { x, z } = crossingPose(person.route, step / 120, forward)
        if (!routeIsOnSurface(person.route, x, z)) throw new Error(`${person.id} leaves its ${person.route.surface} at ${x.toFixed(2)}, ${z.toFixed(2)}`)
      }
    }
    for (const atEnd of [true, false]) {
      const paths = crossingExcursion(person.route, atEnd)
      for (const [index, points] of [paths.outbound, paths.inbound].entries()) {
        const cruise = index === 0 ? [points[1], points[2]] : [points[0], points[1]]
        for (let step = 0; step <= 60; step++) {
          const { x, z } = pathPose(cruise, pathLength(cruise) * step / 60, 1)
          if (!routeIsOnSurface({ surface: 'sidewalk', points: cruise, speed: person.route.speed }, x, z)) throw new Error(`${person.id} leaves the outer sidewalk at ${x.toFixed(2)}, ${z.toFixed(2)}`)
        }
      }
    }
  }
}

export function steadyWalkClip(source: THREE.AnimationClip, alignArmSwing = false) {
  // The route provides root motion. Keep the hips synchronized with the legs and align
  // the arm peak with the opposite foot plant in the two-stride Walk_Relaxed clip.
  const tracks = source.tracks.filter(track => !/^(?:Root|spine_0[1-3]|neck_0[1-9]|head|clavicle_[lr])\./.test(track.name)).map(track => {
    if (!alignArmSwing || !/^(?:upperarm|lowerarm|hand)_[lr]\./.test(track.name)) return track
    const samples = Math.ceil(source.duration * 60)
    const times = Float32Array.from({ length: samples + 1 }, (_, index) => index / samples * source.duration)
    // GLTFLoader supplies a spline interpolant for these tracks. Its evaluated
    // result contains the pose alone, without the tangents stored in the file.
    const interpolant = (track as THREE.KeyframeTrack & { createInterpolant(): THREE.Interpolant }).createInterpolant()
    const valueSize = interpolant.evaluate(0).length
    const values = new Float32Array(times.length * valueSize)
    const strideTime = source.duration / 2
    times.forEach((time, index) => {
      values.set(interpolant.evaluate((time + strideTime * .20) % source.duration), index * valueSize)
    })
    return track instanceof THREE.QuaternionKeyframeTrack
      ? new THREE.QuaternionKeyframeTrack(track.name, times, values)
      : new THREE.VectorKeyframeTrack(track.name, times, values)
  })
  return new THREE.AnimationClip(`${source.name}_steady`, source.duration, tracks)
}

function makePhone() {
  const phone = new THREE.Group()
  phone.name = 'waiting-phone'
  const shell = new THREE.Mesh(new THREE.BoxGeometry(.13, .23, .018), new THREE.MeshStandardMaterial({ color: '#272b2d', roughness: .48, metalness: .28 }))
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.113, .205), new THREE.MeshPhysicalMaterial({
    color: '#26343d', emissive: '#3a637b', emissiveIntensity: .32, roughness: .2, metalness: .08, clearcoat: .7,
  }))
  screen.position.z = .0105
  shell.castShadow = screen.castShadow = false
  shell.receiveShadow = screen.receiveShadow = false
  phone.add(shell, screen)
  phone.visible = false
  return phone
}

function findGestureRig(model: THREE.Object3D, sideName: 'l' | 'r'): GestureRig | undefined {
  const upperArm = model.getObjectByName(`upperarm_${sideName}`)
  const lowerArm = model.getObjectByName(`lowerarm_${sideName}`)
  const hand = model.getObjectByName(`hand_${sideName}`)
  const head = model.getObjectByName('head')
  if (!upperArm || !lowerArm || !hand || !head) return undefined
  return { upperArm, lowerArm, hand, head, side: sideName === 'l' ? 1 : -1 }
}

function makeWaitingPose(spec: PersonSpec, model: THREE.Object3D, pivot: THREE.Group, index: number): WaitingPose | undefined {
  if (!spec.waiting) return undefined
  const head = model.getObjectByName('head')
  if (!head) return undefined
  const rig = spec.waiting === 'phone' ? findGestureRig(model, 'r') : undefined
  const pose: WaitingPose = {
    head, behavior: spec.waiting, blend: 0, time: (index * 1.37) % 5,
    glancePeriod: 4.6 + index % 4 * .55, glanceDirection: index % 2 === 0 ? 1 : -1,
  }
  if (rig) {
    const object = makePhone()
    pivot.add(object)
    pose.phone = { object, rig, grip: model.getObjectByName('middle_01_r') ?? rig.hand }
  }
  return pose
}

function saveGestureBase(actor: Actor, ...bones: THREE.Object3D[]) {
  const base = actor.gestureBase ??= new Map()
  for (const bone of bones) if (!base.has(bone)) base.set(bone, bone.quaternion.clone())
}

function rotateBoneToward(bone: THREE.Object3D, hand: THREE.Object3D, target: THREE.Vector3, weight: number) {
  const origin = bone.getWorldPosition(new THREE.Vector3())
  const current = hand.getWorldPosition(new THREE.Vector3()).sub(origin)
  const desired = target.clone().sub(origin)
  if (current.lengthSq() < .0001 || desired.lengthSq() < .0001) return
  const correction = new THREE.Quaternion().setFromUnitVectors(current.normalize(), desired.normalize())
  const parentWorld = bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert()
  const currentWorld = bone.getWorldQuaternion(new THREE.Quaternion())
  const desiredLocal = parentWorld.multiply(correction).multiply(currentWorld)
  bone.quaternion.slerp(desiredLocal, weight)
  bone.updateWorldMatrix(true, true)
}

function turnHead(actor: Actor, head: THREE.Object3D, heading: THREE.Quaternion, pitch: number, yaw: number, roll: number) {
  const bodyToParent = head.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(heading)
  const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ'))
  saveGestureBase(actor, head)
  head.quaternion.premultiply(bodyToParent.clone().multiply(rotation).multiply(bodyToParent.invert()))
}

function reachWithArm(actor: Actor, rig: GestureRig, target: THREE.Vector3, elbowOut: THREE.Vector3, weight: number) {
  const { upperArm, lowerArm, hand } = rig
  const shoulder = upperArm.getWorldPosition(new THREE.Vector3())
  const restElbow = lowerArm.getWorldPosition(new THREE.Vector3())
  const restWrist = hand.getWorldPosition(new THREE.Vector3())
  const elbow = new THREE.Vector3(), wrist = new THREE.Vector3()
  solveArmReach(shoulder, target, elbowOut, shoulder.distanceTo(restElbow), restElbow.distanceTo(restWrist), elbow, wrist)
  saveGestureBase(actor, upperArm, lowerArm)
  rotateBoneToward(upperArm, lowerArm, elbow, weight)
  rotateBoneToward(lowerArm, hand, wrist, weight)
}

function updateWaitingPose(actor: Actor, dt: number, walking: boolean) {
  const pose = actor.waitingPose
  if (!pose) return
  pose.blend = THREE.MathUtils.damp(pose.blend, walking ? 0 : 1, 5, dt)
  const { blend, head, phone } = pose
  if (phone) phone.object.visible = blend > .22
  if (blend < .005 || pose.behavior === 'forward') return
  if (!walking) pose.time += dt
  const heading = actor.pivot.getWorldQuaternion(new THREE.Quaternion())
  if (pose.behavior === 'look-around') {
    const cycle = Math.floor(pose.time / pose.glancePeriod)
    const time = pose.time % pose.glancePeriod
    const hold = THREE.MathUtils.smoothstep(time, .24, .95) * (1 - THREE.MathUtils.smoothstep(time, 2.15, 3))
    const yaw = hold * blend * .62 * (cycle % 2 === 0 ? pose.glanceDirection : -pose.glanceDirection)
    turnHead(actor, head, heading, -.055 * hold * blend, yaw, yaw * .12)
    return
  }
  if (!phone) return
  const { rig, grip, object } = phone
  const height = actor.spec.height * CHARACTER_SCALE
  const headPosition = head.getWorldPosition(new THREE.Vector3())
  const offset = new THREE.Vector3(rig.side * .055, -.24 + Math.sin(pose.time * 1.25) * .008, .16)
  const target = offset.multiplyScalar(height).applyQuaternion(heading).add(headPosition)
  const elbowOut = new THREE.Vector3(rig.side * .5, -1, -.35).applyQuaternion(heading)
  reachWithArm(actor, rig, target, elbowOut, blend)
  turnHead(actor, head, heading, .48 * blend, rig.side * .12 * blend, 0)

  const palm = rig.hand.getWorldPosition(new THREE.Vector3()).lerp(grip.getWorldPosition(new THREE.Vector3()), .8)
  palm.addScaledVector(headPosition.sub(palm).normalize(), .035)
  object.position.copy(actor.pivot.worldToLocal(palm))
  object.lookAt(head.getWorldPosition(headPosition))
}

function updateWalkingGestures(actor: Actor, dt: number, walking: boolean) {
  if (!actor.gesture) return
  const gesture = advanceWalkingGesture(actor.gesture, dt, walking)
  const gait = actor.proceduralGait
  if (gait) {
    gait.look.value.set(gesture.turn, gesture.tilt)
    gait.setHairTouch(gesture.touch, gesture.brush)
    return
  }
  const rig = actor.gestureRig
  if (!rig) return
  const { head, side } = rig
  if (Math.abs(gesture.turn) > .001 || gesture.touch > .001) {
    const heading = actor.pivot.getWorldQuaternion(new THREE.Quaternion())
    turnHead(actor, head, heading, gesture.touch * .10, gesture.turn, gesture.tilt - side * gesture.touch * .065)
    if (gesture.touch <= .001) return

    const height = actor.spec.height * CHARACTER_SCALE
    const target = head.getWorldPosition(new THREE.Vector3()).add(
      new THREE.Vector3(side * .084, .054 + gesture.brush, .055).multiplyScalar(height).applyQuaternion(heading),
    )
    const elbowOut = new THREE.Vector3(side, -.68, .7).applyQuaternion(heading)
    reachWithArm(actor, rig, target, elbowOut, gesture.touch)
  }
}

function placeAtGround(model: THREE.Object3D, height: number) {
  const bounds = new THREE.Box3().setFromObject(model)
  const scale = height / bounds.getSize(new THREE.Vector3()).y
  model.scale.multiplyScalar(scale)
  model.position.y -= bounds.min.y * scale
}

function addBackpack(walker: THREE.Object3D, source: THREE.Object3D) {
  const figure = source.getObjectByName('Theo | authored figure')
  if (!figure) return
  const backpack = new THREE.Group()
  backpack.name = 'walking-backpack'
  backpack.position.copy(figure.position)
  backpack.quaternion.copy(figure.quaternion)
  backpack.scale.copy(figure.scale).multiplyScalar(.95)
  for (const part of figure.children) {
    const mesh = part as THREE.Mesh
    if (!mesh.isMesh || !/backpack/i.test(mesh.name)) continue
    const copy = mesh.clone()
    copy.castShadow = false
    copy.receiveShadow = false
    backpack.add(copy)
  }
  walker.add(backpack)
}

export class PedestrianEnsemble {
  readonly group = new THREE.Group()
  private actors: Actor[] = []

  static async load() {
    validateRoutes()
    const ensemble = new PedestrianEnsemble()
    ensemble.group.name = 'pedestrians'
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const modelNames = [...new Set(PEOPLE.map(spec => spec.model))]
    const modelFiles = await Promise.all(modelNames.map(name => loader.loadAsync(`${import.meta.env.BASE_URL}models/pedestrians/${name}.glb`)))
    for (const file of modelFiles) prepareLightCoordinates(file.scene)
    const loaded = new Map(modelNames.map((name, index) => [name, modelFiles[index]] as const))

    for (let index = 0; index < PEOPLE.length; index++) {
      const spec = PEOPLE[index]
      const gltf = loaded.get(spec.model)!
      const pivot = new THREE.Group()
      pivot.name = spec.id
      pivot.userData = { pedestrianId: spec.id, shadowStudyTime: spec.timeSlot ?? null }
      pivot.position.set(...spec.position)
      pivot.rotation.y = spec.heading
      const model = cloneSkeleton(gltf.scene)
      placeAtGround(model, spec.height * CHARACTER_SCALE)
      if (spec.backpack) addBackpack(model, loaded.get('theo')!.scene)
      const authoredWalk = THREE.AnimationClip.findByName(gltf.animations, 'Walk_Relaxed')
      const needsProceduralGait = spec.motion === 'walk' && !authoredWalk
      model.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        object.castShadow = object.receiveShadow = false
        object.material = Array.isArray(object.material)
          ? object.material.map(pedestrianLightMaterial)
          : pedestrianLightMaterial(object.material)
      })
      const proceduralGait = needsProceduralGait ? attachProceduralGait(model, 'walk', spec.model) : undefined
      if (proceduralGait) proceduralGait.phase.value = index * 2.39996 % (Math.PI * 2)
      pivot.add(model)
      ensemble.group.add(pivot)

      const crossing: CrossingState | undefined = spec.route?.surface === 'crosswalk'
        ? { atEnd: false, startTime: null, lastWindow: -1, delay: spec.signalDelay ?? index % 4 * .9, stage: 'waiting', distance: 0 }
        : undefined
      let sidewalk: SidewalkState | undefined
      if (spec.route?.surface === 'sidewalk') {
        const entryFrom: Point = [spec.position[0], spec.position[2]]
        const distance = closestPathDistance(spec.route.points, entryFrom)
        const nearest = pathPose(spec.route.points, distance, 1)
        const entryTo: Point = [nearest.x, nearest.z]
        sidewalk = {
          distance, direction: index % 2 === 0 ? 1 : -1, entryFrom, entryTo,
          entryLength: Math.hypot(entryTo[0] - entryFrom[0], entryTo[1] - entryFrom[1]), entryTraveled: 0,
        }
      }
      let mixer: THREE.AnimationMixer | undefined
      let walkAction: THREE.AnimationAction | undefined
      let idleAction: THREE.AnimationAction | undefined
      if (gltf.animations.length) {
        mixer = new THREE.AnimationMixer(model)
        const clipName = spec.motion === 'walk' ? 'Walk_Relaxed' : 'Idle_Standing'
        const clip = spec.motion === 'walk' ? authoredWalk : THREE.AnimationClip.findByName(gltf.animations, clipName)
        const actionClip = spec.motion === 'walk' && clip ? steadyWalkClip(clip, true) : clip
        const walkRate = (spec.route?.speed ?? 1) / (spec.height * .74)
        if (crossing) {
          const idleClip = THREE.AnimationClip.findByName(gltf.animations, 'Idle_Standing')
          if (actionClip) walkAction = mixer.clipAction(actionClip)
          if (idleClip) {
            idleAction = mixer.clipAction(idleClip).play()
            idleAction.paused = true
          }
        } else if (actionClip) {
          const action = mixer.clipAction(actionClip).play()
          if (spec.motion === 'walk' && spec.route) {
            action.timeScale = walkRate
            action.time = (index * .17) % actionClip.duration
          }
        }
        if (walkAction && spec.route) walkAction.timeScale = walkRate
      }
      const rootBone = model.getObjectByName('Root')
      const actor: Actor = {
        spec, pivot, mixer, elapsed: index * .37, heading: spec.heading,
        crossing, sidewalk, walkAction, idleAction, proceduralGait, walking: !crossing && !!spec.route,
        gesture: spec.motion === 'walk' ? createWalkingGesture(index) : undefined,
        gestureRig: authoredWalk ? findGestureRig(model, spec.gestureSide ?? (index % 2 === 0 ? 'l' : 'r')) : undefined,
        root: rootBone ? { bone: rootBone, restPosition: rootBone.position.clone() } : undefined,
        waitingPose: crossing ? makeWaitingPose(spec, model, pivot, index) : undefined,
      }
      ensemble.actors.push(actor)
    }
    return ensemble
  }

  update(dt: number, seconds: number) {
    const signal = signalState(seconds)
    for (const actor of this.actors) {
      actor.elapsed += dt
      const { spec, pivot } = actor
      let walking = false
      if (actor.crossing && spec.route?.surface === 'crosswalk') {
        const crossing = actor.crossing
        const route = spec.route
        if (crossing.stage === 'waiting'
          && crossing.lastWindow !== signal.window
          && canStartCrossing(crossingAxis(route), crossingDuration(route), seconds, crossing.delay)) {
          crossing.startTime = seconds
          crossing.lastWindow = signal.window
          crossing.stage = 'crossing'
        }
        let pose: { x: number; y?: number; z: number; heading: number }
        if (crossing.stage === 'crossing') {
          const traveled = THREE.MathUtils.clamp((seconds - crossing.startTime!) / crossingDuration(route), 0, 1)
          if (traveled < 1) {
            const progress = crossing.atEnd ? 1 - traveled : traveled
            pose = crossingPose(route, progress, !crossing.atEnd)
          } else {
            crossing.atEnd = !crossing.atEnd
            crossing.startTime = null
            crossing.stage = 'outbound'
            crossing.distance = 0
            crossing.excursion = crossingExcursion(route, crossing.atEnd)
            pose = pathPose(crossing.excursion.outbound, 0, 1)
          }
        } else if (crossing.stage === 'outbound' || crossing.stage === 'inbound') {
          const points = crossing.excursion![crossing.stage]
          crossing.distance = Math.min(pathLength(points), crossing.distance + dt * route.speed * CHARACTER_SCALE)
          pose = pathPose(points, crossing.distance, 1)
          if (crossing.distance >= pathLength(points)) {
            crossing.distance = 0
            if (crossing.stage === 'outbound') crossing.stage = 'inbound'
            else { crossing.stage = 'waiting'; crossing.excursion = undefined }
          }
        } else {
          pose = crossingPose(route, crossing.atEnd ? 1 : 0, !crossing.atEnd)
        }
        walking = crossing.stage !== 'waiting'
        pivot.position.set(pose.x, pose.y ?? .34, pose.z)
        actor.heading += Math.atan2(Math.sin(pose.heading - actor.heading), Math.cos(pose.heading - actor.heading)) * Math.min(1, dt * 6)
        pivot.rotation.y = actor.heading
        pivot.rotation.z = 0
        pivot.rotation.x = 0
      } else if (spec.route?.surface === 'sidewalk' && actor.sidewalk) {
        const route = spec.route, sidewalk = actor.sidewalk
        const step = dt * route.speed * CHARACTER_SCALE
        let pose: { x: number; z: number; heading: number }
        if (sidewalk.entryTraveled < sidewalk.entryLength) {
          sidewalk.entryTraveled = Math.min(sidewalk.entryLength, sidewalk.entryTraveled + step)
          const t = sidewalk.entryTraveled / sidewalk.entryLength
          pose = {
            x: THREE.MathUtils.lerp(sidewalk.entryFrom[0], sidewalk.entryTo[0], t),
            z: THREE.MathUtils.lerp(sidewalk.entryFrom[1], sidewalk.entryTo[1], t),
            heading: Math.atan2(sidewalk.entryTo[0] - sidewalk.entryFrom[0], sidewalk.entryTo[1] - sidewalk.entryFrom[1]),
          }
        } else {
          const length = pathLength(route.points)
          sidewalk.distance += sidewalk.direction * step
          if (sidewalk.distance > length) { sidewalk.distance = 2 * length - sidewalk.distance; sidewalk.direction = -1 }
          if (sidewalk.distance < 0) { sidewalk.distance = -sidewalk.distance; sidewalk.direction = 1 }
          pose = pathPose(route.points, sidewalk.distance, sidewalk.direction)
        }
        pivot.position.set(pose.x, .34, pose.z)
        actor.heading += Math.atan2(Math.sin(pose.heading - actor.heading), Math.cos(pose.heading - actor.heading)) * Math.min(1, dt * 6)
        pivot.rotation.y = actor.heading
        walking = true
      } else {
        pivot.rotation.z = Math.sin(actor.elapsed * 1.15) * .0035
        pivot.rotation.x = Math.sin(actor.elapsed * .7 + 1.4) * .0025
      }
      if (actor.crossing && actor.walking !== walking) {
        if (walking) {
          actor.idleAction?.fadeOut(.25)
          actor.walkAction?.reset().fadeIn(.25).play()
        } else {
          actor.walkAction?.fadeOut(.25)
          if (actor.idleAction) {
            actor.idleAction.reset().fadeIn(.25).play()
            actor.idleAction.paused = true
          }
        }
      }
      actor.walking = walking
      if (actor.gestureBase) {
        for (const [bone, quaternion] of actor.gestureBase) bone.quaternion.copy(quaternion)
        actor.gestureBase.clear()
      }
      actor.mixer?.update(dt)
      if (actor.proceduralGait) {
        const { activity, phase, stride } = actor.proceduralGait
        const speed = spec.route?.speed ?? 1
        const height = spec.height ?? 1.7
        // The stance covers twice this reach in 60% of a stride cycle.
        const cyclesPerSecond = Math.max(.80, .30 * speed / (.18 * height))
        stride.value = .30 * speed / (cyclesPerSecond * height)
        activity.value = THREE.MathUtils.damp(activity.value, walking ? 1 : 0, 8, dt)
        if (walking || activity.value > .005) phase.value = (phase.value + dt * Math.PI * 2 * cyclesPerSecond) % (Math.PI * 2)
      }
      if (actor.crossing && !walking && actor.root) actor.root.bone.position.copy(actor.root.restPosition)
      updateWalkingGestures(actor, dt, walking)
      updateWaitingPose(actor, dt, walking)
    }
  }
}
