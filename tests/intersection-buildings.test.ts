import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { createOuterBuildings } from '../src/intersection/buildings.ts'
import { createCornerGiftShop } from '../src/intersection/gift-shop.ts'
import { HOVER_GLOW_COLOR, HOVER_GLOW_OPACITY, HOVER_GLOW_REACH } from '../src/intersection/hover-glow.ts'

test('buildings fill all four outer blocks without entering the sidewalks', () => {
  const edge = 21.5 * 1.45
  const city = createOuterBuildings(edge, 128)
  assert.equal(city.children.length, 4)

  const buildings: THREE.Object3D[] = []
  for (const block of city.children) {
    assert.equal(block.children.filter(child => child.name.startsWith('building-')).length, block.name === 'outer-block-1--1' ? 8 : 9)
    assert.ok(block.children.some(child => child instanceof THREE.Mesh), 'each block has a continuous base')
    buildings.push(...block.children.filter(child => child.name.startsWith('building-')))
  }
  assert.equal(buildings.length, 35)
  assert.equal(city.getObjectByName('building-1--1-0-0'), undefined, 'the corner building keeps its own lot')

  const bounds = buildings.map(building => new THREE.Box3().setFromObject(building))
  for (const box of bounds) {
    assert.ok(Math.min(Math.abs(box.min.x), Math.abs(box.max.x)) >= edge)
    assert.ok(Math.min(Math.abs(box.min.z), Math.abs(box.max.z)) >= edge)
    assert.ok(Math.max(Math.abs(box.min.x), Math.abs(box.max.x), Math.abs(box.min.z), Math.abs(box.max.z)) <= 128)
  }
  for (let i = 0; i < bounds.length; i++) for (let j = i + 1; j < bounds.length; j++) {
    const a = bounds[i], b = bounds[j]
    const overlapX = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x)
    const overlapZ = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z)
    assert.ok(overlapX <= 0 || overlapZ <= 0, `${buildings[i].name} overlaps ${buildings[j].name}`)
  }
})

test('outer building materials use achromatic colors', () => {
  const city = createOuterBuildings(21.5 * 1.45, 128)
  const wallColors = new Set<number>()
  city.traverseVisible(object => {
    if (!(object instanceof THREE.Mesh)) return
    const materials: THREE.MeshStandardMaterial[] = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      assert.ok(Math.abs(material.color.r - material.color.g) < 1e-9)
      assert.ok(Math.abs(material.color.g - material.color.b) < 1e-9)
      if (material.emissive) {
        assert.ok(Math.abs(material.emissive.r - material.emissive.g) < 1e-9)
        assert.ok(Math.abs(material.emissive.g - material.emissive.b) < 1e-9)
      }
      if (object.name === 'building-body') wallColors.add(material.color.getHex())
    }
  })
  assert.equal(wallColors.size, 35, 'each outer building has its own wall tone')
})

test('windows have reflective glass, recessed backing, and frames', () => {
  const city = createOuterBuildings(21.5 * 1.45, 128)
  const building = city.getObjectByName('building--1--1-0-1')!
  const materials = building.children.filter(child => child instanceof THREE.InstancedMesh).map(child => (child as THREE.InstancedMesh).material)
  assert.ok(materials.some(material => material instanceof THREE.MeshPhysicalMaterial && material.clearcoat === 1 && material.transparent))
  assert.ok(materials.some(material => material instanceof THREE.MeshBasicMaterial && material.color.getHex() === 0x181818))
  assert.ok(materials.some(material => material instanceof THREE.MeshStandardMaterial && material.metalness > .6))
})

test('the upper-right corner has a right-hand shop entrance and stairs to the second floor', () => {
  const edge = 21.5 * 1.45
  const signTexture = new THREE.Texture()
  const standingSignTexture = new THREE.Texture()
  const building = createCornerGiftShop(edge, signTexture, standingSignTexture)
  building.updateMatrixWorld(true)
  assert.equal(building.userData.facade, 'gift-shop')
  const roofBounds = new THREE.Box3().setFromObject(building.getObjectByName('gift-shop-roof')!)
  assert.ok(roofBounds.min.x > edge && roofBounds.max.z < -edge, 'the building stays behind both sidewalks')
  const signFrameBounds = new THREE.Box3().setFromObject(building.getObjectByName('gift-shop-sign-frame')!)
  assert.ok(Math.abs(roofBounds.max.y - signFrameBounds.max.y) < 1e-6, 'the roof is flush with the top of the sign frame')
  const body = building.getObjectByName('building-body') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>
  assert.ok(body.material.bumpMap && body.material.bumpScale > .15 && body.material.roughness > .95, 'the concrete has a coarse surface')
  const door = building.getObjectByName('gift-shop-metal-sliding-door')!
  const sign = building.getObjectByName('caodong-gift-shop-sign') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  assert.equal(sign.material.map, signTexture)
  assert.equal(sign.geometry.parameters.width, 12)
  assert.ok(Math.abs(sign.geometry.parameters.width / sign.geometry.parameters.height - 2048 / 922) < 1e-9)
  assert.ok(Math.abs(sign.position.x + sign.geometry.parameters.width / 2 - 10.15) < 1e-9, 'the larger sign keeps its right edge aligned')
  const normal = new THREE.Vector3(0, 0, 1).transformDirection(sign.matrixWorld)
  assert.ok(normal.distanceTo(new THREE.Vector3(-1, 0, 0)) < 1e-9, 'the sign faces the left sidewalk')
  assert.ok(door.position.z > 11.9, 'the sliding door opens onto the same sidewalk')
  const flight = building.getObjectByName('gift-shop-stair-flight')!
  const stairBounds = new THREE.Box3().setFromObject(flight)
  const upperRoom = new THREE.Box3().setFromObject(building.getObjectByName('gift-shop-second-floor')!)
  assert.ok(Math.abs(stairBounds.max.y - upperRoom.min.y) < 1e-6, 'the flight reaches the second floor inside the new roofline')
  assert.ok(upperRoom.max.y <= roofBounds.min.y + 1e-6)
  assert.ok(flight.position.x < door.position.x && door.position.x < sign.position.x, 'the shop is on the right of the stairs')
  const standingSign = building.getObjectByName('gift-shop-standing-sign')!
  const standingSignBounds = new THREE.Box3().setFromObject(standingSign)
  const doorBounds = new THREE.Box3().setFromObject(door)
  assert.ok(standingSignBounds.min.z > stairBounds.max.z && standingSignBounds.max.z < doorBounds.min.z, 'the standing sign fits between the stairs and door')
  assert.ok(standingSignBounds.max.x < roofBounds.min.x, 'the standing sign clears the shop wall')
  const height = standingSignBounds.max.y - standingSignBounds.min.y
  assert.ok(Math.abs(height - (doorBounds.max.y - doorBounds.min.y)) < .3, 'the sign is about as tall as the door')
  const graphic = standingSign.getObjectByName('gift-shop-standing-sign-graphic') as THREE.Mesh<THREE.ShapeGeometry, THREE.MeshPhysicalMaterial>
  assert.equal(graphic.material.map, standingSignTexture)
  const graphicNormal = new THREE.Vector3(0, 0, 1).transformDirection(graphic.matrixWorld)
  assert.ok(graphicNormal.distanceTo(new THREE.Vector3(0, 0, 1)) < 1e-9, 'the standing sign faces along the shop wall toward the street')
  assert.ok(standingSignBounds.max.y < doorBounds.max.y, 'the cabinet is the top of the sign')
  const curtain = building.getObjectByName('gift-shop-blue-bead-curtain')!
  const curtainBounds = new THREE.Box3().setFromObject(curtain)
  assert.ok(curtainBounds.max.y - curtainBounds.min.y > 4.5, 'the beads hang almost to the threshold')
  const stools = building.getObjectByName('gift-shop-outdoor-stools')!
  assert.equal(stools.children.length, 4)
  for (const stool of stools.children) {
    const stoolBounds = new THREE.Box3().setFromObject(stool)
    assert.ok(stoolBounds.max.x < curtainBounds.min.x, 'the stool sits in front of the curtain')
    assert.ok(stoolBounds.min.z > curtainBounds.min.z && stoolBounds.max.z < curtainBounds.max.z, 'the stool stays within the curtain span')
  }
})

test('both gift shop signs light up only while the pointer is over the shop', () => {
  const glowScale = 2.175
  const shop = createCornerGiftShop(21.5 * 1.45, new THREE.Texture(), new THREE.Texture(), glowScale, new THREE.Texture())
  shop.updateMatrixWorld(true)
  const wallSign = shop.getObjectByName('caodong-gift-shop-sign') as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshPhysicalMaterial>
  const standingSign = shop.getObjectByName('gift-shop-standing-sign-graphic') as THREE.Mesh<THREE.ShapeGeometry, THREE.MeshPhysicalMaterial>
  for (const sign of [wallSign, standingSign]) {
    assert.ok(sign.material.isMeshPhysicalMaterial && sign.material.roughness > .5, 'both sign faces have a frosted finish')
    assert.equal(sign.material.emissiveIntensity, 0)
  }
  const glows = ['gift-shop-wall-sign-glow', 'gift-shop-standing-sign-glow'].map(name => (
    shop.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  ))
  for (const glow of glows) {
    assert.equal(glow.material.color.getHexString(), HOVER_GLOW_COLOR.slice(1))
    assert.equal(glow.material.opacity, HOVER_GLOW_OPACITY)
    const positions = glow.geometry.getAttribute('position')
    assert.ok(Math.abs(positions.getX(1) - positions.getX(0) - HOVER_GLOW_REACH * glowScale) < 1e-6)
    assert.equal(glow.visible, false)
  }

  const front = shop.localToWorld(new THREE.Vector3(0, 7, 16))
  const ray = new THREE.Ray(front, new THREE.Vector3(1, 0, 0))
  const unlitWall = wallSign.material.color.clone()
  const unlitStanding = standingSign.material.color.clone()
  shop.pointAt(ray)
  assert.ok(glows.every(glow => glow.visible))
  assert.ok(wallSign.material.emissiveIntensity > 0)
  assert.ok(standingSign.material.emissiveIntensity > 0)
  assert.ok(unlitWall.r < wallSign.material.color.r * .75)
  assert.ok(unlitStanding.r < standingSign.material.color.r * .75)

  const sideRay = new THREE.Ray(new THREE.Vector3(16, 5, 0), new THREE.Vector3(-1, 0, 0)).applyMatrix4(shop.matrixWorld)
  shop.pointAt(sideRay)
  assert.ok(glows.every(glow => !glow.visible), 'moving from the storefront onto the graffiti wall switches off both signs')
  assert.equal(wallSign.material.emissiveIntensity, 0)
  assert.equal(standingSign.material.emissiveIntensity, 0)
  shop.pointAt(ray)
  assert.ok(glows.every(glow => glow.visible), 'returning to the storefront lights the signs again')

  ray.direction.negate()
  shop.pointAt(ray)
  assert.ok(glows.every(glow => !glow.visible))
  assert.equal(wallSign.material.emissiveIntensity, 0)
  assert.equal(standingSign.material.emissiveIntensity, 0)
  assert.ok(wallSign.material.color.equals(unlitWall))
  assert.ok(standingSign.material.color.equals(unlitStanding))
})

test('the bead curtain bends and sways strand by strand from its fixed rail', () => {
  const shop = createCornerGiftShop(21.5 * 1.45, new THREE.Texture())
  const curtain = shop.getObjectByName('gift-shop-blue-bead-curtain')!
  const [strings, beads] = curtain.children.filter(child => child instanceof THREE.InstancedMesh)
  const strandCount = 23
  const segmentsPerStrand = strings.count / strandCount
  const matrix = new THREE.Matrix4()
  function segmentPoint(segment: number, y: number) {
    strings.getMatrixAt(segment, matrix)
    return new THREE.Vector3(0, y, 0).applyMatrix4(matrix)
  }
  function readTips() {
    return Array.from({ length: strandCount }, (_, strand) => segmentPoint((strand + 1) * segmentsPerStrand - 1, -.5))
  }
  const anchors = Array.from({ length: strandCount }, (_, strand) => segmentPoint(strand * segmentsPerStrand, .5))
  shop.updateBeadCurtain(1, .05)
  const firstTips = readTips()
  const bentStrands = anchors.filter((anchor, strand) => {
    const firstSegment = strand * segmentsPerStrand
    assert.ok(segmentPoint(firstSegment, .5).distanceTo(anchor) < 1e-6)
    const middle = segmentPoint(firstSegment + Math.floor(segmentsPerStrand / 2), 0)
    return middle.distanceTo(anchor.clone().lerp(firstTips[strand], .5)) > .025
  })
  assert.ok(bentStrands.length > strandCount / 2)

  beads.getMatrixAt(beads.count / strandCount - 1, matrix)
  const lastBead = new THREE.Vector3().setFromMatrixPosition(matrix)
  assert.ok(lastBead.distanceTo(firstTips[0]) < .021)

  shop.updateBeadCurtain(1.25, .05)
  const idleTips = readTips()
  const changes = idleTips.map((tip, strand) => tip.z - firstTips[strand].z)
  const oppositeNeighbors = changes.slice(1).filter((change, strand) => change * changes[strand] < -.0001)
  assert.ok(oppositeNeighbors.length > 7, 'neighboring strands can move in opposite directions at the same time')

  const readMiddle = () => anchors.map((_, strand) => segmentPoint(strand * segmentsPerStrand + Math.floor(segmentsPerStrand / 2), 0))
  const idleMiddle = readMiddle()
  const flutterDistance = () => Math.max(...readMiddle().map((point, strand) => point.distanceTo(idleMiddle[strand])))
  const ray = new THREE.Ray(shop.localToWorld(new THREE.Vector3(0, 7, 16)), new THREE.Vector3(1, 0, 0))
  shop.pointAt(ray)
  shop.updateBeadCurtain(1.25, .05)
  const enteringFlutter = flutterDistance()
  shop.updateBeadCurtain(1.25, .35)
  assert.ok(flutterDistance() > .55 && flutterDistance() > enteringFlutter, 'hover builds a stronger flutter')
  const swingingTips = readTips().filter((tip, strand) => tip.distanceTo(idleTips[strand]) > .35)
  assert.ok(swingingTips.length > strandCount / 2, 'most lower tips swing well beyond their idle positions')
  assert.ok(anchors.every((anchor, strand) => segmentPoint(strand * segmentsPerStrand, .5).distanceTo(anchor) < 1e-6))
  ray.direction.negate()
  shop.pointAt(ray)
  shop.updateBeadCurtain(1.25, 2)
  assert.ok(flutterDistance() < .001, 'the curtain settles back to its idle sway')
  assert.ok(readTips().every((tip, strand) => tip.distanceTo(idleTips[strand]) < .001))
})

test('the upper-left beige tile building carries two rows of larger alternating paper posters', () => {
  const posterTexture = new THREE.Texture()
  const alternateTexture = new THREE.Texture()
  const city = createOuterBuildings(21.5 * 1.45, 128, posterTexture, alternateTexture)
  const building = city.getObjectByName('building--1--1-0-0')!
  assert.equal(building.userData.facade, 'beige-tile')
  const body = building.getObjectByName('building-body') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial[]>
  const frontWall = body.material[4]
  const rightWall = body.material[0]
  const lotSize = (128 - 21.5 * 1.45) / 3
  assert.equal(body.geometry.parameters.width, lotSize - 1.1)
  assert.equal(body.geometry.parameters.height, 4 + 4 * 3.3)
  assert.equal(body.geometry.parameters.depth, lotSize - 1.1 - .35)
  const structure = building.children.filter(child => child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh)) as THREE.Mesh[]
  assert.equal(structure.length, 3, 'the body, roof cap, and rooftop structure remain')
  assert.ok(frontWall.bumpMap, 'the recessed joints give the wall surface relief')
  function colorAt(material: THREE.MeshStandardMaterial, x: number, y: number) {
    const { data, width } = (material.map as THREE.DataTexture).image
    const index = (y * width + x) * 4
    return [data[index], data[index + 1], data[index + 2]]
  }
  const roof = building.getObjectByName('poster-building-roof') as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>
  assert.ok(roof.material.bumpMap && roof.material.bumpScale > .15 && roof.material.roughness > .95, 'the concrete roof has a coarse surface')
  const { data } = (roof.material.map as THREE.DataTexture).image
  const roofColor = [0, 0, 0].map((_, channel) => {
    let sum = 0
    for (let index = channel; index < data.length; index += 4) sum += data[index]
    return sum / (data.length / 4)
  })
  const tileColor = colorAt(frontWall, 32, 64)
  assert.ok(roofColor.every((value, channel) => Math.abs(value - tileColor[channel]) < 10), 'the roof matches the tile base color')
  for (const wall of [frontWall, rightWall]) {
    for (const y of [64, 192]) {
      const [red, green, blue] = colorAt(wall, 32, y)
      assert.ok(red > green && green - blue > 35, 'the tiles have a yellow-beige tint')
      assert.ok(red - colorAt(wall, 0, y)[0] > 25, 'vertical grout lines align across rows')
    }
    assert.ok(colorAt(wall, 32, 64)[0] - colorAt(wall, 32, 0)[0] > 25, 'horizontal grout separates tile rows')
  }
  const uv = body.geometry.getAttribute('uv')
  for (const [firstVertex, span] of [[0, body.geometry.parameters.depth], [16, body.geometry.parameters.width]]) {
    const repeatU = Math.abs(uv.getX(firstVertex + 1) - uv.getX(firstVertex))
    const repeatV = Math.abs(uv.getY(firstVertex + 2) - uv.getY(firstVertex))
    const tileAspect = (body.geometry.parameters.height / repeatV) / (span / repeatU)
    assert.ok(Math.abs(tileAspect - 2) < 1e-6, 'the tiles are twice as tall as they are wide')
  }
  assert.ok(rightWall.bumpMap && rightWall.bumpScale > frontWall.bumpScale, 'the right wall has more pronounced grout relief')
  assert.deepEqual(building.userData.posterGrid, { columns: 6, rows: 2, face: 'front' })
  for (const name of ['poster-paper', 'poster-shadow']) {
    const mesh = building.getObjectByName(name) as THREE.InstancedMesh
    assert.equal(mesh.count, 12)
  }
  const print = building.getObjectByName('poster-print') as THREE.InstancedMesh
  const alternatePrint = building.getObjectByName('poster-print-alternate') as THREE.InstancedMesh
  assert.equal(print.count, 6)
  assert.equal(alternatePrint.count, 6)
  assert.equal((alternatePrint.material as THREE.MeshStandardMaterial).map, alternateTexture)
  const printMaterial = print.material as THREE.MeshStandardMaterial
  assert.equal(printMaterial.map, posterTexture)
  assert.notEqual(printMaterial.bumpMap, frontWall.bumpMap)
  const columns = new Set<number>(), rows = new Set<number>()
  const matrix = new THREE.Matrix4()
  const positions: { x: number; y: number; variant: number }[] = []
  for (const [variant, mesh] of [print, alternatePrint].entries()) for (let index = 0; index < mesh.count; index++) {
    mesh.getMatrixAt(index, matrix)
    columns.add(matrix.elements[12])
    rows.add(matrix.elements[13])
    positions.push({ x: matrix.elements[12], y: matrix.elements[13], variant })
    assert.ok(matrix.elements[14] > body.geometry.parameters.depth / 2, 'the print sits on the outward wall face')
  }
  assert.equal(columns.size, 6)
  assert.equal(rows.size, 2)
  const printGeometry = print.geometry as THREE.PlaneGeometry
  const { width, height } = printGeometry.parameters
  assert.ok(width > 3.72 && height > 4.65, 'each poster is larger')
  assert.equal(width / height, .8, 'the existing poster aspect ratio is preserved')
  const xs = [...columns].sort((a, b) => a - b)
  const ys = [...rows].sort((a, b) => a - b)
  const pattern = [...ys].reverse().map(y => positions.filter(p => p.y === y).sort((a, b) => a.x - b.x).map(p => p.variant))
  assert.deepEqual(pattern, [[0, 1, 0, 1, 0, 1], [1, 0, 1, 0, 1, 0]])
  assert.ok(xs.every(x => Math.abs(x) + width / 2 < body.geometry.parameters.width / 2), 'all columns fit on the wall')
  assert.ok(ys.every(y => Math.abs(y - body.position.y) + height / 2 < body.geometry.parameters.height / 2), 'both rows fit on the wall')
  for (let index = 1; index < xs.length; index++) {
    assert.ok(Math.abs(xs[index] - xs[index - 1] - width) < 1e-5, 'horizontal poster edges touch')
  }
  for (let index = 1; index < ys.length; index++) {
    assert.ok(Math.abs(ys[index] - ys[index - 1] - height) < 1e-5, 'vertical poster edges touch')
  }
  const paper = building.getObjectByName('poster-paper') as THREE.InstancedMesh
  const frontNormal = paper.geometry.getAttribute('normal')
  for (let index = 0; index < paper.geometry.index!.count; index++) {
    assert.notEqual(frontNormal.getZ(paper.geometry.index!.getX(index)), 1, 'paper has no duplicate face beneath the print')
  }
})

test('hover lifts only the selected poster corner and restores the printed sheet on exit', () => {
  const truckScale = 1.45 * 1.5
  const city = createOuterBuildings(21.5 * 1.45, 128, new THREE.Texture(), new THREE.Texture(), truckScale)
  city.updateMatrixWorld(true)
  const print = city.getObjectByName('poster-print') as THREE.InstancedMesh
  const alternate = city.getObjectByName('poster-print-alternate') as THREE.InstancedMesh
  const sheets = city.getObjectByName('poster-paper') as THREE.InstancedMesh
  const hover = city.posterHover!
  const first = new THREE.Matrix4()
  const firstSheet = new THREE.Matrix4()
  const other = new THREE.Matrix4()
  print.getMatrixAt(0, first)
  sheets.getMatrixAt(0, firstSheet)
  alternate.getMatrixAt(0, other)
  const origin = new THREE.Vector3().setFromMatrixPosition(first).applyMatrix4(print.matrixWorld)
  const normal = new THREE.Vector3(0, 0, 1).transformDirection(print.matrixWorld)
  const ray = new THREE.Raycaster(origin.addScaledVector(normal, 4), normal.clone().negate())
  const current = new THREE.Matrix4()
  assert.equal(hover.textureAt(ray), (print.material as THREE.MeshStandardMaterial).map)
  hover.pointAt(ray)
  hover.update(.1, .2)
  assert.equal(hover.group.visible, true)
  assert.equal(hover.textureAt(ray), (print.material as THREE.MeshStandardMaterial).map)
  print.getMatrixAt(0, current)
  assert.ok(current.elements[14] < first.elements[14])
  alternate.getMatrixAt(0, current)
  assert.deepEqual(current.elements, other.elements)
  const flap = hover.group.getObjectByName('poster-flap') as THREE.Mesh
  const positions = flap.geometry.getAttribute('position')
  const uvs = flap.geometry.getAttribute('uv')
  const corner = Array.from({ length: positions.count }, (_, i) => i).find(i => uvs.getX(i) === 1 && uvs.getY(i) === 1)!
  const lift = positions.getZ(corner)
  assert.ok(lift > .4)
  assert.equal(positions.getZ(0), 0, 'the upper-left corner stays on the wall')
  const glow = hover.group.getObjectByName('poster-hover-glow') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  assert.equal(glow.material.color.getHexString(), HOVER_GLOW_COLOR.slice(1))
  const reach = positions.getX(0) - glow.geometry.getAttribute('position').getX(0)
  assert.ok(Math.abs(reach - HOVER_GLOW_REACH * truckScale) < 1e-6)
  hover.update(.3, .05)
  assert.notEqual(positions.getZ(corner), lift, 'the raised corner flutters')

  ray.ray.origin.y += 40
  hover.pointAt(ray)
  hover.update(.5, .1)
  assert.equal(hover.group.visible, true)
  assert.ok(positions.getZ(corner) < lift, 'the corner settles back toward the wall')
  hover.update(.6, .1)
  assert.equal(hover.group.visible, false)
  print.getMatrixAt(0, current)
  assert.deepEqual(current.elements, first.elements)
  sheets.getMatrixAt(0, current)
  assert.deepEqual(current.elements, firstSheet.elements)
  const alternateOrigin = new THREE.Vector3().setFromMatrixPosition(other).applyMatrix4(alternate.matrixWorld)
  ray.ray.origin.copy(alternateOrigin.addScaledVector(normal, 4))
  assert.equal(hover.textureAt(ray), (alternate.material as THREE.MeshStandardMaterial).map)
})
