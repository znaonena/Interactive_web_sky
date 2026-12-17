import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { ProjectedLogoShadow, placeSunForShadowTip, projectSunRay, sampleDaylight } from '../src/intersection/sun-interaction.ts'

const projectionY = .075

test('pointer distance and side move lighting through day, dusk, and night smoothly', () => {
  const noon = sampleDaylight(0, 0)
  const morning = sampleDaylight(-.45, 0)
  const afternoon = sampleDaylight(.45, 0)
  const sunrise = sampleDaylight(-.86, 0)
  const sunset = sampleDaylight(.86, 0)
  const night = sampleDaylight(1, 1)

  assert.ok(noon.exposure > morning.exposure && morning.exposure > sunrise.exposure && sunrise.exposure > night.exposure)
  assert.ok(noon.shadowOpacity >= .45 && sunrise.shadowOpacity > noon.shadowOpacity)
  assert.equal(night.shadowOpacity, 0)
  assert.ok(night.background.b > night.background.r, 'night has a cool blue background')
  assert.ok(sunrise.background.b > sunset.background.b, 'sunrise is pinker than sunset')
  assert.ok(sunset.sun.r > sunset.sun.b, 'sunset sunlight is warm')
  assert.notEqual(morning.background.getHex(), afternoon.background.getHex())

  const nearLeft = sampleDaylight(-.001, .6)
  const nearRight = sampleDaylight(.001, .6)
  const colorGap = Math.hypot(
    nearLeft.background.r - nearRight.background.r,
    nearLeft.background.g - nearRight.background.g,
    nearLeft.background.b - nearRight.background.b,
  )
  assert.ok(colorGap < .01, 'crossing the center axis has no color jump')
})

test('sun rays keep ground contact fixed and stretch the shadow at low elevation', () => {
  const foot = new THREE.Vector3(2, projectionY, -1)
  const top = new THREE.Vector3(2, 12, -1)
  const highSun = new THREE.Vector3(-80, 160, 0)
  const lowSun = new THREE.Vector3(-80, 28, 0)
  assert.ok(projectSunRay(foot, highSun, projectionY).distanceTo(foot) < 1e-9)
  assert.ok(projectSunRay(foot, lowSun, projectionY).distanceTo(foot) < 1e-9)
  const shortShadow = projectSunRay(top, highSun, projectionY)
  const longShadow = projectSunRay(top, lowSun, projectionY)
  assert.ok(longShadow.x > shortShadow.x && shortShadow.x > top.x)
})

test('the shadow apex projects to the mouse point while the floating base casts an offset shadow', () => {
  const camera = new THREE.PerspectiveCamera(30, 1440 / 757, .1, 320)
  camera.position.set(-24, 76, 82)
  camera.lookAt(0, 6, 0)
  camera.updateMatrixWorld()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), -projectionY)
  const raycaster = new THREE.Raycaster()
  const tip = new THREE.Vector3(-.6, 12.8 + .65, 0)
  const foot = new THREE.Vector3(1, .65, 0)
  let centerDistance = 0, edgeDistance = 0

  for (const [index, mouse] of [new THREE.Vector2(0, 0), new THREE.Vector2(-.8, .25), new THREE.Vector2(.75, -.45)].entries()) {
    raycaster.setFromCamera(mouse, camera)
    const cursorGround = raycaster.ray.intersectPlane(ground, new THREE.Vector3())!
    const sun = placeSunForShadowTip(tip, cursorGround)
    const projectedTip = projectSunRay(tip, sun, projectionY)
    const screenTip = projectedTip.clone().project(camera)
    assert.ok(Math.abs(screenTip.x - mouse.x) < 1e-6)
    assert.ok(Math.abs(screenTip.y - mouse.y) < 1e-6)
    const baseOnGround = new THREE.Vector3(foot.x, projectionY, foot.z)
    assert.ok(projectSunRay(foot, sun, projectionY).distanceTo(baseOnGround) > 0)
    if (index === 0) centerDistance = projectedTip.distanceTo(new THREE.Vector3(tip.x, projectionY, tip.z))
    if (index === 1) edgeDistance = projectedTip.distanceTo(new THREE.Vector3(tip.x, projectionY, tip.z))
  }
  assert.ok(edgeDistance > centerDistance, 'the shadow length grows away from the screen center')
})

test('the same projection follows a sun ray across the wall, roof and ground', t => {
  const shape = new THREE.Shape()
  shape.moveTo(-1, .225); shape.lineTo(1, 0); shape.lineTo(1, 2); shape.lineTo(-1, 2); shape.closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 1, .3, 0, Math.PI * 2, true)
  shape.holes.push(hole)
  const fill = t.mock.fn()
  const context = { setTransform() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill }
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { createElement: () => ({ getContext: () => context }) },
  })
  t.after(() => { Reflect.deleteProperty(globalThis, 'document') })

  const logo = new THREE.Group()
  logo.position.set(1, .2, -2)
  logo.scale.setScalar(3)
  const shadow = new ProjectedLogoShadow(shape, logo)
  t.after(() => shadow.dispose())
  assert.equal(fill.mock.calls[0].arguments[0], 'evenodd', 'holes remain clear in the mask')
  assert.ok(Math.abs(shadow.apex.y - (logo.position.y + 6)) < 1e-9)

  const wall = new THREE.MeshStandardMaterial()
  const roof = new THREE.MeshStandardMaterial()
  const road = new THREE.MeshStandardMaterial()
  const scene = new THREE.Scene()
  scene.add(new THREE.Mesh(undefined, wall), new THREE.Mesh(undefined, roof), new THREE.Mesh(undefined, road))
  shadow.receiveOn(scene)
  logo.position.y += .22
  shadow.syncPose(logo)
  assert.ok(Math.abs(shadow.apex.y - (logo.position.y + 6)) < 1e-9)
  const sun = new THREE.Vector3(0, 12 + projectionY, 5)
  const cursor = projectSunRay(shadow.apex, sun, projectionY)
  shadow.update(sun, cursor, .5, 0)

  for (const [material, height] of [[wall, 2], [roof, 1], [road, 0]] as const) {
    const shader = {
      uniforms: {}, vertexShader: '#include <project_vertex>', fragmentShader: '#include <colorspace_fragment>',
    } as Parameters<typeof material.onBeforeCompile>[0]
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    assert.deepEqual(shader.uniforms.logoShadowCursor.value, cursor)
    const fromWorld = shader.uniforms.logoShadowFromWorld.value as THREE.Matrix4
    const maskCenter = logo.localToWorld(new THREE.Vector3(0, 1, 0)).applyMatrix4(fromWorld)
    assert.ok(maskCenter.distanceTo(new THREE.Vector3(.5, .5, 0)) < 1e-9)
    const light = (shader.uniforms.logoShadowLights.value as THREE.Vector3[])[0]
    const surface = projectSunRay(shadow.apex, sun, projectionY + height).applyMatrix4(fromWorld)
    assert.ok(light.z * surface.z < 0, 'the receiver is behind the logo plane')
    const point = light.clone().lerp(surface, light.z / (light.z - surface.z))
    assert.ok(point.distanceTo(shadow.apex.clone().applyMatrix4(fromWorld)) < 1e-9)
  }
})
