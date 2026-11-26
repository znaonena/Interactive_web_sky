import * as THREE from 'three'

export const BLOCK_EXTENT = 114
export const GROUND_SIZE = 256

type Style = 'sandstone' | 'charcoal' | 'terracotta' | 'ivory' | 'copper' | 'warehouse'
type Axis = 'x' | 'z'
type Instance = { x: number; y: number; z: number; w: number; h: number; d: number }
type Lot = { id: string; axis: Axis; start: number; width: number; depth: number; floors: number; style: Style; label: string }

function randomSequence(seed: number) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}

function cladding(style: Style) {
  const palettes: Record<Style, [number, number, number]> = {
    sandstone: [161, 146, 118], charcoal: [57, 65, 66], terracotta: [82, 124, 155],
    ivory: [187, 187, 171], copper: [73, 107, 100], warehouse: [121, 126, 119],
  }
  const color = palettes[style], random = randomSequence(color[0] * 137)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const ctx = canvas.getContext('2d')!
  const pixels = ctx.createImageData(512, 512)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - .5) * 17
    for (let c = 0; c < 3; c++) pixels.data[i + c] = color[c] + grain
    pixels.data[i + 3] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  if (style === 'terracotta' || style === 'sandstone') {
    const rows = style === 'terracotta' ? 24 : 8, cols = style === 'terracotta' ? 10 : 4
    const w = 512 / cols, h = 512 / rows
    ctx.strokeStyle = style === 'terracotta' ? '#344f66' : '#817b6b'; ctx.lineWidth = 1.3
    for (let row = 0; row < rows; row++) for (let col = -1; col < cols; col++) {
      ctx.strokeRect(col * w + (row % 2) * w / 2, row * h, w, h)
    }
  } else if (style === 'charcoal' || style === 'copper') {
    for (let x = 0; x < 512; x += style === 'copper' ? 128 : 32) {
      ctx.fillStyle = 'rgba(12,24,23,.28)'; ctx.fillRect(x, 0, 2, 512)
      ctx.fillStyle = 'rgba(208,222,215,.13)'; ctx.fillRect(x + 2, 0, 1, 512)
    }
  } else if (style === 'warehouse') {
    ctx.strokeStyle = '#696e68'; ctx.lineWidth = 1.4; ctx.strokeRect(0, 0, 512, 256); ctx.strokeRect(0, 256, 512, 256)
  }
  const map = new THREE.CanvasTexture(canvas), bumpMap = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  for (const texture of [map, bumpMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(1 / 4, 1 / 3.6); texture.anisotropy = 8
  }
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: .009, roughness: style === 'copper' ? .5 : .88, metalness: style === 'copper' ? .6 : style === 'charcoal' ? .35 : .04 })
}

function metricUV(geometry: THREE.BoxGeometry) {
  const p = geometry.getAttribute('position'), n = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv')
  for (let i = 0; i < p.count; i++) uv.setXY(i, Math.abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i), Math.abs(n.getY(i)) > .5 ? p.getZ(i) : p.getY(i))
}

function boxes(parent: THREE.Object3D, material: THREE.Material, instances: Instance[], castShadow = false) {
  if (!instances.length) return
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, instances.length)
  const matrix = new THREE.Matrix4(), rotation = new THREE.Quaternion()
  instances.forEach((p, i) => {
    matrix.compose(new THREE.Vector3(p.x, p.y, p.z), rotation, new THREE.Vector3(p.w, p.h, p.d))
    mesh.setMatrixAt(i, matrix)
  })
  mesh.castShadow = castShadow; mesh.receiveShadow = true
  mesh.computeBoundingBox(); mesh.computeBoundingSphere(); parent.add(mesh)
}

function shopSign(label: string, color: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512; canvas.height = 128
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = color; ctx.fillRect(0, 0, 512, 128)
  ctx.fillStyle = '#e8e2cc'; ctx.font = '500 40px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(label, 256, 68, 470)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#d6c8a7', emissiveIntensity: .3, roughness: .7 })
}

const SCHEMES: Record<number, { axis: Axis; start: number; items: [number, number, Style, string][] }[]> = {
  1: [
    { axis: 'x', start: 44, items: [[16, 5, 'sandstone', 'ARCHIVE'], [14, 8, 'charcoal', 'STUDIO 08'], [18, 4, 'terracotta', 'ATELIER']] },
    { axis: 'z', start: 44, items: [[13, 3, 'ivory', 'BOOKS'], [18, 7, 'copper', 'FORM HOUSE'], [15, 2, 'warehouse', 'WORKS']] },
  ],
  2: [
    { axis: 'x', start: 59, items: [[13, 4, 'terracotta', 'COFFEE'], [17, 7, 'charcoal', 'DESIGN OFFICE'], [15, 3, 'ivory', 'GALLERY']] },
    { axis: 'z', start: 61, items: [[17, 5, 'sandstone', 'LIBRARY'], [13, 6, 'copper', 'STUDIO'], [14, 2, 'warehouse', 'PRINT WORKS']] },
  ],
  3: [
    { axis: 'x', start: 44, items: [[15, 6, 'copper', 'OBJECT'], [18, 4, 'ivory', 'PAPER & BOOK'], [14, 8, 'charcoal', 'OFFICE 03']] },
    { axis: 'z', start: 44, items: [[16, 2, 'warehouse', 'MARKET'], [14, 5, 'terracotta', 'RESIDENCE'], [18, 7, 'sandstone', 'ATELIER 12']] },
  ],
}

export function createStreetExtensions(cornerIndex: number) {
  const streets = new THREE.Group()
  streets.name = `street-extensions-${cornerIndex}`
  const wallMaterials = new Map<Style, THREE.MeshStandardMaterial>()
  const trim = new THREE.MeshStandardMaterial({ color: '#293432', metalness: .65, roughness: .4 })
  const lightStone = new THREE.MeshStandardMaterial({ color: '#b2ad97', roughness: .84 })
  const roofMaterial = new THREE.MeshStandardMaterial({ color: '#303b3d', metalness: .45, roughness: .65 })
  const glass = new THREE.MeshPhysicalMaterial({ color: '#293e43', metalness: .55, roughness: .19, clearcoat: .4, envMapIntensity: 1.5 })
  const warm = new THREE.MeshStandardMaterial({ color: '#b6ae92', emissive: '#ceba89', emissiveIntensity: .4, roughness: .48, metalness: .18 })
  const lamp = new THREE.MeshStandardMaterial({ color: '#e7d6ac', emissive: '#eddbac', emissiveIntensity: .9 })

  for (const row of SCHEMES[cornerIndex] ?? []) {
    let start = row.start
    row.items.forEach(([width, floors, style, label], index) => {
      const lot: Lot = { id: `${cornerIndex}-${row.axis}-${index}`, axis: row.axis, start, width, depth: 22, floors, style, label }
      start += width + 1.4
      if (!wallMaterials.has(style)) wallMaterials.set(style, cladding(style))
      const wall = wallMaterials.get(style)!
      const building = new THREE.Group()
      building.name = `building-street-${lot.id}`
      const height = 4.5 + (floors - 1) * 3.3
      building.userData = { floors, height, style, lot }
      building.position.set(row.axis === 'x' ? lot.start + width / 2 : 29, 0, row.axis === 'z' ? lot.start + width / 2 : 29)
      building.rotation.y = row.axis === 'z' ? Math.PI / 2 : 0
      streets.add(building)
      const w = width - 1, depth = lot.depth - 2, front = .4 - depth / 2
      const bodyGeometry = new THREE.BoxGeometry(w, height, depth)
      metricUV(bodyGeometry)
      const body = new THREE.Mesh(bodyGeometry, wall)
      body.position.set(0, height / 2 + .32, .4); body.castShadow = true; body.receiveShadow = true; building.add(body)

      boxes(building, lightStone, [
        { x: 0, y: .47, z: .4, w: w + .25, h: .3, d: depth + .25 },
        { x: 0, y: height + .4, z: .4, w: w + .5, h: .2, d: depth + .4 },
      ], true)
      if (style === 'copper' || style === 'warehouse') {
        // A shallow pitched roof gives these buildings a different silhouette.
        const rise = style === 'warehouse' ? 1.65 : 1.1
        const roofShape = new THREE.Shape()
        roofShape.moveTo(-w / 2 - .15, 0); roofShape.lineTo(0, rise); roofShape.lineTo(w / 2 + .15, 0); roofShape.closePath()
        const roofGeometry = new THREE.ExtrudeGeometry(roofShape, { depth: depth + .3, bevelEnabled: false })
        const roof = new THREE.Mesh(roofGeometry, roofMaterial)
        roof.position.set(0, height + .5, .4 - (depth + .3) / 2); roof.castShadow = true; building.add(roof)
      } else {
        boxes(building, style === 'charcoal' ? trim : lightStone, [
          { x: 0, y: height + .75, z: front, w: w + .3, h: .5, d: .18 },
          { x: 0, y: height + .75, z: .4 + depth / 2, w: w + .3, h: .5, d: .18 },
          { x: -w / 2, y: height + .75, z: .4, w: .18, h: .5, d: depth },
          { x: w / 2, y: height + .75, z: .4, w: .18, h: .5, d: depth },
        ])
        boxes(building, trim, [{ x: w * .2, y: height + .85, z: 3, w: 2, h: .7, d: 2.4 }], true)
      }

      const facadeSides = [
        { x: 0, z: front - .02, rotation: Math.PI, width: w },
        { x: -w / 2 - .02, z: .4, rotation: -Math.PI / 2, width: depth },
        { x: w / 2 + .02, z: .4, rotation: Math.PI / 2, width: depth },
      ]
      facadeSides.forEach((side, faceIndex) => {
        const facade = new THREE.Group()
        facade.position.set(side.x, 0, side.z); facade.rotation.y = side.rotation; building.add(facade)
        const panes: Instance[] = [], litPanes: Instance[] = [], frames: Instance[] = [], ledges: Instance[] = [], fins: Instance[] = []
        const bayPitch = style === 'charcoal' ? 2.3 : style === 'warehouse' ? 3.7 : style === 'ivory' ? 3.2 : 2.85
        const bays = Math.max(2, Math.floor(side.width / bayPitch))
        const pitch = side.width / bays
        for (let floor = 0; floor < floors; floor++) {
          const y = floor === 0 ? 2.3 : 4.5 + (floor - 1) * 3.3 + 1.65
          const windowHeight = floor === 0 ? 3.1 : style === 'charcoal' ? 1.75 : style === 'warehouse' ? 2.35 : 2.1
          for (let bay = 0; bay < bays; bay++) {
            const x = -side.width / 2 + pitch * (bay + .5)
            const windowWidth = pitch * (floor === 0 ? .86 : style === 'sandstone' || style === 'ivory' ? .54 : .76)
            const pane = { x, y, z: .1, w: windowWidth, h: windowHeight, d: .045 }
            const targetPanes = (bay * 3 + floor + cornerIndex + faceIndex) % 7 < 2 ? litPanes : panes
            targetPanes.push(pane)
            for (const direction of [-1, 1]) {
              frames.push({ x: x + direction * (windowWidth / 2 + .035), y, z: .11, w: .07, h: windowHeight + .14, d: .12 })
              frames.push({ x, y: y + direction * (windowHeight / 2 + .035), z: .11, w: windowWidth + .14, h: .07, d: .12 })
            }
            if (style === 'warehouse') {
              frames.push({ x, y, z: .15, w: .05, h: windowHeight, d: .05 })
              frames.push({ x, y, z: .15, w: windowWidth, h: .05, d: .05 })
            }
            if (style === 'sandstone' || style === 'terracotta' || style === 'ivory') {
              ledges.push({ x, y: y - windowHeight / 2 - .13, z: .17, w: windowWidth + .32, h: .16, d: .34 })
            }
            if (style === 'ivory' && floor > 0 && bay % 2 === 0 && faceIndex === 0) {
              // Small projecting balconies, kept inside the reserved front margin.
              ledges.push({ x, y: y - 1.2, z: .48, w: windowWidth + .5, h: .14, d: .95 })
              frames.push({ x, y: y - .55, z: .92, w: windowWidth + .5, h: .045, d: .045 })
              for (let post = -2; post <= 2; post++) frames.push({ x: x + post * (windowWidth + .4) / 4, y: y - .88, z: .92, w: .025, h: .64, d: .025 })
            }
          }
          if (floor > 0 && style !== 'copper') ledges.push({ x: 0, y: y + 1.58, z: .1, w: side.width, h: style === 'sandstone' ? .2 : .1, d: .2 })
        }
        if (style === 'charcoal' || style === 'copper') {
          for (let x = -side.width / 2 + .2; x < side.width / 2; x += style === 'charcoal' ? .8 : 1.6) fins.push({ x, y: (height + 4.5) / 2, z: .18, w: .065, h: height - 4.5, d: .3 })
        }
        boxes(facade, glass, panes); boxes(facade, warm, litPanes); boxes(facade, trim, frames)
        boxes(facade, style === 'charcoal' ? trim : lightStone, ledges); boxes(facade, trim, fins)
        if (faceIndex === 0) {
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(6.5, w * .65), .52), shopSign(lot.label, style === 'terracotta' ? '#2f4e68' : style === 'copper' ? '#28473e' : '#333e3c'))
          sign.position.set(0, 4.08, .27); facade.add(sign)
          boxes(facade, trim, [{ x: 0, y: 3.72, z: .61, w: w - .5, h: .11, d: 1.15 }], true)
          boxes(facade, lamp, [{ x: 0, y: 3.65, z: .95, w: w - 1, h: .025, d: .05 }])
        }
      })
    })
  }
  return streets
}

/** Check full architectural envelopes, including roofs, awnings and balconies. */
export function checkBuildingClearances(city: THREE.Object3D) {
  city.updateMatrixWorld(true)
  const buildings: { name: string; bounds: THREE.Box3 }[] = []
  city.traverse(object => {
    if (object.name.startsWith('building-') && object.userData.floors) buildings.push({ name: object.name, bounds: new THREE.Box3().setFromObject(object) })
  })
  let minimumGap = Infinity
  for (let i = 0; i < buildings.length; i++) for (let j = i + 1; j < buildings.length; j++) {
    const a = buildings[i], b = buildings[j]
    const x = Math.max(a.bounds.min.x - b.bounds.max.x, b.bounds.min.x - a.bounds.max.x)
    const z = Math.max(a.bounds.min.z - b.bounds.max.z, b.bounds.min.z - a.bounds.max.z)
    if (x < -.01 && z < -.01) throw new Error(`Building overlap: ${a.name} / ${b.name}`)
    minimumGap = Math.min(minimumGap, Math.hypot(Math.max(0, x), Math.max(0, z)))
  }
  return { buildings: buildings.length, minimumGap }
}
