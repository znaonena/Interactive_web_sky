import * as THREE from 'three'
import { crossingPose } from './crossing.ts'
import type { CrossingRoute } from './crossing.ts'
import { TRUCK_PARKING, TRUCK_PARKING_END } from './truck-parking.ts'

export type Point = [number, number]
export type SidewalkRoute = { surface: 'sidewalk'; points: Point[]; speed: number }

export const SIDEWALK_OUTER_EDGE = 18.5
const CORNER = SIDEWALK_OUTER_EDGE - 1.5
const SIDEWALK_LANE = 15.5
const OFFSCREEN_X = { positive: 55, negative: -80 }
const OFFSCREEN_Z = { positive: 55, negative: -90 }

export function offscreenCoordinate(axis: 'x' | 'z', sign: number) {
  const ends = axis === 'x' ? OFFSCREEN_X : OFFSCREEN_Z
  return sign > 0 ? ends.positive : ends.negative
}

function sidewalkEndAlongX(lane: number, xSide: number, zSide: number): Point {
  if (xSide > 0 && zSide < 0) {
    return [TRUCK_PARKING_END + 12, -Math.max(lane, (TRUCK_PARKING.sidewalkEdge + SIDEWALK_OUTER_EDGE) / 2)]
  }
  return [offscreenCoordinate('x', xSide), zSide * lane]
}

export function sidewalkRoute(start: Point, speed: number): SidewalkRoute {
  const sx = Math.sign(start[0]) || 1
  const sz = Math.sign(start[1]) || 1
  const lane = THREE.MathUtils.clamp(Math.min(Math.abs(start[0]), Math.abs(start[1])), 14.5, 16.5)
  const eastWestEnd = sidewalkEndAlongX(lane, sx, sz)
  return {
    surface: 'sidewalk', speed,
    points: [
      eastWestEnd,
      [sx * CORNER, eastWestEnd[1]],
      [sx * CORNER, sz * CORNER],
      [sx * lane, sz * CORNER],
      [sx * lane, offscreenCoordinate('z', sz)],
    ],
  }
}

export function pathLength(points: Point[]) {
  let length = 0
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return length
}

export function pathPose(points: Point[], distance: number, direction: 1 | -1) {
  let remaining = THREE.MathUtils.clamp(distance, 0, pathLength(points))
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], to = points[i]
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    if (remaining <= length || i === points.length - 1) {
      const t = length ? remaining / length : 0
      return {
        x: THREE.MathUtils.lerp(from[0], to[0], t),
        z: THREE.MathUtils.lerp(from[1], to[1], t),
        heading: Math.atan2((to[0] - from[0]) * direction, (to[1] - from[1]) * direction),
      }
    }
    remaining -= length
  }
  throw new Error('A walking path needs at least two points')
}

export function closestPathDistance(points: Point[], position: Point) {
  let bestDistance = 0, bestSeparation = Infinity, elapsed = 0
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], to = points[i]
    const dx = to[0] - from[0], dz = to[1] - from[1]
    const lengthSquared = dx * dx + dz * dz
    const t = lengthSquared ? THREE.MathUtils.clamp(((position[0] - from[0]) * dx + (position[1] - from[1]) * dz) / lengthSquared, 0, 1) : 0
    const px = from[0] + dx * t, pz = from[1] + dz * t
    const separation = Math.hypot(position[0] - px, position[1] - pz)
    if (separation < bestSeparation) { bestSeparation = separation; bestDistance = elapsed + Math.sqrt(lengthSquared) * t }
    elapsed += Math.sqrt(lengthSquared)
  }
  return bestDistance
}

export function crossingExcursion(route: CrossingRoute, atEnd: boolean) {
  const progress = atEnd ? 1 : 0
  const arrival = crossingPose(route, progress, atEnd)
  const departure = crossingPose(route, progress, !atEnd)
  const horizontal = Math.abs(route.to[0] - route.from[0]) > Math.abs(route.to[1] - route.from[1])
  const endpoint = atEnd ? route.to : route.from
  const outward = Math.sign(horizontal ? endpoint[0] : endpoint[1]) || 1
  const side = Math.sign(horizontal ? endpoint[1] : endpoint[0]) || 1
  const far: Point = horizontal
    ? sidewalkEndAlongX(SIDEWALK_LANE, outward, side)
    : [side * SIDEWALK_LANE, offscreenCoordinate('z', outward)]
  const corner: Point = horizontal
    ? [outward * 22, far[1]]
    : [side * SIDEWALK_LANE, outward * 22]
  return {
    outbound: [[arrival.x, arrival.z], corner, far] as Point[],
    inbound: [far, corner, [departure.x, departure.z]] as Point[],
  }
}
