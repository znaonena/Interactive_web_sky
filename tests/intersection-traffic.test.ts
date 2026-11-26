import assert from 'node:assert/strict'
import test from 'node:test'
import { ALL_RED_SECONDS, GREEN_SECONDS, SCENE_TRAFFIC_OFFSET_SECONDS, SIGNAL_PHASE_SECONDS, canStartCrossing, cornerSignalState, signalState } from '../src/intersection/traffic.ts'

test('orthogonal signal phases alternate every 30 seconds with an all-red clearance', () => {
  assert.equal(SIGNAL_PHASE_SECONDS, 30)
  assert.equal(ALL_RED_SECONDS, 2)
  assert.equal(GREEN_SECONDS, 28)
  assert.equal(signalState(0).pedestrianGreenAxis, 'x')
  assert.equal(signalState(27.999).pedestrianGreenAxis, 'x')
  assert.equal(signalState(28).pedestrianGreenAxis, null)
  assert.equal(signalState(29.999).vehicleGreenAxis, null)
  assert.equal(signalState(30).pedestrianGreenAxis, 'z')
  assert.equal(signalState(58).vehicleGreenAxis, null)
  assert.equal(signalState(60).pedestrianGreenAxis, 'x')
  for (let seconds = 0; seconds < 120; seconds += .25) {
    const state = signalState(seconds)
    assert.equal(state.vehicleGreenAxis, state.pedestrianGreenAxis)
    for (let corner = 0; corner < 4; corner++) {
      const fixture = cornerSignalState(corner, seconds)
      assert.equal(fixture.pedestrianGreen && fixture.vehicleGreen, false)
    }
  }
  assert.deepEqual(cornerSignalState(0, 0), { pedestrianGreen: true, vehicleGreen: false })
  assert.deepEqual(cornerSignalState(1, 0), { pedestrianGreen: false, vehicleGreen: true })
  assert.deepEqual(cornerSignalState(0, 30), { pedestrianGreen: false, vehicleGreen: true })
  assert.deepEqual(cornerSignalState(1, 30), { pedestrianGreen: true, vehicleGreen: false })
})

test('pedestrians start only on their green with enough time to reach the opposite curb', () => {
  const crossingSeconds = 14
  assert.equal(canStartCrossing('x', crossingSeconds, 0), true)
  assert.equal(canStartCrossing('z', crossingSeconds, 0), false)
  assert.equal(canStartCrossing('x', crossingSeconds, 12), true)
  assert.equal(canStartCrossing('x', crossingSeconds, 13.5), false)
  assert.equal(canStartCrossing('x', crossingSeconds, 29), false)
  assert.equal(canStartCrossing('z', crossingSeconds, 30, 2), false)
  assert.equal(canStartCrossing('z', crossingSeconds, 32, 2), true)
})

test('the right-side dog walker waits for the opening signal change before crossing', () => {
  const crossingSeconds = 24.4 / (.82 * 2)
  assert.equal(signalState(SCENE_TRAFFIC_OFFSET_SECONDS).pedestrianGreenAxis, 'z')
  assert.equal(canStartCrossing('x', crossingSeconds, SCENE_TRAFFIC_OFFSET_SECONDS), false)
  assert.equal(canStartCrossing('x', crossingSeconds, SCENE_TRAFFIC_OFFSET_SECONDS + 4), true)
  assert.equal(canStartCrossing('x', crossingSeconds, SCENE_TRAFFIC_OFFSET_SECONDS + 4, .4), false)
  assert.equal(canStartCrossing('x', crossingSeconds, SCENE_TRAFFIC_OFFSET_SECONDS + 4.5, .4), true)
})
