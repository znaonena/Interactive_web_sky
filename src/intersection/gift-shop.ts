import { graphicFrame } from './graphic-focus.ts'
import * as THREE from 'three'
import { makeConcrete } from './concrete-material.ts'
import { createFrostedSignMaterial } from './gift-shop-sign-material.ts'
import { createGiftShopStandingSign } from './gift-shop-standing-sign.ts'
import { createFeatheredSignGlow, HOVER_GLOW_COLOR, HOVER_GLOW_OPACITY, HOVER_GLOW_REACH } from './hover-glow.ts'

const signAspect = 2048 / 922

export function createCornerGiftShop(
  sidewalkEdge: number, signTexture: THREE.Texture, standingSignTexture?: THREE.Texture, glowScale = 1, graffiti?: THREE.Texture,
  posters?: { print: THREE.Texture; relief: THREE.Texture },
) {
  // The storefront is modeled on local +Z and faces the sidewalk on world -X.
  const width = 22, depth = 24
  const building = new THREE.Group()
  building.name = 'corner-building'
  building.position.set(sidewalkEdge + depth / 2 + 2.3, 0, -sidewalkEdge - width / 2 - 1.35)
  building.rotation.y = -Math.PI / 2
  building.userData.facade = 'gift-shop'
  const front = depth / 2
  const back = front - depth
  const center = (front + back) / 2
  const half = width / 2
  const entryWidth = 12.5
  const facadeLift = .85
  const entryHeight = 4.55 + facadeLift
  const signWidth = entryWidth - .5
  const signHeight = signWidth / signAspect
  const signY = entryHeight + .20 + signHeight / 2
  const signFrameWidth = signWidth + .26
  const signFrameHeight = signHeight + .24
  const glowReach = HOVER_GLOW_REACH * glowScale
  const roofHeight = signY + signFrameHeight / 2
  const roofThickness = .26
  const wallHeight = roofHeight - roofThickness
  const right = half - .85
  const left = right - entryWidth
  const entryCenter = (left + right) / 2
  const stairWidth = 4.4
  const stairLeft = -half + .95
  const stairRight = stairLeft + stairWidth
  const stairX = (stairLeft + stairRight) / 2
  const stairEntryHeight = 4.42
  const upperFloor = 6.9
  const landing = .18
  const steps = Math.round((upperFloor - landing) / .34)
  const treadDepth = .52
  const rise = (upperFloor - landing) / steps
  const stairStart = front - .25
  const stairEnd = stairStart - steps * treadDepth
  const stairwellFront = stairEnd + 3.05 * treadDepth / rise + .25
  const concrete = makeConcrete()
  const finish = (color: string, roughness = .83, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const roof = concrete.clone()
  roof.color.set('#979289')
  roof.bumpScale = .08
  const repair = finish('#9d978a')
  const iron = finish('#565a56', .57, .55)
  const ribs = finish('#81847d', .49, .48)
  const recess = finish('#292a25')
  const floor = finish('#706e62')
  const tile = finish('#747263')
  const darkTile = finish('#505247')
  const green = finish('#345c50', .72)
  const blue = finish('#2b414f', .65)
  const stoolPaint = finish('#56888a', .55, .24)

  function box(w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent = building) {
    const geometry = new THREE.BoxGeometry(w, h, d)
    if (material === concrete || material === roof) {
      const uv = geometry.getAttribute('uv')
      const vertices = geometry.getAttribute('position')
      for (let i = 0; i < vertices.count; i++) {
        const face = Math.floor(i / 4)
        const px = vertices.getX(i) + x, py = vertices.getY(i) + y, pz = vertices.getZ(i) + z
        uv.setXY(i, (face < 2 ? pz : px) / 7.5, (face === 2 || face === 3 ? pz : py) / 7.5)
      }
    }
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  box(width, wallHeight, .42, 0, wallHeight / 2, back + .21, concrete).name = 'building-body'
  box(.48, wallHeight, depth, -half + .24, wallHeight / 2, center, concrete)
  const rightWall = box(.48, wallHeight, depth, half - .24, wallHeight / 2, center, concrete)
  rightWall.name = 'gift-shop-right-wall'
  const graffitiHovered = { value: false }
  if (graffiti) {
    const positions = rightWall.geometry.getAttribute('position')
    const normals = rightWall.geometry.getAttribute('normal')
    const paintUv = new THREE.Float32BufferAttribute(new Float32Array(positions.count * 3), 3)
    // The artwork canvas matches the wall aspect and includes its own margins.
    for (let i = 0; i < positions.count; i++) {
      const u = .5 - positions.getZ(i) / depth
      const v = .5 + positions.getY(i) / wallHeight
      paintUv.setXYZ(i, u, v, Number(normals.getX(i) > .5))
    }
    rightWall.geometry.setAttribute('paintUv', paintUv)
    rightWall.material = concrete.clone()
    rightWall.material.onBeforeCompile = shader => {
      shader.uniforms.graffiti = { value: graffiti }
      shader.uniforms.graffitiHovered = graffitiHovered
      shader.uniforms.graffitiGlowColor = { value: new THREE.Color(HOVER_GLOW_COLOR) }
      shader.uniforms.graffitiGlowOpacity = { value: HOVER_GLOW_OPACITY }
      shader.uniforms.graffitiGlowReachU = { value: glowReach / depth }
      shader.vertexShader = `attribute vec3 paintUv;\nvarying vec3 vPaintUv;\n${shader.vertexShader}`
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n vPaintUv = paintUv;')
      shader.fragmentShader = `uniform sampler2D graffiti;
        uniform bool graffitiHovered;
        uniform vec3 graffitiGlowColor;
        uniform float graffitiGlowOpacity;
        uniform float graffitiGlowReachU;
        varying vec3 vPaintUv;
        ${shader.fragmentShader}`
        .replace('#include <common>', `#include <common>
          float sprayHash( vec2 cell ) {
            return fract( sin( dot( cell, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
          }
          float sprayNoise( vec2 point ) {
            vec2 cell = floor( point );
            vec2 blend = smoothstep( vec2( 0.0 ), vec2( 1.0 ), fract( point ) );
            float lower = mix( sprayHash( cell ), sprayHash( cell + vec2( 1.0, 0.0 ) ), blend.x );
            float upper = mix( sprayHash( cell + vec2( 0.0, 1.0 ) ), sprayHash( cell + vec2( 1.0, 1.0 ) ), blend.x );
            return mix( lower, upper, blend.y );
          }
        `)
        .replace('#include <map_fragment>', `#include <map_fragment>
          if ( vPaintUv.z > .5 ) {
            vec2 wallPoint = vPaintUv.xy * vec2( 2.21, 1.0 );
            vec2 drift = vec2( sprayNoise( wallPoint * 19.0 ), sprayNoise( wallPoint * 17.0 + 11.7 ) ) - .5;
            vec4 ink = texture2D( graffiti, vPaintUv.xy );
            float coverage = ink.a;
            float displaced = texture2D( graffiti, vPaintUv.xy + drift * vec2( .022, .048 ) ).a;
            // Vary the drift and density of the aerosol while keeping the dark stroke in place.
            float mist = mix( coverage, displaced, .72 );
            float overspray = smoothstep( .016, .11, mist ) * ( 1.0 - smoothstep( .25, .65, coverage ) );
            float patches = sprayNoise( wallPoint * 24.0 + 23.8 );
            float granules = sprayNoise( wallPoint * 143.0 );
            float density = smoothstep( .22, .80, .74 * patches + .26 * granules );
            float paint = mix( coverage, 1.0, overspray * mix( .055, .56, density ) );
            vec3 pigment = max( ink.rgb, vec3( .024, .021, .018 ) );
            diffuseColor.rgb *= mix( vec3( 1.0 ), pigment, paint );
          }
        `)
        .replace('#include <fog_fragment>', `#include <fog_fragment>
          if ( graffitiHovered && vPaintUv.z > .5 ) {
            float reachTexels = graffitiGlowReachU * float( textureSize( graffiti, 0 ).x );
            float lod = log2( max( 1.0, reachTexels ) );
            float halo = textureLod( graffiti, vPaintUv.xy, lod - 1.0 ).a;
            float outside = 1.0 - texture2D( graffiti, vPaintUv.xy ).a;
            float opacity = graffitiGlowOpacity * min( 2.0 * halo, 1.0 ) * outside;
            // Match the truck and paper outlines' unlit alpha blend after tone mapping.
            vec3 glow = linearToOutputTexel( vec4( graffitiGlowColor, 1.0 ) ).rgb;
            gl_FragColor.rgb = mix( gl_FragColor.rgb, glow, opacity );
          }
        `)
    }
  }
  if (posters) {
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(depth, wallHeight), new THREE.MeshStandardMaterial({
      map: posters.print, bumpMap: posters.relief, bumpScale: .045, roughness: .96,
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }))
    paper.name = 'gift-shop-graffiti-posters'
    paper.rotation.y = Math.PI / 2
    paper.position.x = rightWall.geometry.parameters.width / 2 + .004
    paper.receiveShadow = true
    rightWall.add(paper)
  }
  function facadeSpan(from: number, to: number, base = 0) {
    box(to - from, wallHeight - base, .48, (from + to) / 2, (wallHeight + base) / 2, front - .24, concrete)
  }
  facadeSpan(-half, stairLeft)
  facadeSpan(stairLeft, stairRight, stairEntryHeight)
  facadeSpan(stairRight, left)
  facadeSpan(left, right, entryHeight)
  facadeSpan(right, half)

  // Leave the stairwell open through the upper slab so the flight meets the landing.
  const slabEdge = half - .11
  const slabBack = back + .12, slabFront = front - .12
  const openingLeft = stairLeft - .06, openingRight = stairRight + .06
  function slab(fromX: number, toX: number, fromZ: number, toZ: number) {
    box(toX - fromX, .24, toZ - fromZ, (fromX + toX) / 2, upperFloor - .12, (fromZ + toZ) / 2, floor)
  }
  slab(-slabEdge, openingLeft, slabBack, slabFront)
  slab(openingRight, slabEdge, slabBack, slabFront)
  slab(openingLeft, openingRight, slabBack, stairEnd)
  slab(openingLeft, openingRight, stairwellFront, slabFront)
  box(width, roofThickness, depth, 0, roofHeight - roofThickness / 2, center, roof).name = 'gift-shop-roof'

  const stairs = new THREE.Group()
  stairs.name = 'gift-shop-stairwell'
  building.add(stairs)
  const flightDepth = steps * treadDepth
  const flightHeight = upperFloor - landing
  const profile = new THREE.Shape()
  profile.moveTo(0, -landing)
  for (let i = 0; i < steps; i++) {
    profile.lineTo(i * treadDepth, (i + 1) * rise)
    profile.lineTo((i + 1) * treadDepth, (i + 1) * rise)
  }
  profile.lineTo(flightDepth, -landing)
  profile.closePath()
  const flight = new THREE.Mesh(new THREE.ExtrudeGeometry(profile, { depth: stairWidth - .16, bevelEnabled: false }), repair)
  flight.name = 'gift-shop-stair-flight'
  flight.position.set(stairLeft + .08, landing, stairStart)
  flight.rotation.y = Math.PI / 2
  flight.receiveShadow = true
  stairs.add(flight)
  box(stairWidth, landing, front - stairStart, stairX, landing / 2, (front + stairStart) / 2, floor, stairs)
  for (const x of [stairLeft + .08, stairRight - .08]) {
    box(.14, stairEntryHeight, .22, x, stairEntryHeight / 2, front - .04, ribs, stairs)
    box(.14, upperFloor - .24, front - stairEnd - .35, x, (upperFloor - .24) / 2, (front + stairEnd) / 2 - .175, darkTile, stairs)
  }
  box(stairWidth, .15, .24, stairX, stairEntryHeight - .075, front - .05, iron, stairs)
  box(stairWidth * .55, .075, .12, stairX, stairEntryHeight - .23, front - .31, finish('#d3be8c'), stairs)
  const nosings = new THREE.InstancedMesh(new THREE.BoxGeometry(stairWidth - .20, .034, .065), iron, steps)
  const stepMatrix = new THREE.Matrix4()
  for (let i = 0; i < steps; i++) {
    stepMatrix.makeTranslation(stairX, landing + (i + 1) * rise - .008, stairStart - i * treadDepth - .035)
    nosings.setMatrixAt(i, stepMatrix)
  }
  nosings.receiveShadow = true
  stairs.add(nosings)

  const railX = stairRight - .24
  const handrail = box(.083, .083, Math.hypot(flightDepth, flightHeight), railX,
    landing + .88 + flightHeight / 2, (stairStart + stairEnd) / 2, ribs, stairs)
  handrail.rotation.x = Math.atan2(flightHeight, flightDepth)
  for (let i = 1; i <= steps; i += 4) {
    box(.071, .84, .071, railX, landing + i * rise + .42, stairStart - (i - .4) * treadDepth, iron, stairs)
  }

  const upperRoom = new THREE.Group()
  upperRoom.name = 'gift-shop-second-floor'
  building.add(upperRoom)
  const upperLeft = .55, upperRight = half - 1.25
  const upperFront = 6.15, upperBack = stairEnd - .35
  const upperHeight = wallHeight - upperFloor
  const upperMid = upperFloor + upperHeight / 2
  const upperDepth = upperFront - upperBack
  const upperWidth = upperRight - upperLeft
  const upperX = (upperLeft + upperRight) / 2, upperZ = (upperFront + upperBack) / 2
  const upperDoorWidth = 2.1
  const upperDoorHeight = 2.95
  const upperDoorZ = stairEnd + 2.2
  const upperDoorBack = upperDoorZ - upperDoorWidth / 2, upperDoorFront = upperDoorZ + upperDoorWidth / 2
  box(upperWidth, upperHeight, .33, upperX, upperMid, upperBack, concrete, upperRoom)
  box(upperWidth, upperHeight, .33, upperX, upperMid, upperFront, concrete, upperRoom)
  box(.33, upperHeight, upperDepth, upperRight, upperMid, upperZ, concrete, upperRoom)
  for (const [a, b] of [[upperBack, upperDoorBack], [upperDoorFront, upperFront]]) {
    box(.33, upperHeight, b - a, upperLeft, upperMid, (a + b) / 2, concrete, upperRoom)
  }
  box(.33, upperHeight - upperDoorHeight, upperDoorWidth, upperLeft, upperFloor + (upperHeight + upperDoorHeight) / 2, upperDoorZ, concrete, upperRoom)
  for (const z of [upperDoorBack, upperDoorFront]) box(.22, upperDoorHeight, .093, upperLeft - .14, upperFloor + upperDoorHeight / 2, z, iron, upperRoom)
  box(.22, .093, upperDoorWidth, upperLeft - .14, upperFloor + upperDoorHeight, upperDoorZ, iron, upperRoom)
  box(2.7, 1.55, .09, upperX, upperFloor + 2.28, upperFront + .20, recess, upperRoom)
  box(2.51, 1.37, .052, upperX, upperFloor + 2.28, upperFront + .26, finish('#555d57', .48), upperRoom)
  box(.06, 1.44, .06, upperX, upperFloor + 2.28, upperFront + .299, iron, upperRoom)

  for (const x of [openingLeft - .13, openingRight + .13]) {
    box(.082, .077, stairwellFront - stairEnd, x, upperFloor + 1.07, (stairEnd + stairwellFront) / 2, ribs, stairs)
    for (const z of [stairEnd, (stairEnd + stairwellFront) / 2, stairwellFront]) {
      box(.075, 1.07, .075, x, upperFloor + .535, z, iron, stairs)
    }
  }
  box(openingRight - openingLeft + .26, .077, .082, stairX, upperFloor + 1.07, stairwellFront, ribs, stairs)

  // The facade has a recessed storefront with exposed upper and lower sliding tracks.
  box(entryWidth + .42, .16, 4.95, entryCenter, .1, front - 2.27, floor)
  box(entryWidth, entryHeight, .18, entryCenter, entryHeight / 2, front - 4.7, tile)
  box(entryWidth, .53, 1.13, entryCenter, entryHeight - .37, front - .87, darkTile)
  for (const x of [left, right]) box(.15, entryHeight, .25, x, entryHeight / 2, front - .04, iron)
  for (const y of [.23, entryHeight - .08]) {
    box(entryWidth, .09, .24, entryCenter, y, front - .035, iron)
    box(entryWidth, .026, .05, entryCenter, y + .048, front + .087, ribs)
  }
  const door = new THREE.Group()
  door.name = 'gift-shop-metal-sliding-door'
  const doorWidth = 2.4
  const doorHeight = entryHeight - .34
  door.position.set(left + doorWidth / 2, .215 + doorHeight / 2, front - .06)
  building.add(door)
  const windowLeft = -doorWidth / 2 + .36, windowRight = doorWidth / 2 - .30
  const sill = -doorHeight / 2 + 1.77, head = doorHeight / 2 - .27
  const windowWidth = windowRight - windowLeft, windowHeight = head - sill
  const windowX = (windowLeft + windowRight) / 2, windowY = (sill + head) / 2
  for (const [from, to] of [[-doorWidth / 2, windowLeft], [windowRight, doorWidth / 2]]) {
    box(to - from, doorHeight, .17, (from + to) / 2, 0, 0, iron, door)
  }
  for (const [from, to] of [[-doorHeight / 2, sill], [head, doorHeight / 2]]) {
    box(windowWidth, to - from, .17, windowX, (from + to) / 2, 0, iron, door)
  }
  box(.37, doorHeight, .14, -1.05, 0, -.17, iron, door)
  for (const x of [windowLeft + .028, windowRight - .028]) box(.056, windowHeight, .052, x, windowY, .052, recess, door)
  for (const y of [sill + .028, head - .028]) box(windowWidth - .112, .056, .052, windowX, y, .052, recess, door)
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(windowWidth - .08, windowHeight - .08), new THREE.MeshPhysicalMaterial({
    color: '#b5d4d5', roughness: .16, clearcoat: 1, clearcoatRoughness: .15,
    transparent: true, opacity: .42, depthWrite: false, side: THREE.DoubleSide,
  }))
  doorGlass.name = 'gift-shop-door-glass'
  doorGlass.position.set(windowX, windowY, .046)
  doorGlass.receiveShadow = true
  door.add(doorGlass)

  // Carry the folded vertical ribs across the solid panel below the glass.
  const ribProfile = new THREE.Shape()
  ribProfile.moveTo(-.085, 0)
  ribProfile.lineTo(-.045, -.078)
  ribProfile.lineTo(.045, -.078)
  ribProfile.lineTo(.085, 0)
  ribProfile.closePath()
  const ribGeometry = new THREE.ExtrudeGeometry(ribProfile, { depth: sill + doorHeight / 2, bevelEnabled: false })
    .rotateX(-Math.PI / 2).translate(0, -doorHeight / 2, .083)
  const ribCount = 10
  const doorRibs = new THREE.InstancedMesh(ribGeometry, ribs, ribCount)
  const ribMatrix = new THREE.Matrix4()
  for (let rib = 0; rib < ribCount; rib++) {
    ribMatrix.makeTranslation(-doorWidth / 2 + (rib + .5) * doorWidth / ribCount, 0, 0)
    doorRibs.setMatrixAt(rib, ribMatrix)
  }
  doorRibs.receiveShadow = true
  door.add(doorRibs)
  box(.065, .51, .11, 1.01, 2.17 - door.position.y, .145, ribs, door)
  box(.075, .1, .085, 1.01, 1.80 - door.position.y, .112, recess, door)

  const standingSign = createGiftShopStandingSign(doorHeight, glowReach, standingSignTexture)
  standingSign.rotation.y = Math.PI / 2
  const standingSignBack = new THREE.Box3().setFromObject(standingSign).min.z
  standingSign.position.set((stairRight + left) / 2, .018, front - standingSignBack + .16)
  const standingSignBounds = new THREE.Box3().setFromObject(standingSign)
  standingSign.glow.applyMatrix4(standingSign.matrix)
  building.add(standingSign, standingSign.glow)

  const curtain = new THREE.Group()
  curtain.name = 'gift-shop-blue-bead-curtain'
  building.add(curtain)
  const curtainStart = left + 2.64, curtainEnd = right - .30
  const curtainTop = entryHeight - .19, curtainLength = curtainTop - .43
  const curtainZ = front + .11
  box(curtainEnd - curtainStart + .15, .065, .08, (curtainStart + curtainEnd) / 2, curtainTop, curtainZ, iron, curtain)
  const strands = 23, beadsPerStrand = 21
  const segmentsPerStrand = 7
  const segmentLength = curtainLength / segmentsPerStrand
  const strings = new THREE.InstancedMesh(new THREE.CylinderGeometry(.012, .012, 1, 5), finish('#1f3861'), strands * segmentsPerStrand)
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(.088, 8, 6), finish('#ffffff', .30, .08), strands * beadsPerStrand)
  strings.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  beads.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  const beadColors = ['#185594', '#2a6ab0', '#357fbc', '#244a83'].map(color => new THREE.Color(color))
  const strandSpacing = (curtainEnd - curtainStart) / (strands - 1)
  const beadSpacing = (curtainLength - .19) / (beadsPerStrand - 1)
  const beadMatrix = new THREE.Matrix4()
  const down = new THREE.Vector3(0, -1, 0)
  const direction = new THREE.Vector3()
  const tilt = new THREE.Quaternion()
  const point = new THREE.Vector3()
  const segmentScale = new THREE.Vector3(1, segmentLength, 1)
  const joints = Array.from({ length: segmentsPerStrand + 1 }, () => new THREE.Vector3())
  let storefrontActive = false
  let hoverFlutter = 0
  let seed = 1873
  function randomBetween(min: number, max: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return THREE.MathUtils.lerp(min, max, seed / 4294967296)
  }
  const strandMotion = Array.from({ length: strands }, () => ({
    depthSpeed: randomBetween(1.08, 2.04),
    depthPhase: randomBetween(0, Math.PI * 2),
    depthReach: randomBetween(.28, .43),
    sideSpeed: randomBetween(.84, 1.59),
    sidePhase: randomBetween(0, Math.PI * 2),
    flutterSpeed: randomBetween(2.45, 3.75),
    flutterPhase: randomBetween(0, Math.PI * 2),
    gustPhase: randomBetween(0, Math.PI * 2),
  }))
  function poseBeadCurtain(seconds: number, wind: number) {
    for (let strand = 0; strand < strands; strand++) {
      const anchorX = curtainStart + strand * strandSpacing
      const motion = strandMotion[strand]
      const breeze = wind * (.77 + .23 * Math.sin(seconds * .73 + motion.gustPhase))
      const flutter = seconds * motion.flutterSpeed + motion.flutterPhase
      const idleSide = breeze * (.09 * Math.sin(seconds * motion.sideSpeed + motion.sidePhase) + .02 * Math.sin(flutter))
      const idleDepth = breeze * (motion.depthReach * Math.sin(seconds * motion.depthSpeed + motion.depthPhase) + .07 * Math.sin(flutter + .9))
      const tipSide = .115 * Math.sin(seconds * (motion.sideSpeed + 1.25) + motion.sidePhase)
      const tipDepth = .055 + .59 * Math.sin(seconds * (motion.depthSpeed + 1.55) + motion.depthPhase) + .05 * Math.sin(flutter + .9)
      const sideBend = breeze * .025 * Math.cos(flutter)
      const depthBend = breeze * .095 * Math.sin(flutter - .6)
      const sideFlutter = hoverFlutter * .07 * Math.sin(flutter * 1.60 + motion.sidePhase)
      const depthFlutter = hoverFlutter * (.35 + .40 * Math.sin(flutter * 1.92 + motion.gustPhase))
      joints[0].set(anchorX, curtainTop, curtainZ)
      for (let segment = 0; segment < segmentsPerStrand; segment++) {
        const reach = (segment + 1) / segmentsPerStrand
        const bend = 4 * reach * (1 - reach)
        // The upper curl and the broader swing through the last few beads move independently.
        const upperBend = 6.75 * reach * (1 - reach) ** 2
        const endSwing = THREE.MathUtils.smoothstep(reach, 0, 1)
        const x = anchorX + THREE.MathUtils.lerp(idleSide * reach ** 2, tipSide * endSwing, hoverFlutter) + sideBend * bend + sideFlutter * upperBend
        const z = curtainZ + THREE.MathUtils.lerp(idleDepth * reach ** 2, tipDepth * endSwing, hoverFlutter) + depthBend * bend + depthFlutter * upperBend
        const start = joints[segment]
        const end = joints[segment + 1]
        // Keep the cord length constant as its lower half bends and lifts in the wind.
        const drop = Math.sqrt(segmentLength ** 2 - (x - start.x) ** 2 - (z - start.z) ** 2)
        end.set(x, start.y - drop, z)
        direction.subVectors(end, start).divideScalar(segmentLength)
        tilt.setFromUnitVectors(down, direction)
        point.lerpVectors(start, end, .5)
        beadMatrix.compose(point, tilt, segmentScale)
        strings.setMatrixAt(strand * segmentsPerStrand + segment, beadMatrix)
      }
      for (let bead = 0; bead < beadsPerStrand; bead++) {
        const along = (.17 + bead * beadSpacing) / segmentLength
        const segment = Math.floor(along)
        point.lerpVectors(joints[segment], joints[segment + 1], along - segment)
        beadMatrix.makeTranslation(point.x, point.y, point.z)
        beads.setMatrixAt(strand * beadsPerStrand + bead, beadMatrix)
      }
    }
    strings.instanceMatrix.needsUpdate = true
    beads.instanceMatrix.needsUpdate = true
  }
  function updateBeadCurtain(seconds: number, delta: number) {
    if (storefrontFocused) return
    hoverFlutter = THREE.MathUtils.damp(hoverFlutter, Number(storefrontActive), storefrontActive ? 9 : 5, delta)
    poseBeadCurtain(seconds, 1)
  }
  for (let strand = 0; strand < strands; strand++) {
    for (let bead = 0; bead < beadsPerStrand; bead++) {
      const index = strand * beadsPerStrand + bead
      beads.setColorAt(index, beadColors[(strand * 3 + bead + Math.floor(bead / 4)) % beadColors.length])
    }
  }
  poseBeadCurtain(0, 0)
  for (const mesh of [strings, beads]) {
    mesh.computeBoundingSphere()
    mesh.boundingSphere!.radius += 1.3
  }
  beads.receiveShadow = true
  curtain.add(strings, beads)

  // Small mottled wall tiles and shop fittings are visible through the open bay.
  const groutSquares = new THREE.InstancedMesh(new THREE.BoxGeometry(.043, .043, .012), recess, 24 * 9)
  const matrix = new THREE.Matrix4()
  for (let y = 0; y < 9; y++) for (let x = 0; x < 24; x++) {
    matrix.makeTranslation(left + .3 + x * .52, .47 + y * .43, front - 4.595)
    groutSquares.setMatrixAt(y * 24 + x, matrix)
  }
  building.add(groutSquares)
  const caseX = entryCenter + .7
  const caseZ = front - 1.42
  box(5.55, 1.21, 1.58, caseX, .78, caseZ, blue)
  box(5.65, .19, 1.65, caseX, .28, caseZ, ribs)
  box(5.65, .1, 1.65, caseX, 1.43, caseZ, ribs)
  box(5.42, .08, 1.42, caseX, 1.87, caseZ - .05, darkTile)
  const glass = new THREE.MeshPhysicalMaterial({ color: '#bbd2c4', roughness: .18, transparent: true, opacity: .24, depthWrite: false, clearcoat: 1 })
  box(5.47, .87, .035, caseX, 1.92, caseZ + .771, glass)
  box(5.47, .035, 1.51, caseX, 2.37, caseZ, glass)
  for (const y of [1.48, 2.36]) box(5.65, .07, .06, caseX, y, caseZ + .8, ribs)
  for (const x of [-2.78, -.02, 2.78]) box(.07, .87, .09, caseX + x, 1.92, caseZ + .8, ribs)
  const merchandise = [finish('#beb195'), finish('#993e31'), finish('#596a75')]
  for (let i = 0; i < 9; i++) {
    const y = i < 5 ? 1.54 : 1.98
    box(.38, .16 + (i % 3) * .055, .32, caseX - 2 + (i % 5) * .84, y, caseZ + .33, merchandise[i % 3])
  }
  box(1.64, 1.64, .84, right - 1.18, .94, front - 2.63, green)
  for (const y of [2.06, 2.89, 3.62]) {
    box(2.1, .065, .57, right - 1.42, y, front - 4.25, green)
    for (let i = 0; i < 5; i++) box(.21, .31, .24, right - 2.22 + i * .4, y + .188, front - 4.16, merchandise[(i + Math.floor(y)) % 3])
  }

  const signCenter = right - signWidth / 2
  const signColor = new THREE.Color('#f5f1e6')
  const unlitSignColor = signColor.clone().multiplyScalar(.64)
  const litSignColor = signColor.multiplyScalar(.89)
  box(signFrameWidth, signFrameHeight, .18, signCenter, signY, front + .12, iron).name = 'gift-shop-sign-frame'
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(signWidth, signHeight), createFrostedSignMaterial(signTexture, false, unlitSignColor))
  sign.name = 'caodong-gift-shop-sign'
  sign.position.set(signCenter, signY, front + .25)
  sign.receiveShadow = true
  building.add(sign)
  const wallSignGlow = createFeatheredSignGlow(signFrameWidth, signFrameHeight, 0, glowReach)
  wallSignGlow.name = 'gift-shop-wall-sign-glow'
  wallSignGlow.position.set(signCenter, signY, front + .31)
  building.add(wallSignGlow)
  for (const y of [signY - signHeight / 2 - .085, signY + signHeight / 2 + .085]) {
    box(signWidth + .13, .063, .105, signCenter, y, front + .249, ribs)
  }

  box(.47, .49, .03, right + .37, 4.25, front + .018, finish('#67554a'))

  const stools = new THREE.Group()
  stools.name = 'gift-shop-outdoor-stools'
  building.add(stools)
  const seatGeometry = new THREE.CylinderGeometry(.39, .37, .09, 16)
  const stoolCount = 4
  for (let index = 0; index < stoolCount; index++) {
    const stool = new THREE.Group()
    const x = THREE.MathUtils.lerp(curtainStart, curtainEnd, (index + .5) / stoolCount)
    stool.position.set(x, 0, curtainZ + 1.2)
    stools.add(stool)
    const seat = new THREE.Mesh(seatGeometry, stoolPaint)
    seat.position.y = .72
    seat.receiveShadow = true
    stool.add(seat)
    for (const sideX of [-1, 1]) for (const sideZ of [-1, 1]) {
      const leg = box(.07, .69, .07, sideX * .23, .365, sideZ * .23, stoolPaint, stool)
      leg.rotation.x = -.13 * sideZ
      leg.rotation.z = .13 * sideX
    }
  }

  const shopBounds = new THREE.Box3(new THREE.Vector3(-half, 0, back), new THREE.Vector3(half, roofHeight, front + .31))
  const localRay = new THREE.Ray()
  const shopHit = new THREE.Vector3()
  const worldToShop = new THREE.Matrix4()
  let storefrontFocused = false
  function setHovered(on: boolean, overGraffiti = false) {
    graffitiHovered.value = overGraffiti && !storefrontFocused
    storefrontActive = on || storefrontFocused
    wallSignGlow.visible = storefrontActive
    sign.material.color.copy(storefrontActive ? litSignColor : unlitSignColor)
    sign.material.emissiveIntensity = storefrontActive ? 1.05 : 0
    standingSign.setLightsOn(storefrontActive)
  }
  function setFocused(on: boolean) {
    storefrontFocused = on
    if (on) {
      hoverFlutter = 0
      poseBeadCurtain(0, 0)
    }
    setHovered(false)
  }
  function graphicAt(ray: THREE.Ray) {
    building.updateWorldMatrix(true, false)
    localRay.copy(ray).applyMatrix4(worldToShop.copy(building.matrixWorld).invert())
    const hit = localRay.intersectBox(shopBounds, shopHit)
    const standHit = localRay.intersectBox(standingSignBounds, new THREE.Vector3())
    if (standHit && (!hit || localRay.origin.distanceToSquared(standHit) <= localRay.origin.distanceToSquared(hit))) return 'storefront'
    const overGraffiti = graffiti !== undefined && hit !== null && localRay.direction.x < 0 && Math.abs(hit.x - half) < 1e-5 &&
      hit.y <= wallHeight && hit.z <= front
    if (overGraffiti) return 'graffiti'
    if (hit) return 'storefront'
  }

  function pointAt(ray: THREE.Ray) {
    const target = graphicAt(ray)
    setHovered(target === 'storefront', target === 'graffiti')
    return target
  }

  function frameFor(target: NonNullable<ReturnType<typeof graphicAt>>) {
    if (target === 'storefront') {
      const cropLeft = (stairRight + standingSignBounds.min.x) / 2
      const cropRight = right + .4
      const frame = graphicFrame(building.matrixWorld, cropRight - cropLeft, roofHeight + 1,
        new THREE.Vector3((cropLeft + cropRight) / 2, roofHeight / 2 - .2, front + .2))
      frame.cropToBounds = true
      return frame
    }
    const frame = graphicFrame(building.matrixWorld, depth, wallHeight,
      new THREE.Vector3(half, wallHeight / 2, center), new THREE.Vector3(1, 0, 0))
    // Look out from the sidewalk, inside the row of parked vehicles along this wall.
    frame.maxDistance = 4.5
    return frame
  }

  return Object.assign(building, { updateBeadCurtain, pointAt, graphicAt, frameFor, setHovered, setFocused })
}
