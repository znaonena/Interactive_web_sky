import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { CarEnsemble } from '../src/intersection/cars.ts'
import { advanceVehicleLane, routePosition, VEHICLE_STOP } from '../src/intersection/vehicle-motion.ts'
import { CAMERA_FOV, CAMERA_POSITION, CAMERA_TARGET } from '../src/intersection/urban.ts'

test('vehicles wait before the crosswalk, then proceed on their green', () => {
  const car = [{ distance: VEHICLE_STOP - .2, speed: 7 }]
  advanceVehicleLane(car, 'x', .1, 56)
  assert.equal(routePosition(car[0].distance), VEHICLE_STOP)
  advanceVehicleLane(car, 'x', .1, 60)
  assert.ok(routePosition(car[0].distance) > VEHICLE_STOP)
  const committed = car[0].distance
  advanceVehicleLane(car, 'x', .1, 89)
  assert.ok(car[0].distance > committed, 'a car already crossing must clear the junction')
})

test('cars accelerate at different rates after a signal turns green', () => {
  const slow = [{ distance: VEHICLE_STOP - .2, speed: 5.4, acceleration: 2.1, currentSpeed: 5.4 }]
  const fast = [{ distance: VEHICLE_STOP - .2, speed: 8.6, acceleration: 4, currentSpeed: 8.6 }]
  for (const cars of [slow, fast]) {
    advanceVehicleLane(cars, 'x', .1, 56)
    advanceVehicleLane(cars, 'x', .1, 56.1)
    assert.ok(Math.abs(cars[0].distance - VEHICLE_STOP) < 1e-8)
    assert.equal(cars[0].currentSpeed, 0)
  }
  for (let step = 0; step < 40; step++) {
    const seconds = 60 + step * .05
    advanceVehicleLane(slow, 'x', .05, seconds)
    advanceVehicleLane(fast, 'x', .05, seconds)
  }
  assert.ok(fast[0].distance > slow[0].distance + 3)
  assert.ok(fast[0].currentSpeed > slow[0].currentSpeed)
})

test('cars follow each other without overlap and loop beyond the street edges', () => {
  const cars = [
    { distance: -104, speed: 7.3 },
    { distance: -49, speed: 7.2 },
    { distance: 6, speed: 7.1 },
    { distance: 61, speed: 7 },
  ]
  let wrapped = false
  for (let step = 0; step < 3600; step++) {
    const before = cars[3].distance
    advanceVehicleLane(cars, 'z', .05, 56 + step * .05)
    wrapped ||= routePosition(cars[3].distance) < routePosition(before) - 100
    for (let i = 0; i < cars.length; i++) {
      const leader = i === cars.length - 1 ? cars[0].distance + 220 : cars[i + 1].distance
      assert.ok(leader - cars[i].distance >= 8.5 - 1e-7)
    }
  }
  assert.ok(wrapped)
})

test('ten cars stay in frame as traffic enters and leaves on wide and narrow screens', () => {
  for (const aspect of [1440 / 900, 1440 / 757, .6]) {
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, aspect, .1, 320)
    camera.position.copy(CAMERA_POSITION)
    camera.lookAt(CAMERA_TARGET)
    camera.updateMatrixWorld()
    const cars = new CarEnsemble(camera)
    assert.equal(cars.group.children.length, 10)
    for (let frame = 0; frame < 2400; frame++) {
      cars.update(.05, 56 + frame * .05)
      if (frame % 20 !== 0) continue
      const visible = cars.group.children.filter(car => {
        const point = car.position.clone().project(camera)
        return Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z > -1 && point.z < 1
      }).length
      assert.equal(visible, 10, `aspect ${aspect}, second ${frame / 20}`)
    }
  }
})

test('a departing car remains rendered until its whole body clears the camera', () => {
  const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1440 / 757, .1, 320)
  camera.position.copy(CAMERA_POSITION)
  camera.lookAt(CAMERA_TARGET)
  camera.updateMatrixWorld()
  const cars = new CarEnsemble(camera)
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
  const previous = new Set<THREE.Object3D>()
  let appeared = 0
  let departed = 0
  for (let frame = 0; frame < 2400; frame++) {
    cars.update(.05, 56 + frame * .05)
    const exiting = new Set(cars.group.children.filter(car => car.name.endsWith('-exit')))
    for (const car of exiting) {
      assert.ok(frustum.intersectsBox(new THREE.Box3().setFromObject(car)), 'a visible departing car was removed too early')
      if (!previous.has(car)) appeared++
    }
    for (const car of previous) if (!exiting.has(car)) {
      assert.equal(frustum.intersectsBox(new THREE.Box3().setFromObject(car)), false, 'a car disappeared before clearing the frame')
      departed++
    }
    previous.clear()
    exiting.forEach(car => previous.add(car))
  }
  assert.ok(appeared > 0)
  assert.ok(departed > 0)
})
