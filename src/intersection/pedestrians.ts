import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js'
import { canStartCrossing, signalState } from './traffic.ts'
import type { CrossingAxis } from './traffic.ts'
import { crossingPose } from './crossing.ts'
import type { CrossingRoute } from './crossing.ts'
import { closestPathDistance, crossingExcursion, pathLength, pathPose, sidewalkRoute } from './routes.ts'
import type { Point, SidewalkRoute } from './routes.ts'
import { attachProceduralGait } from './procedural-gait.ts'
import type { ProceduralGait } from './procedural-gait.ts'

type TimeSlot = '07:00' | '12:00' | '14:00' | '18:00' | '20:00'
type Motion = 'idle' | 'walk' | 'phone' | 'skate'
type WaitingBehavior = 'phone' | 'hair'
type CrosswalkRoute = CrossingRoute & { speed: number; surface: 'crosswalk' }
type Route = CrosswalkRoute | SidewalkRoute
type DogSpec = { offset: [number, number] }
type PersonSpec = {
  id: string
  model: string
  height: number
  position: [number, number, number]
  heading: number
  motion: Motion
  outfit: string
  skinTone: string
  waiting?: WaitingBehavior
  timeSlot?: TimeSlot
  route?: Route
  signalDelay?: number
  dog?: DogSpec
  skateboard?: boolean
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
  { id: 'daniel-0700', model: 'daniel', height: 1.79, position: [-15.2, .34, -15], heading: 2.5, motion: 'walk', outfit: '#666b65', skinTone: '#b98d70', timeSlot: '07:00', route: sidewalkRoute([-15.2, -15], .88) },
  { id: 'priya-1200', model: 'priya', height: 1.65, position: [15.4, .34, -14.3], heading: -.6, motion: 'walk', outfit: '#767b75', skinTone: '#825b47', timeSlot: '12:00', route: sidewalkRoute([15.4, -14.3], .91) },
  { id: 'morgan-1400', model: 'morgan', height: 1.68, position: [-15.1, .34, 15.8], heading: 1.1, motion: 'walk', outfit: '#566072', skinTone: '#6d4c3c', timeSlot: '14:00', route: sidewalkRoute([-15.1, 15.8], .86) },
  { id: 'nora-1800', model: 'nora', height: 1.59, position: [22, .34, -16], heading: -2.2, motion: 'walk', outfit: '#a39682', skinTone: '#dbc2ac', timeSlot: '18:00', route: sidewalkRoute([22, -16], .96) },
  { id: 'leo-2000', model: 'leo', height: 1.12, position: [-20.3, .34, 16.1], heading: 1.8, motion: 'walk', outfit: '#858783', skinTone: '#c99572', timeSlot: '20:00', route: sidewalkRoute([-20.3, 16.1], .78) },
  { id: 'jordan-crossing', model: 'jordan', height: 1.85, position: [-12.2, .34, 16.4], heading: Math.PI / 2, motion: 'walk', waiting: 'phone', outfit: '#565f70', skinTone: '#644631', route: { from: [-12.2, 17], to: [12.2, 17], speed: 1.18, surface: 'crosswalk', lane: .6 } },
  { id: 'harper-crossing', model: 'harper', height: 1.68, position: [-16.4, .34, -12.2], heading: 0, motion: 'walk', waiting: 'hair', outfit: '#88817b', skinTone: '#edcdbb', route: { from: [-17, -12.2], to: [-17, 12.2], speed: 1.05, surface: 'crosswalk', lane: .6 } },
  { id: 'maya-sidewalk', model: 'maya', height: 1.70, position: [-16.4, .34, 19], heading: 0, motion: 'walk', outfit: '#796d75', skinTone: '#b99477', route: sidewalkRoute([-16.4, 19], .95) },
  { id: 'sam-dog-walker', model: 'sam', height: 1.77, position: [12.2, .34, -16.25], heading: -Math.PI / 2, motion: 'walk', waiting: 'hair', outfit: '#777a68', skinTone: '#a47a5f', route: { from: [12.2, -17], to: [-12.2, -17], speed: .82, surface: 'crosswalk', lane: .75 }, signalDelay: .4, dog: { offset: [.65, .35] } },
  { id: 'theo-backpack', model: 'theo', height: 1.57, position: [-16.2, .34, -22], heading: -1.7, motion: 'walk', outfit: '#71716d', skinTone: '#c6aa8b', route: sidewalkRoute([-16.2, -22], .92) },
  { id: 'jordan-east-crossing', model: 'jordan', height: 1.81, position: [18, .34, -12.2], heading: 0, motion: 'walk', waiting: 'hair', outfit: '#4b505a', skinTone: '#75533f', route: { from: [17, -12.2], to: [17, 12.2], speed: 1.12, surface: 'crosswalk', lane: 1 } },
  { id: 'harper-south-crossing', model: 'harper', height: 1.65, position: [-12.2, .34, -17.5], heading: Math.PI / 2, motion: 'walk', waiting: 'phone', outfit: '#68625d', skinTone: '#dfbca5', route: { from: [-12.2, -17], to: [12.2, -17], speed: 1.07, surface: 'crosswalk', lane: .5 } },
  { id: 'maya-north-crossing', model: 'maya', height: 1.72, position: [-12.2, .34, 15.4], heading: Math.PI / 2, motion: 'walk', waiting: 'phone', outfit: '#575b62', skinTone: '#c6a086', route: { from: [-12.2, 17], to: [12.2, 17], speed: 1.11, surface: 'crosswalk', lane: 1.6 } },
  { id: 'sam-west-crossing', model: 'sam', height: 1.74, position: [-15.4, .34, -12.2], heading: 0, motion: 'walk', waiting: 'hair', outfit: '#696a5d', skinTone: '#bb8c6d', route: { from: [-17, -12.2], to: [-17, 12.2], speed: 1.04, surface: 'crosswalk', lane: 1.6 } },
  { id: 'owen-parcel', model: 'owen', height: 1.79, position: [-21, .34, -15.5], heading: .8, motion: 'walk', outfit: '#6d685e', skinTone: '#ad8165', route: sidewalkRoute([-21, -15.5], .89) },
  { id: 'mei-waiting', model: 'mei', height: 1.52, position: [16, .34, -27], heading: -.8, motion: 'walk', outfit: '#726b64', skinTone: '#d8b39b', route: sidewalkRoute([16, -27], .83) },
  { id: 'taylor-clipboard', model: 'taylor', height: 1.68, position: [-16, .34, 27], heading: .6, motion: 'walk', outfit: '#565b5b', skinTone: '#926d55', route: sidewalkRoute([-16, 27], .94) },
  { id: 'riley-waiting', model: 'riley', height: 1.73, position: [-24, .34, 15.3], heading: 2.4, motion: 'walk', outfit: '#716b69', skinTone: '#c39a7c', route: sidewalkRoute([-24, 15.3], .97) },
  { id: 'amara-office', model: 'amara', height: 1.66, position: [16, .34, -34], heading: -1.4, motion: 'walk', outfit: '#4c535d', skinTone: '#a17158', route: sidewalkRoute([16, -34], .93) },
  { id: 'sage-waiting', model: 'sage', height: 1.76, position: [-16, .34, -30], heading: 1.9, motion: 'walk', outfit: '#80766c', skinTone: '#b58669', route: sidewalkRoute([-16, -30], .87) },
  { id: 'priya-skateboard', model: 'priya', height: 1.65, position: [-36, .34, -16], heading: Math.PI / 2, motion: 'skate', outfit: '#4f5350', skinTone: '#906a52', route: sidewalkRoute([-36, -16], 1.55), skateboard: true },
  { id: 'harper-dog-crossing', model: 'harper', height: 1.68, position: [-12.2, .34, -17.85], heading: Math.PI / 2, motion: 'walk', waiting: 'hair', outfit: '#565b57', skinTone: '#d7b399', route: { from: [-12.2, -17], to: [12.2, -17], speed: .9, surface: 'crosswalk', lane: .85 }, dog: { offset: [.6, .35] } },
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
type DogGait = { phase: { value: number }; activity: { value: number } }
type WaitingPose = {
  behavior: WaitingBehavior; upperArm: THREE.Object3D; lowerArm: THREE.Object3D
  hand: THREE.Object3D; head: THREE.Object3D; side: number; blend: number; phone?: THREE.Group
}
type Actor = {
  spec: PersonSpec; pivot: THREE.Group; model: THREE.Object3D; mixer?: THREE.AnimationMixer
  elapsed: number; heading: number; board?: THREE.Object3D; crossing?: CrossingState
  sidewalk?: SidewalkState
  walkAction?: THREE.AnimationAction; idleAction?: THREE.AnimationAction; walking?: boolean; dogGait?: DogGait[]
  proceduralGait?: ProceduralGait
  root?: { bone: THREE.Object3D; restPosition: THREE.Vector3 }; waitingPose?: WaitingPose
  leash?: { mesh: THREE.Mesh; hand?: THREE.Object3D; collar: THREE.Vector3 }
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
  return (ax >= 19 && az >= 13.1 && az <= 18.6)
    || (az >= 19 && ax >= 13.1 && ax <= 18.6)
    || (ax >= 18.5 && ax <= 22 && az >= 18.5 && az <= 22)
}

export function validateRoutes() {
  for (const person of PEOPLE) {
    if (!person.route) throw new Error(`${person.id} has no route`)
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
        const pose = crossingPose(person.route, step / 120, forward)
        const { x, z, heading } = pose
        if (!routeIsOnSurface(person.route, x, z)) throw new Error(`${person.id} leaves its ${person.route.surface} at ${x.toFixed(2)}, ${z.toFixed(2)}`)
        if (person.dog) {
          const [side, ahead] = person.dog.offset.map(value => value * CHARACTER_SCALE)
          const dogX = x + side * Math.cos(heading) + ahead * Math.sin(heading)
          const dogZ = z - side * Math.sin(heading) + ahead * Math.cos(heading)
          if (!routeIsOnSurface(person.route, dogX, dogZ)) throw new Error(`${person.id}'s dog leaves its ${person.route.surface} at ${dogX.toFixed(2)}, ${dogZ.toFixed(2)}`)
        }
      }
    }
    for (const atEnd of [true, false]) {
      const paths = crossingExcursion(person.route, atEnd)
      for (const [index, points] of [paths.outbound, paths.inbound].entries()) {
        const cruise = index === 0 ? [points[1], points[2]] : [points[0], points[1]]
        for (let step = 0; step <= 60; step++) {
          const { x, z, heading } = pathPose(cruise, pathLength(cruise) * step / 60, 1)
          if (!routeIsOnSurface({ surface: 'sidewalk', points: cruise, speed: person.route.speed }, x, z)) throw new Error(`${person.id} leaves the outer sidewalk at ${x.toFixed(2)}, ${z.toFixed(2)}`)
          if (person.dog) {
            const side = person.dog.offset[0] * CHARACTER_SCALE, ahead = person.dog.offset[1] * CHARACTER_SCALE
            const dogX = x + side * Math.cos(heading) + ahead * Math.sin(heading)
            const dogZ = z - side * Math.sin(heading) + ahead * Math.cos(heading)
            if (!routeIsOnSurface({ surface: 'sidewalk', points: cruise, speed: person.route.speed }, dogX, dogZ)) throw new Error(`${person.id}'s dog leaves the outer sidewalk at ${dogX.toFixed(2)}, ${dogZ.toFixed(2)}`)
          }
        }
      }
    }
  }
}

function cloneModel(source: THREE.Object3D) {
  const model = cloneSkeleton(source)
  const materials = new Map<THREE.Material, THREE.Material>()
  model.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    const cloneMaterial = (material: THREE.Material) => {
      let copy = materials.get(material)
      if (!copy) { copy = material.clone(); materials.set(material, copy) }
      return copy
    }
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cloneMaterial) : cloneMaterial(mesh.material)
  })
  return model
}

function makeMaterialsUnique(model: THREE.Object3D) {
  model.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(material => material.clone()) : mesh.material.clone()
  })
}

export function steadyWalkClip(source: THREE.AnimationClip) {
  // The authored limb cycle already alternates opposite arms and legs. Keep its
  // knee, foot, and elbow motion. The route pivot carries the figure while
  // the root, pelvis, spine, shoulders, neck, and head stay in place.
  const tracks = source.tracks.filter(track => !/^(?:Root|pelvis|spine_0[1-3]|neck_0[1-9]|head|clavicle_[lr])\./.test(track.name))
  return new THREE.AnimationClip(`${source.name}_steady`, source.duration, tracks)
}

function makePhone() {
  const phone = new THREE.Group()
  phone.name = 'waiting-phone'
  const shell = new THREE.Mesh(new THREE.BoxGeometry(.13, .23, .018), new THREE.MeshStandardMaterial({ color: '#272b2d', roughness: .48, metalness: .28 }))
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.113, .205), new THREE.MeshPhysicalMaterial({ color: '#121719', roughness: .2, metalness: .08, clearcoat: .7 }))
  screen.position.z = .0105
  shell.castShadow = screen.castShadow = false
  shell.receiveShadow = screen.receiveShadow = false
  phone.add(shell, screen)
  phone.visible = false
  return phone
}

function makeWaitingPose(spec: PersonSpec, model: THREE.Object3D, pivot: THREE.Group): WaitingPose | undefined {
  if (!spec.waiting) return undefined
  const sideName = spec.dog ? 'l' : 'r'
  const upperArm = model.getObjectByName(`upperarm_${sideName}`)
  const lowerArm = model.getObjectByName(`lowerarm_${sideName}`)
  const hand = model.getObjectByName(`hand_${sideName}`)
  const head = model.getObjectByName('head')
  if (!upperArm || !lowerArm || !hand || !head) return undefined
  const phone = spec.waiting === 'phone' ? makePhone() : undefined
  if (phone) pivot.add(phone)
  return { behavior: spec.waiting, upperArm, lowerArm, hand, head, side: sideName === 'l' ? 1 : -1, blend: 0, phone }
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

function updateWaitingPose(actor: Actor, dt: number, walking: boolean) {
  const pose = actor.waitingPose
  if (!pose) return
  pose.blend = THREE.MathUtils.damp(pose.blend, walking ? 0 : 1, 5, dt)
  if (pose.blend < .005) {
    if (pose.phone) pose.phone.visible = false
    return
  }
  actor.pivot.updateWorldMatrix(true, true)
  const head = pose.head.getWorldPosition(new THREE.Vector3())
  const gesture = actor.elapsed * (pose.behavior === 'hair' ? 2.1 : 1.7)
  const offset = pose.behavior === 'phone'
    ? new THREE.Vector3(pose.side * .21, -.43 + Math.sin(gesture) * .015, .27)
    : new THREE.Vector3(pose.side * (.23 + Math.sin(gesture) * .025), .12 + Math.sin(gesture * .6) * .025, .09)
  offset.applyQuaternion(actor.pivot.getWorldQuaternion(new THREE.Quaternion()))
  const target = head.add(offset)
  for (let i = 0; i < 2; i++) {
    rotateBoneToward(pose.upperArm, pose.hand, target, pose.blend * .75)
    rotateBoneToward(pose.lowerArm, pose.hand, target, pose.blend * .75)
  }
  if (pose.phone) {
    pose.phone.visible = pose.blend > .25
    const hand = pose.hand.getWorldPosition(new THREE.Vector3())
    const headPosition = pose.head.getWorldPosition(new THREE.Vector3())
    pose.phone.position.copy(actor.pivot.worldToLocal(hand))
    pose.phone.lookAt(headPosition)
  }
}

function styleMaterials(root: THREE.Object3D, tint: string, skinTone: string) {
  const color = new THREE.Color(tint)
  const skinColor = new THREE.Color(skinTone)
  const processed = new Set<THREE.Material>()
  root.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.castShadow = false
    mesh.receiveShadow = false
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial)) continue
      if (processed.has(material)) continue
      processed.add(material)
      const name = material.name.toLowerCase()
      if (/(\.body$| skin(?:\.\d+)?$)/.test(name)) {
        const rgb = [skinColor.r, skinColor.g, skinColor.b].map(value => value.toFixed(5)).join(', ')
        const previous = material.onBeforeCompile
        material.onBeforeCompile = (shader, renderer) => {
          previous(shader, renderer)
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_fragment>',
            `#include <map_fragment>\nfloat skinLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));\ndiffuseColor.rgb = mix(diffuseColor.rgb, skinLuma * vec3(${rgb}) * 2.0, 0.45);`,
          )
        }
        material.customProgramCacheKey = () => `skin-${skinTone}`
        material.needsUpdate = true
        continue
      }
      if (!/(suit|top|bottom|fabric|trouser|shoe|accessory|lining|backpack|sport|jacket|canvas|citrus|reflective|teal)/.test(name)) continue
      // Keep the source fabric weave and folds while removing saturated garment colors.
      material.color.set('#ffffff')
      const rgb = [color.r, color.g, color.b].map(value => value.toFixed(5)).join(', ')
      const previous = material.onBeforeCompile
      material.onBeforeCompile = (shader, renderer) => {
        previous(shader, renderer)
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>\nfloat clothLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));\ndiffuseColor.rgb = clothLuma * vec3(${rgb}) * 2.5;`,
        )
      }
      material.customProgramCacheKey = () => `neutral-cloth-${tint}`
      material.needsUpdate = true
    }
  })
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
    copy.material = Array.isArray(mesh.material) ? mesh.material.map(material => material.clone()) : mesh.material.clone()
    copy.castShadow = false
    copy.receiveShadow = false
    backpack.add(copy)
  }
  walker.add(backpack)
}

function setDogGait(dog: THREE.Object3D) {
  const uniforms: DogGait[] = []
  dog.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh || !(mesh.material instanceof THREE.MeshStandardMaterial)) return
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.geometry.computeBoundingBox()
    const bounds = mesh.geometry.boundingBox!
    const halfX = (bounds.max.x - bounds.min.x) / 2
    const halfZ = (bounds.max.z - bounds.min.z) / 2
    const centerX = (bounds.min.x + bounds.max.x) / 2
    const centerZ = (bounds.min.z + bounds.max.z) / 2
    const height = bounds.max.y - bounds.min.y
    const phase = { value: 0 }
    const activity = { value: 0 }
    uniforms.push({ phase, activity })
    const material = mesh.material
    const previous = material.onBeforeCompile
    material.onBeforeCompile = (shader, renderer) => {
      previous(shader, renderer)
      shader.uniforms.uDogGait = phase
      shader.uniforms.uDogActivity = activity
      shader.vertexShader = `uniform float uDogGait;\nuniform float uDogActivity;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float dogHeight = (position.y - ${bounds.min.y.toFixed(6)}) / ${height.toFixed(6)};
        float dogLeg = 1.0 - smoothstep(0.13, 0.48, dogHeight);
        float dogSide = position.x < ${centerX.toFixed(6)} ? 0.0 : 3.141593;
        float dogFront = position.z < ${centerZ.toFixed(6)} ? 0.0 : 3.141593;
        float dogStep = uDogGait + dogSide + dogFront;
        transformed.z += sin(dogStep) * ${(halfZ * .09).toFixed(6)} * dogLeg * uDogActivity;
        transformed.y += max(0.0, cos(dogStep)) * ${(height * .035).toFixed(6)} * dogLeg * uDogActivity;
        transformed.x += sin(uDogGait * 0.5) * ${(halfX * .012).toFixed(6)} * (1.0 - dogLeg) * uDogActivity;`,
      )
    }
    material.customProgramCacheKey = () => 'dog-gait-v2'
    material.needsUpdate = true
  })
  return uniforms
}

function makeLeash(collar: THREE.Vector3) {
  const points = [
    new THREE.Vector3(.22, 1.02, .12).multiplyScalar(CHARACTER_SCALE),
    new THREE.Vector3(.42, .78, .27).multiplyScalar(CHARACTER_SCALE),
    new THREE.Vector3(.45, .49, .40).multiplyScalar(CHARACTER_SCALE),
    collar,
  ]
  const curve = new THREE.CatmullRomCurve3(points)
  const leash = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 20, .013 * CHARACTER_SCALE, 5, false),
    new THREE.MeshStandardMaterial({ color: '#393a38', roughness: .96 }),
  )
  leash.name = 'dog-leash'
  leash.castShadow = false
  leash.receiveShadow = false
  return leash
}

export class PedestrianEnsemble {
  readonly group = new THREE.Group()
  private actors: Actor[] = []

  static async load() {
    validateRoutes()
    const ensemble = new PedestrianEnsemble()
    ensemble.group.name = 'pedestrians-and-dog'
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    const modelNames = [...new Set(PEOPLE.map(spec => spec.model))]
    const modelFiles = await Promise.all(modelNames.map(name => loader.loadAsync(`${import.meta.env.BASE_URL}models/pedestrians/${name}.glb`)))
    const loaded = new Map(modelNames.map((name, index) => [name, modelFiles[index]] as const))
    const [dogFile, skateboardFile] = await Promise.all([
      loader.loadAsync(`${import.meta.env.BASE_URL}models/pedestrians/dog.glb`),
      loader.loadAsync(`${import.meta.env.BASE_URL}models/pedestrians/skateboard.glb`),
    ])

    for (let index = 0; index < PEOPLE.length; index++) {
      const spec = PEOPLE[index]
      const gltf = loaded.get(spec.model)!
      const pivot = new THREE.Group()
      pivot.name = spec.id
      pivot.userData = { pedestrianId: spec.id, shadowStudyTime: spec.timeSlot ?? null }
      pivot.position.set(...spec.position)
      pivot.rotation.y = spec.heading
      const model = cloneModel(gltf.scene)
      placeAtGround(model, spec.height * CHARACTER_SCALE)
      if (spec.dog) addBackpack(model, loaded.get('theo')!.scene)
      if (spec.skateboard) model.position.y += .278
      const authoredWalk = THREE.AnimationClip.findByName(gltf.animations, 'Walk_Relaxed')
      const needsProceduralGait = (spec.motion === 'walk' || spec.motion === 'skate') && !authoredWalk
      if (needsProceduralGait) makeMaterialsUnique(model)
      styleMaterials(model, spec.outfit, spec.skinTone)
      const proceduralGait = needsProceduralGait ? attachProceduralGait(model, spec.motion === 'skate' ? 'skate' : 'walk') : undefined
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
        const actionClip = spec.motion === 'walk' && clip ? steadyWalkClip(clip) : clip
        if (crossing) {
          const idleClip = THREE.AnimationClip.findByName(gltf.animations, 'Idle_Standing')
          if (actionClip) walkAction = mixer.clipAction(actionClip)
          if (idleClip) {
            idleAction = mixer.clipAction(idleClip).play()
            idleAction.paused = true
          }
        } else if (actionClip) {
          const action = mixer.clipAction(actionClip).play()
          if (spec.motion === 'walk' && spec.route) action.timeScale = spec.route.speed / 1.05
        }
        if (walkAction && spec.route) walkAction.timeScale = spec.route.speed / 1.05
      }
      const rootBone = model.getObjectByName('Root')
      const actor: Actor = {
        spec, pivot, model, mixer, elapsed: index * .37, heading: spec.heading,
        crossing, sidewalk, walkAction, idleAction, proceduralGait, walking: !crossing && !!spec.route,
        root: rootBone ? { bone: rootBone, restPosition: rootBone.position.clone() } : undefined,
        waitingPose: crossing ? makeWaitingPose(spec, model, pivot) : undefined,
      }
      ensemble.actors.push(actor)

      if (spec.skateboard) {
        const board = cloneModel(skateboardFile.scene)
        board.name = 'riding-skateboard'
        placeAtGround(board, .278)
        board.rotation.y = Math.PI / 2
        board.traverse(object => { object.castShadow = false; object.receiveShadow = false })
        pivot.add(board)
        actor.board = board
      }

      if (spec.dog) {
        const dog = cloneModel(dogFile.scene)
        dog.name = 'walking-dog'
        placeAtGround(dog, .58 * CHARACTER_SCALE)
        const [side, ahead] = spec.dog.offset
        dog.position.set(side * CHARACTER_SCALE, dog.position.y, ahead * CHARACTER_SCALE)
        dog.traverse(object => { object.castShadow = false; object.receiveShadow = false })
        actor.dogGait = setDogGait(dog)
        const collar = new THREE.Vector3(side, .35, ahead).multiplyScalar(CHARACTER_SCALE)
        const leash = makeLeash(collar)
        pivot.add(dog, leash)
        actor.leash = { mesh: leash, hand: model.getObjectByName('hand_r') ?? undefined, collar }
      }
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
      actor.mixer?.update(dt)
      if (actor.proceduralGait) {
        actor.proceduralGait.phase.value += dt * Math.PI * 2 * (spec.route?.speed ?? 1) / 1.05
        actor.proceduralGait.activity.value = THREE.MathUtils.damp(actor.proceduralGait.activity.value, walking ? 1 : 0, 8, dt)
      }
      if (actor.crossing && !walking && actor.root) actor.root.bone.position.copy(actor.root.restPosition)
      updateWaitingPose(actor, dt, walking)
      for (const gait of actor.dogGait ?? []) {
        gait.phase.value = actor.elapsed * 7
        gait.activity.value = walking ? 1 : 0
      }
      if (actor.board) {
        actor.board.rotation.z = Math.sin(actor.elapsed * 3.4) * .018
        actor.model.rotation.x = -.075
        actor.model.rotation.z = 0
      }
      if (actor.leash) {
        pivot.updateWorldMatrix(true, true)
        const hand = actor.leash.hand
          ? pivot.worldToLocal(actor.leash.hand.getWorldPosition(new THREE.Vector3()))
          : new THREE.Vector3(.22, 1.02, .12).multiplyScalar(CHARACTER_SCALE)
        const { collar } = actor.leash
        const curve = new THREE.CatmullRomCurve3([
          hand,
          hand.clone().lerp(collar, .35).add(new THREE.Vector3(0, -.26 * CHARACTER_SCALE, 0)),
          hand.clone().lerp(collar, .7).add(new THREE.Vector3(0, -.34 * CHARACTER_SCALE, 0)),
          collar,
        ])
        actor.leash.mesh.geometry.dispose()
        actor.leash.mesh.geometry = new THREE.TubeGeometry(curve, 20, .013 * CHARACTER_SCALE, 5, false)
      }
    }
  }
}
