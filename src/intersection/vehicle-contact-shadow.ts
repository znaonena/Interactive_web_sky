import * as THREE from 'three'

export function createVehicleContactShadow(width: number, length: number) {
  const size = 32
  const pixels = new Uint8Array(size * size * 4)
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const x = Math.abs(2 * (column + .5) / size - 1)
    const y = Math.abs(2 * (row + .5) / size - 1)
    const across = 1 - THREE.MathUtils.smoothstep(x, .55, .96)
    const along = 1 - THREE.MathUtils.smoothstep(y, .7, .96)
    pixels[(row * size + column) * 4 + 3] = Math.round(112 * across * along)
  }
  const contactMap = new THREE.DataTexture(pixels, size, size)
  contactMap.minFilter = contactMap.magFilter = THREE.LinearFilter
  contactMap.needsUpdate = true
  const contactShadow = new THREE.MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false })
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(width, length), contactShadow)
  contact.rotation.x = -Math.PI / 2
  contact.position.y = .016
  contact.renderOrder = 1
  return contact
}
