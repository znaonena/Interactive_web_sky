import { graphicFrame } from './graphic-focus.ts'
import { createVehicleContactShadow } from './vehicle-contact-shadow.ts'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { SilhouetteHoverGlow } from './silhouette-hover-glow'
import truckWrapUrl from '../../트럭2.jpg'

function createCargoGrooveMaps() {
  const width = 64
  const normals = new Uint8Array(width * 4)
  const occlusion = new Uint8Array(width)
  for (let column = 0; column < width; column++) {
    const distance = (column + .5) / width - .5
    // A flat groove and flat panel meet at two rounded shoulders.
    const shoulder = THREE.MathUtils.clamp((Math.abs(distance) - .11) / .17, 0, 1)
    const slope = Math.sign(distance) * 3.8 * shoulder * (1 - shoulder)
    const normalLength = Math.hypot(slope, 1)
    const offset = column * 4
    normals[offset] = Math.round(127.5 * (1 - slope / normalLength))
    normals[offset + 1] = 128
    normals[offset + 2] = Math.round(127.5 * (1 + 1 / normalLength))
    normals[offset + 3] = 255
    occlusion[column] = Math.round(142 + 113 * THREE.MathUtils.smoothstep(Math.abs(distance), .11, .28))
  }
  const normalMap = new THREE.DataTexture(normals, width, 1)
  const aoMap = new THREE.DataTexture(occlusion, width, 1, THREE.RedFormat)
  for (const map of [normalMap, aoMap]) {
    map.wrapS = THREE.RepeatWrapping
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.magFilter = THREE.LinearFilter
    map.anisotropy = 8
    map.repeat.x = 6
    map.needsUpdate = true
  }
  return { normalMap, aoMap }
}

export function createParkedTruck() {
  const truck = new THREE.Group()
  truck.name = 'parked-box-truck'
  const body = new THREE.Group()
  truck.add(body)
  const outlinedParts: THREE.Mesh[] = []

  const finish = (color: string, roughness: number, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const cargoWidth = 2.34
  const cargoLength = 5.61
  const cargo = finish('#eeefed', .56, .12)
  const cargoPanel = cargo.clone()
  const { normalMap, aoMap } = createCargoGrooveMaps()
  cargoPanel.normalMap = normalMap
  cargoPanel.aoMap = aoMap
  const farSide = cargoPanel.clone()
  farSide.normalMap = normalMap.clone()
  farSide.aoMap = aoMap.clone()
  farSide.normalMap.repeat.x = 15
  farSide.aoMap.repeat.x = 15
  // Matte ink keeps the artwork's gray grain visible even on the sunlit roof.
  const cargoRoof = new THREE.MeshPhysicalMaterial({
    color: '#eeefed', roughness: .92, specularIntensity: .12,
    normalMap, normalScale: new THREE.Vector2(.32, .32), aoMap, aoMapIntensity: .35,
  })
  const cargoSide = cargoRoof.clone()
  cargoSide.normalMap = farSide.normalMap
  cargoSide.aoMap = farSide.aoMap
  const textureLoader = new THREE.TextureLoader()
  const texturePath = `${import.meta.env.BASE_URL}textures/`
  farSide.map = textureLoader.load(`${texturePath}truck-side-out-now.png`)
  const roofArtwork = textureLoader.load(truckWrapUrl)
  const sideArtwork = roofArtwork.clone()
  for (const artwork of [sideArtwork, roofArtwork, farSide.map]) {
    artwork.colorSpace = THREE.SRGBColorSpace
    artwork.anisotropy = 8
  }
  // The artwork's horizontal fold is 938 pixels from the top of the 1792px canvas.
  // On the roof, +U points toward the visible (+X) side and +V points toward the rear.
  const roofFraction = 938 / 1792
  roofArtwork.rotation = Math.PI / 2
  roofArtwork.repeat.y = roofFraction
  roofArtwork.offset.y = 1
  sideArtwork.repeat.y = 1 - roofFraction
  cargoSide.map = sideArtwork
  cargoRoof.map = roofArtwork
  const cab = finish('#e4e7e7', .43)
  const aluminum = finish('#aab1b2', .51, .48)
  const steel = finish('#53595c', .61, .53)
  const chassis = finish('#252729', .84)
  const rubber = finish('#181a1c', .91)
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#334b54', metalness: .15, roughness: .22, clearcoat: 1,
    transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide,
  })
  const headlightColor = '#ffc38f'
  const lamp = finish('#f0eee1', .27)
  lamp.emissive.set(headlightColor)
  lamp.emissiveIntensity = 0
  const amber = finish('#d68c44', .42)
  const tail = finish('#962b26', .46)

  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], x: number, y: number, z: number) {
    const part = new THREE.Mesh(geometry, material)
    part.position.set(x, y, z)
    part.receiveShadow = true
    body.add(part)
    return part
  }

  function box(width: number, height: number, length: number, x: number, y: number, z: number, material: THREE.Material | THREE.Material[], radius = 0) {
    const geometry = radius
      ? new RoundedBoxGeometry(width, height, length, 2, radius)
      : new THREE.BoxGeometry(width, height, length)
    return mesh(geometry, material, x, y, z)
  }

  // The nose points along local +Z. Extruded profiles run from rear to front.
  function bodyProfile(shape: THREE.Shape, width: number, material: THREE.Material, bevel: number) {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: width, steps: 1, bevelEnabled: true, bevelSize: bevel,
      bevelThickness: bevel, bevelSegments: 2, curveSegments: 16,
    })
    const part = mesh(geometry, material, width / 2, 0, 0)
    part.rotation.y = -Math.PI / 2
    return part
  }

  box(1.76, .32, 7.44, 0, .85, -.16, chassis, .045)
  // Box materials are ordered +X, -X, +Y, -Y, +Z, -Z.
  const cargoMaterials = [cargoSide, farSide, cargoRoof, cargo, cargoPanel, cargoPanel]
  const boxBody = box(cargoWidth, 2.57, cargoLength, 0, 2.47, -1.075, cargoMaterials, .032)
  boxBody.name = 'truck-cargo-box'
  outlinedParts.push(boxBody)
  for (const end of [-3.86, 1.71]) {
    for (const side of [-1, 1]) box(.055, 2.57, .065, side * 1.16, 2.47, end, aluminum)
    for (const level of [1.2, 3.74]) box(2.35, .05, .06, 0, level, end, aluminum)
  }
  for (const side of [-1, 1]) {
    // Leave the wrapped top edge exposed where the lettering crosses the fold.
    const railLevels = side > 0 ? [1.2] : [1.2, 3.74]
    for (const level of railLevels) box(.05, .055, 5.61, side * 1.155, level, -1.075, aluminum)
    for (const x of [.99, .62]) {
      box(.035, .11, 2.56, side * x, .66, -.18, steel)
      box(.035, .08, 2.56, side * x, .38, -.18, steel)
    }
    box(.05, .16, .075, side * 1.025, .52, -1.35, steel)
    box(.05, .16, .075, side * 1.025, .52, 1.0, steel)
    box(.06, .1, .16, side * .99, .91, -1.42, amber)
    box(.49, .14, .16, side * .81, .51, -3.91, tail, .026)
    box(.45, .14, .12, side * .78, .89, 3.74, lamp, .026)
    box(.10, .13, .11, side * 1.04, .89, 3.71, amber, .02)
  }
  box(.019, 2.36, .02, 0, 2.49, -3.893, aluminum)
  for (const x of [-.22, .22]) box(.026, 1.72, .035, x, 2.27, -3.908, steel)
  box(2.20, .18, .22, 0, .45, -3.83, chassis, .035)
  outlinedParts.push(box(2.20, .23, .27, 0, .59, 3.68, cab, .05))
  box(1.2, .18, .07, 0, .86, 3.76, chassis, .026)

  const lowerCab = new THREE.Shape()
  lowerCab.moveTo(1.79, .69)
  lowerCab.lineTo(2.17, .69)
  lowerCab.quadraticCurveTo(2.24, 1.25, 2.76, 1.25)
  lowerCab.quadraticCurveTo(3.29, 1.25, 3.37, .69)
  lowerCab.lineTo(3.62, .69)
  lowerCab.quadraticCurveTo(3.75, .72, 3.73, .97)
  lowerCab.lineTo(3.65, 1.67)
  lowerCab.lineTo(1.79, 1.67)
  lowerCab.closePath()
  const cabBody = bodyProfile(lowerCab, 2.15, cab, .038)
  cabBody.name = 'truck-cab'
  outlinedParts.push(cabBody)

  outlinedParts.push(box(2.15, .14, 1.64, 0, 2.8, 2.62, cab, .058))
  box(2.1, 1.11, .12, 0, 2.22, 1.86, cab, .036)
  box(1.95, .17, .29, 0, 1.82, 3.31, chassis, .04)
  const windshield = mesh(new THREE.PlaneGeometry(2.06, 1.04), glass, 0, 2.24, 3.531)
  windshield.rotation.x = -.21
  for (const side of [-1, 1]) {
    const pillar = box(.10, 1.04, .12, side * 1.04, 2.23, 3.532, cab, .032)
    pillar.rotation.x = -.21
    outlinedParts.push(pillar)
    box(.10, 1.09, .27, side * 1.043, 2.23, 2, cab, .032)
    box(.055, .11, .24, side * 1.098, 1.54, 2.28, chassis, .023)
    box(.10, .09, 1.43, side * 1.04, 1.71, 2.82, cab, .028)
    const sideWindow = new THREE.Shape()
    sideWindow.moveTo(2.10, 1.73)
    sideWindow.lineTo(3.60, 1.73)
    sideWindow.lineTo(3.42, 2.75)
    sideWindow.lineTo(2.10, 2.75)
    sideWindow.closePath()
    mesh(new THREE.ShapeGeometry(sideWindow), glass, side * 1.075, 0, 0).rotation.y = -Math.PI / 2
    box(.10, .13, .09, side * 1.13, 2.20, 3.47, chassis, .02)
    box(.095, .38, .18, side * 1.24, 2.25, 3.47, chassis, .04)
    box(.54, .1, .45, side * .77, .53, 1.94, steel, .03)
    box(.47, .52, .29, side * .55, 1.96, 2.24, chassis, .065).rotation.x = -.12
  }
  mesh(new THREE.TorusGeometry(.18, .029, 8, 20), chassis, .52, 2.02, 2.97).rotation.x = -.55

  const fairing = new THREE.Shape()
  fairing.moveTo(1.86, 2.83)
  fairing.lineTo(3.43, 2.83)
  fairing.quadraticCurveTo(3.17, 3.12, 2.02, 3.65)
  fairing.quadraticCurveTo(1.86, 3.73, 1.86, 3.56)
  fairing.closePath()
  outlinedParts.push(bodyProfile(fairing, 1.99, cab, .036))

  const tireProfile = [
    [.325, -.16], [.48, -.16], [.552, -.125], [.575, -.07],
    [.575, .07], [.552, .125], [.48, .16], [.325, .16],
  ]
  const tire = new THREE.LatheGeometry(tireProfile.map(([radius, across]) => new THREE.Vector2(radius, across)), 32)
  for (const z of [-2.47, 2.77]) for (const side of [-1, 1]) {
    const wheel = mesh(tire, rubber, side * .94, .575, z)
    wheel.rotation.z = Math.PI / 2
    outlinedParts.push(wheel)
    const rim = mesh(new THREE.CylinderGeometry(.342, .342, .055, 24), steel, side * 1.09, .575, z)
    rim.rotation.z = Math.PI / 2
    const hub = mesh(new THREE.CylinderGeometry(.14, .14, .067, 16), aluminum, side * 1.12, .575, z)
    hub.rotation.z = Math.PI / 2
  }

  const contact = createVehicleContactShadow(2.7, 8.48)
  contact.position.z = -.1
  truck.add(contact)

  const size = 32
  const beamPixels = new Uint8Array(size * size * 4).fill(255)
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const distance = 1 - (row + .5) / size
    const width = .24 + .76 * distance
    const x = Math.abs(2 * (column + .5) / size - 1)
    const across = 1 - THREE.MathUtils.smoothstep(x, width * .25, width)
    const along = THREE.MathUtils.smoothstep(distance, 0, .12) * (1 - THREE.MathUtils.smoothstep(distance, .14, 1))
    beamPixels[(row * size + column) * 4 + 3] = Math.round(255 * across * along)
  }
  const beamMap = new THREE.DataTexture(beamPixels, size, size)
  beamMap.minFilter = beamMap.magFilter = THREE.LinearFilter
  beamMap.needsUpdate = true
  const beamMaterial = new THREE.MeshBasicMaterial({
    color: headlightColor, map: beamMap, transparent: true, opacity: .58,
    depthWrite: false, toneMapped: false, fog: false,
  })
  const beams = new THREE.Group()
  beams.name = 'truck-headlight-beams'
  beams.visible = false
  const beamLength = 5.2
  const beamGeometry = new THREE.PlaneGeometry(1.65, beamLength)
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(beamGeometry, beamMaterial)
    beam.position.set(side * .78, .015, 3.7 + beamLength / 2)
    beam.rotation.x = -Math.PI / 2
    beams.add(beam)
  }
  truck.add(beams)

  // Measure the complete vehicle in model space before parking it in the scene.
  const bodyBounds = new THREE.Box3().setFromObject(body, true)
  const bodySize = bodyBounds.getSize(new THREE.Vector3())
  const outline = new SilhouetteHoverGlow(truck, outlinedParts, 'truck-hover-outline')

  return {
    group: truck,
    hitTarget: body,
    frame() {
      const center = bodyBounds.getCenter(new THREE.Vector3())
      center.x = bodyBounds.max.x
      return graphicFrame(body.matrixWorld, bodySize.z, bodySize.y, center, new THREE.Vector3(1, 0, 0))
    },
    outline,
    setLightsOn(on: boolean, outlineOn = on) {
      lamp.emissiveIntensity = on ? 2.7 : 0
      beams.visible = on
      outline.mesh.visible = outlineOn
    },
  }
}
