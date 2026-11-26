import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { PedestrianEnsemble, steadyWalkClip } from '../src/intersection/pedestrians.ts'
import { attachProceduralGait } from '../src/intersection/procedural-gait.ts'
import { sidewalkRoute } from '../src/intersection/routes.ts'

test('walking clips keep limb motion and lock the torso and root', () => {
  const times = [0, 1]
  const identity = [0, 0, 0, 1, 0, 0, 0, 1]
  const clip = new THREE.AnimationClip('walk', 1, [
    new THREE.VectorKeyframeTrack('Root.position', times, [0, 0, 0, 0, .1, 0]),
    new THREE.QuaternionKeyframeTrack('pelvis.quaternion', times, identity),
    new THREE.QuaternionKeyframeTrack('spine_01.quaternion', times, identity),
    new THREE.QuaternionKeyframeTrack('clavicle_l.quaternion', times, identity),
    new THREE.QuaternionKeyframeTrack('thigh_l.quaternion', times, identity),
    new THREE.QuaternionKeyframeTrack('upperarm_r.quaternion', times, identity),
  ])
  assert.deepEqual(steadyWalkClip(clip).tracks.map(track => track.name), ['thigh_l.quaternion', 'upperarm_r.quaternion'])
})

test('figures without a skeleton receive independently animated limbs with a fixed torso', () => {
  const material = new THREE.MeshStandardMaterial()
  const model = new THREE.Group()
  model.add(new THREE.Mesh(new THREE.BoxGeometry(.8, 2, .4), material))
  const gait = attachProceduralGait(model)
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: '#include <begin_vertex>', fragmentShader: '' }
  material.onBeforeCompile(shader as never, {} as never)
  assert.equal(shader.uniforms.uWalkerPhase, gait.phase)
  assert.equal(shader.uniforms.uWalkerActivity, gait.activity)
  assert.match(shader.vertexShader, /gaitLegAngle/)
  assert.match(shader.vertexShader, /gaitArmAngle/)
  assert.match(shader.vertexShader, /1\.0 - smoothstep\(0\.38, 0\.50, gaitY\)/)
})

test('the gait phase advances whenever a static figure moves along a sidewalk', () => {
  const ensemble = new PedestrianEnsemble()
  const model = new THREE.Group()
  model.add(new THREE.Mesh(new THREE.BoxGeometry(.8, 2, .4), new THREE.MeshStandardMaterial()))
  const gait = attachProceduralGait(model)
  const route = sidewalkRoute([-24, 15.3], 1)
  const actor = {
    spec: { route }, pivot: new THREE.Group(), model, elapsed: 0, heading: 0, walking: true, proceduralGait: gait,
    sidewalk: { distance: 0, direction: 1, entryFrom: [-80, 15.3], entryTo: [-80, 15.3], entryLength: 0, entryTraveled: 0 },
  }
  ;(ensemble as unknown as { actors: unknown[] }).actors = [actor]
  ensemble.update(.05, 0)
  const firstPhase = gait.phase.value
  ensemble.update(.05, .05)
  assert.ok(gait.phase.value > firstPhase)
  assert.ok(gait.activity.value > 0)
})
