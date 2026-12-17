import * as THREE from 'three'

export const CROSSWALK_CENTER_DISTANCE = 17
export const CROSSWALK_DEPTH = 10

export type CrossingRoute = {
  from: [number, number]
  to: [number, number]
  lane: number
}

export function crossingPose(route: CrossingRoute, progress: number, forward: boolean, laneOffset = (forward ? 1 : -1) * route.lane) {
  const dx = route.to[0] - route.from[0]
  const dz = route.to[1] - route.from[1]
  const length = Math.hypot(dx, dz)
  // Positive offset is to the right of the route's forward direction.
  const x = THREE.MathUtils.lerp(route.from[0], route.to[0], progress) + dz / length * laneOffset
  const z = THREE.MathUtils.lerp(route.from[1], route.to[1], progress) - dx / length * laneOffset
  const edge = Math.min(progress, 1 - progress)
  const lift = 1 - THREE.MathUtils.smoothstep(edge, 0, .08)
  return { x, z, y: .025 + .315 * lift, heading: Math.atan2(dx * (forward ? 1 : -1), dz * (forward ? 1 : -1)) }
}
