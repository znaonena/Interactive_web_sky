import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { createFrostedSignMaterial } from './gift-shop-sign-material.ts'
import { createFeatheredSignGlow } from './hover-glow.ts'

export function createGiftShopStandingSign(doorHeight: number, glowReach: number, graphic?: THREE.Texture) {
  const sign = new THREE.Group()
  sign.name = 'gift-shop-standing-sign'
  const panelHeight = doorHeight * .75
  const panelWidth = panelHeight * 2 / 3
  const cabinetWidth = panelWidth + .19, cabinetHeight = panelHeight + .19
  const panelCenter = 1.05 + panelHeight / 2
  const frame = new THREE.MeshStandardMaterial({ color: '#62645d', roughness: .46, metalness: .68 })
  const stand = new THREE.MeshStandardMaterial({ color: '#656358', roughness: .72, metalness: .54 })

  function part(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.receiveShadow = true
    sign.add(mesh)
    return mesh
  }

  const cabinetDepth = .46
  part(new RoundedBoxGeometry(cabinetWidth, cabinetHeight, cabinetDepth, 4, .17), frame, 0, panelCenter, 0)

  const x = panelWidth / 2, y = panelHeight / 2, radius = .20
  const panel = new THREE.Shape()
  panel.moveTo(-x + radius, -y)
  panel.lineTo(x - radius, -y)
  panel.quadraticCurveTo(x, -y, x, -y + radius)
  panel.lineTo(x, y - radius)
  panel.quadraticCurveTo(x, y, x - radius, y)
  panel.lineTo(-x + radius, y)
  panel.quadraticCurveTo(-x, y, -x, y - radius)
  panel.lineTo(-x, -y + radius)
  panel.quadraticCurveTo(-x, -y, -x + radius, -y)
  const faceGeometry = new THREE.ShapeGeometry(panel, 12)
  const position = faceGeometry.getAttribute('position'), uv = faceGeometry.getAttribute('uv')
  for (let vertex = 0; vertex < position.count; vertex++) {
    uv.setXY(vertex, position.getX(vertex) / panelWidth + .5, position.getY(vertex) / panelHeight + .5)
  }
  const face = createFrostedSignMaterial(graphic, true, new THREE.Color())
  const graphicFace = part(faceGeometry, face, 0, panelCenter, cabinetDepth / 2 + .032)
  graphicFace.name = 'gift-shop-standing-sign-graphic'
  const glow = createFeatheredSignGlow(cabinetWidth, cabinetHeight, .17, glowReach)
  glow.name = 'gift-shop-standing-sign-glow'
  glow.position.set(0, panelCenter, cabinetDepth / 2 + .036)

  const legs = new RoundedBoxGeometry(.20, 1.04, .22, 2, .04)
  const feet = new RoundedBoxGeometry(.27, .14, 1.46, 2, .055)
  const legSpacing = panelWidth * .70
  for (const side of [-1, 1]) {
    part(legs, stand, side * legSpacing / 2, .58, -.13)
    part(feet, stand, side * legSpacing / 2, .07, .19)
  }
  part(new THREE.BoxGeometry(legSpacing, .095, .11), stand, 0, .38, -.14)

  function setLightsOn(on: boolean, glowOn = on) {
    face.color.setScalar(on ? .82 : .56)
    face.emissiveIntensity = on ? 1.15 : 0
    glow.visible = glowOn
  }
  setLightsOn(false)
  return Object.assign(sign, { setLightsOn, glow })
}
