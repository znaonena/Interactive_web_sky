import * as THREE from 'three'

const reachDirection = new THREE.Vector3()
const elbowPlane = new THREE.Vector3()

// Solve the elbow position while keeping both arm segments at their original length.
export function solveArmReach(
  shoulder: THREE.Vector3, target: THREE.Vector3, elbowOut: THREE.Vector3,
  upperLength: number, forearmLength: number, elbow: THREE.Vector3, wrist: THREE.Vector3,
) {
  reachDirection.subVectors(target, shoulder)
  const targetDistance = reachDirection.length()
  if (targetDistance < 1e-5) return
  reachDirection.divideScalar(targetDistance)
  const distance = THREE.MathUtils.clamp(targetDistance, Math.abs(upperLength - forearmLength) + .001, upperLength + forearmLength - .001)
  const reachAlong = (upperLength ** 2 - forearmLength ** 2 + distance ** 2) / (2 * distance)
  const reachOut = Math.sqrt(Math.max(0, upperLength ** 2 - reachAlong ** 2))
  elbowPlane.copy(elbowOut).addScaledVector(reachDirection, -elbowOut.dot(reachDirection)).normalize()
  wrist.copy(shoulder).addScaledVector(reachDirection, distance)
  elbow.copy(shoulder).addScaledVector(reachDirection, reachAlong).addScaledVector(elbowPlane, reachOut)
}

export type WalkingGesture = {
  elapsed: number
  nextLook: number
  nextTouch: number
  lookDirection: number
  turn: number
  touch: number
  random: () => number
}

export function createWalkingGesture(index: number): WalkingGesture {
  let seed = index + 29
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  return {
    elapsed: 0, nextLook: 1.4 + (index * .87) % 5.6, nextTouch: 4 + (index * 1.63) % 11,
    lookDirection: index % 2 === 0 ? 1 : -1, turn: 0, touch: 0, random,
  }
}

function gestureEnvelope(time: number, duration: number, rise: number, fall: number) {
  return THREE.MathUtils.smoothstep(time, 0, rise)
    * (1 - THREE.MathUtils.smoothstep(time, duration - fall, duration))
}

export function advanceWalkingGesture(gesture: WalkingGesture, dt: number, walking: boolean) {
  if (walking) gesture.elapsed += dt
  const lookTime = gesture.elapsed - gesture.nextLook
  const touchTime = gesture.elapsed - gesture.nextTouch
  if (lookTime >= 2.1) {
    gesture.nextLook = gesture.elapsed + 3.5 + gesture.random() * 5
    gesture.lookDirection *= -1
  }
  if (touchTime >= 2.05) gesture.nextTouch = gesture.elapsed + 9 + gesture.random() * 12
  const look = walking ? gestureEnvelope(lookTime, 2.1, .55, .65) : 0
  const touch = walking ? gestureEnvelope(touchTime, 2.05, .65, .65) : 0
  gesture.turn = THREE.MathUtils.damp(gesture.turn, look * gesture.lookDirection * .48, 10, dt)
  gesture.touch = THREE.MathUtils.damp(gesture.touch, touch, 10, dt)
  return {
    turn: gesture.turn,
    tilt: gesture.turn * .115,
    touch: gesture.touch,
    brush: gesture.touch * Math.sin(touchTime * 6) * .017,
  }
}
