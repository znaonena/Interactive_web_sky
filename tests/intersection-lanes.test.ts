import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { crossingPose } from '../src/intersection/crossing.ts'
import { PedestrianEnsemble, validateRoutes } from '../src/intersection/pedestrians.ts'
import { closestPathDistance, crossingExcursion, pathLength, pathPose, sidewalkRoute } from '../src/intersection/routes.ts'
import { signalState } from '../src/intersection/traffic.ts'
import { TRUCK_PARKING, TRUCK_PARKING_END } from '../src/intersection/truck-parking.ts'

test('opposing pedestrians keep to their right on horizontal and vertical crossings', () => {
  const horizontal = { from: [-12.2, -17] as [number, number], to: [12.2, -17] as [number, number], lane: .8 }
  const vertical = { from: [-17, -12.2] as [number, number], to: [-17, 12.2] as [number, number], lane: .8 }

  for (const progress of [0, .25, .5, .75, 1]) {
    const eastbound = crossingPose(horizontal, progress, true)
    const westbound = crossingPose(horizontal, progress, false)
    assert.ok(eastbound.z < -17 && westbound.z > -17)
    assert.ok(westbound.z - eastbound.z >= 1.6 - 1e-9)

    const northbound = crossingPose(vertical, progress, true)
    const southbound = crossingPose(vertical, progress, false)
    assert.ok(northbound.x > -17 && southbound.x < -17)
    assert.ok(northbound.x - southbound.x >= 1.6 - 1e-9)
  }
})

test('every pedestrian route remains inside its crossing or sidewalk', () => {
  assert.doesNotThrow(validateRoutes)
})

test('sidewalk routes reach two distant street edges and connect to their starting positions', () => {
  for (const start of [[-16, -16], [16, -16], [-16, 16], [16, 16]] as [number, number][]) {
    const route = sidewalkRoute(start, 1)
    const first = route.points[0], last = route.points.at(-1)!
    assert.ok(Math.abs(first[0]) >= 55)
    assert.ok(Math.abs(last[1]) >= 55)
    assert.ok(pathLength(route.points) > 70)
    const nearest = pathPose(route.points, closestPathDistance(route.points, start), 1)
    assert.ok(Math.hypot(nearest.x - start[0], nearest.z - start[1]) < 8)
  }
})

test('crossing walkers continue into the street and return to the opposite walking lane', () => {
  const route = { from: [-12.2, -17] as [number, number], to: [12.2, -17] as [number, number], lane: .85 }
  for (const atEnd of [true, false]) {
    const paths = crossingExcursion(route, atEnd)
    const arrival = crossingPose(route, atEnd ? 1 : 0, atEnd)
    const departure = crossingPose(route, atEnd ? 1 : 0, !atEnd)
    assert.deepEqual(paths.outbound[0], [arrival.x, arrival.z])
    assert.deepEqual(paths.outbound.at(-1), paths.inbound[0])
    assert.deepEqual(paths.inbound.at(-1), [departure.x, departure.z])
    assert.ok(Math.abs(paths.outbound.at(-1)![0]) >= 55)
  }
})

test('walkers on the sidewalk and from the crossing stay behind the truck parking bays', () => {
  const sidewalk = sidewalkRoute([22, -14.5], 1)
  const crossing = { from: [-12.2, -17] as [number, number], to: [12.2, -17] as [number, number], lane: .85 }
  const { outbound, inbound } = crossingExcursion(crossing, true)
  for (const points of [sidewalk.points, outbound, inbound]) {
    const alongBay = [pathPose(points, closestPathDistance(points, [30, -16]), 1),
      pathPose(points, closestPathDistance(points, [50, -16]), 1)]
    assert.ok(alongBay.every(point => point.z < -TRUCK_PARKING.sidewalkEdge))
    assert.ok(points.some(point => point[0] > TRUCK_PARKING_END))
  }
})

test('a crossing walker leaves the frame, returns to the curb, then crosses back on green', () => {
  const ensemble = new PedestrianEnsemble()
  const pivot = new THREE.Group()
  const crossing = { atEnd: false, startTime: null as number | null, lastWindow: -1, delay: .4, stage: 'waiting', distance: 0 }
  const actor = {
    spec: { route: { surface: 'crosswalk', from: [12.2, -17], to: [-12.2, -17], speed: .82, lane: .75 } },
    pivot, model: new THREE.Group(), elapsed: 0, heading: -Math.PI / 2, crossing, walking: false,
  }
  ;(ensemble as unknown as { actors: unknown[] }).actors = [actor]
  let exited = false, returned = false, crossedBack = false
  for (let step = 0; step < 3200; step++) {
    ensemble.update(.05, 56 + step * .05)
    if (pivot.position.x < -79) exited = true
    if (exited && crossing.stage === 'waiting' && Math.abs(pivot.position.x + 12.2) < .01) returned = true
    if (returned && crossing.stage === 'crossing' && pivot.position.x > -11) crossedBack = true
  }
  assert.ok(exited)
  assert.ok(returned)
  assert.ok(crossedBack)
})

test('a crossing walker starts and remains on the crossing only during its green signal', () => {
  const ensemble = new PedestrianEnsemble()
  const crossing = { atEnd: false, startTime: null as number | null, lastWindow: -1, delay: 0, stage: 'waiting', distance: 0 }
  const actor = {
    spec: { route: { surface: 'crosswalk', from: [-12.2, -17], to: [12.2, -17], speed: 1, lane: .75 } },
    pivot: new THREE.Group(), model: new THREE.Group(), elapsed: 0, heading: Math.PI / 2, crossing, walking: false,
  }
  ;(ensemble as unknown as { actors: unknown[] }).actors = [actor]
  let started = false
  let finished = false
  for (let step = 0; step < 680; step++) {
    const seconds = 56 + step * .05
    const wasCrossing = crossing.stage === 'crossing'
    ensemble.update(.05, seconds)
    if (crossing.stage === 'crossing') {
      started = true
      assert.equal(signalState(seconds).pedestrianGreenAxis, 'x')
    }
    if (wasCrossing && crossing.stage !== 'crossing') finished = true
  }
  assert.ok(started)
  assert.ok(finished)
})

test('a sidewalk walker exits and later reenters without resetting position', () => {
  const ensemble = new PedestrianEnsemble()
  const pivot = new THREE.Group()
  const route = sidewalkRoute([-24, 15.3], .97)
  const distance = closestPathDistance(route.points, [-24, 15.3])
  const nearest = pathPose(route.points, distance, 1)
  const actor = {
    spec: { route }, pivot, model: new THREE.Group(), elapsed: 0, heading: 0, walking: true,
    sidewalk: { distance, direction: 1, entryFrom: [-24, 15.3], entryTo: [nearest.x, nearest.z], entryLength: 0, entryTraveled: 0 },
  }
  ;(ensemble as unknown as { actors: unknown[] }).actors = [actor]
  let exited = false, reentered = false
  for (let step = 0; step < 2400; step++) {
    ensemble.update(.05, step * .05)
    if (pivot.position.z > 50) exited = true
    if (exited && Math.hypot(pivot.position.x + 24, pivot.position.z - 15.3) < 1) reentered = true
  }
  assert.ok(exited)
  assert.ok(reentered)
})
