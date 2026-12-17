import * as THREE from 'three'
import { makeConcrete } from './concrete-material.ts'
import { PaperPosterHover } from './paper-poster-hover.ts'

type Window = { x: number; y: number; z: number; w: number; h: number; d: number }

function paperGrain() {
  const size = 128
  const pixels = new Uint8Array(size * size)
  const grain = new Uint8Array(size * size)
  let seed = 1871
  for (let i = 0; i < grain.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    grain[i] = seed >>> 24
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const row = y * size
    const fibre = (grain[row + x] + grain[row + (x + 1) % size] + grain[row + (x + 2) % size]) / 3
    pixels[row + x] = 70 + fibre * .44
  }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RedFormat)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(5, 6)
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

const tileRepeat = 4
const tileWidth = .76, tileHeight = 1.52
const tileRed = 220, tileGreen = 210, tileBlue = 168

function beigeTileMaterial(rightWall = false) {
  const tilePixelsX = 64, tilePixelsY = 128
  const width = tilePixelsX * tileRepeat, height = tilePixelsY * tileRepeat
  const pixels = new Uint8Array(width * height * 4)
  const relief = new Uint8Array(width * height)
  const groutTone = rightWall ? 146 : 162
  const tileBrightness = rightWall ? 7 : 0
  const groutEdge = rightWall ? 2.8 : 2
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const column = Math.floor(x / tilePixelsX), row = Math.floor(y / tilePixelsY)
    const u = x % tilePixelsX, v = y % tilePixelsY
    const edge = Math.min(u, tilePixelsX - u, v, tilePixelsY - v)
    const grain = ((x * 37 + y * 71 + x * y * 13) % 47) / 46 - .5
    const face = THREE.MathUtils.smoothstep(edge, groutEdge, groutEdge + 2.4)
    const shade = ((column * 29 + row * 17) % 13) - 6
    const glaze = 2.5 * Math.sin(u * Math.PI / 32) * Math.cos(v * Math.PI / 64)
    const grout = groutTone + grain * 9
    const variation = tileBrightness + shade + glaze + grain * 8
    const index = y * width + x
    pixels.set([
      THREE.MathUtils.lerp(grout + 17, tileRed + variation, face),
      THREE.MathUtils.lerp(grout + 4, tileGreen + variation, face),
      THREE.MathUtils.lerp(grout - 15, tileBlue + variation, face),
      255,
    ], index * 4)
    relief[index] = THREE.MathUtils.lerp(85 + grain * 12, 177 + glaze + grain * 7, face)
  }
  const map = new THREE.DataTexture(pixels, width, height)
  map.colorSpace = THREE.SRGBColorSpace
  const bumpMap = new THREE.DataTexture(relief, width, height, THREE.RedFormat)
  for (const texture of [map, bumpMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.generateMipmaps = true
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.magFilter = THREE.LinearFilter
    texture.anisotropy = 8
    texture.needsUpdate = true
  }
  return new THREE.MeshStandardMaterial({
    map, bumpMap, bumpScale: rightWall ? .075 : .05, roughness: .66,
    ...(rightWall ? { emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .10 } : {}),
  })
}

function sizeBoxTexture(geometry: THREE.BoxGeometry, repeatWidth: number, repeatHeight: number) {
  const { width, height, depth } = geometry.parameters
  const uv = geometry.getAttribute('uv')
  const faces = [[depth, height], [depth, height], [width, depth], [width, depth], [width, height], [width, height]]
  faces.forEach(([span, rise], face) => {
    for (let index = face * 4; index < face * 4 + 4; index++) {
      uv.setXY(index, uv.getX(index) * span / repeatWidth, uv.getY(index) * rise / repeatHeight)
    }
  })
}

function addPaperPosters(building: THREE.Group, wall: THREE.Mesh<THREE.BoxGeometry>, glowScale: number, posterTexture?: THREE.Texture, alternateTexture = posterTexture) {
  const { depth, height } = wall.geometry.parameters
  const columns = 6, rows = 2, posterWidth = 4.24, posterHeight = 5.3
  const firstColumnX = -2 * posterWidth
  const count = columns * rows
  const grain = paperGrain()
  const paper = new THREE.MeshStandardMaterial({ color: '#e4e4e4', roughness: .94, bumpMap: grain, bumpScale: .012 })
  const print = new THREE.MeshStandardMaterial({
    ...(posterTexture ? { map: posterTexture } : {}),
    roughness: .92, metalness: 0, bumpMap: grain, bumpScale: .012,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  })
  const shadow = new THREE.MeshBasicMaterial({ color: '#202020', transparent: true, opacity: .18, depthWrite: false })
  const paperGeometry = new THREE.BoxGeometry(posterWidth, posterHeight, .025)
  // The print supplies the front surface. A second paper face here causes depth fighting.
  const paperFaces = paperGeometry.groups.filter(group => group.materialIndex !== 4)
  const paperIndices = paperFaces.flatMap(face => Array.from(
    { length: face.count }, (_, index) => paperGeometry.index!.getX(face.start + index),
  ))
  paperGeometry.setIndex(paperIndices)
  paperGeometry.clearGroups()
  const sheets = new THREE.InstancedMesh(paperGeometry, paper, count)
  sheets.name = 'poster-paper'
  const prints = new THREE.InstancedMesh(new THREE.PlaneGeometry(posterWidth, posterHeight), print, Math.ceil(count / 2))
  prints.name = 'poster-print'
  const alternatePrint = print.clone()
  alternatePrint.map = alternateTexture ?? null
  const alternatePrints = new THREE.InstancedMesh(prints.geometry, alternatePrint, Math.floor(count / 2))
  alternatePrints.name = 'poster-print-alternate'
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(posterWidth, posterHeight), shadow, count)
  shadows.name = 'poster-shadow'
  const matrix = new THREE.Matrix4()
  const sheetIndices: number[][] = [[], []]
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const index = row * columns + column
    const x = firstColumnX + column * posterWidth
    const y = .04 + height / 2 + ((rows - 1) / 2 - row) * posterHeight
    matrix.makeTranslation(x + .055, y - .055, depth / 2 + .006)
    shadows.setMatrixAt(index, matrix)
    matrix.makeTranslation(x, y, depth / 2 + .07)
    sheets.setMatrixAt(index, matrix)
    matrix.makeTranslation(x, y, depth / 2 + .0825)
    const variant = (row + column) % 2
    const targetPrints = variant === 0 ? prints : alternatePrints
    targetPrints.setMatrixAt(sheetIndices[variant].length, matrix)
    sheetIndices[variant].push(index)
  }
  for (const mesh of [shadows, sheets, prints, alternatePrints]) {
    mesh.computeBoundingSphere()
    building.add(mesh)
  }
  building.userData.posterGrid = { columns, rows, face: 'front' }
  const hover = new PaperPosterHover([prints, alternatePrints], sheets, sheetIndices, glowScale)
  building.add(hover.group)
  return hover
}

function createGlazingMaterials() {
  return {
    backing: new THREE.MeshBasicMaterial({ color: '#181818' }),
    litBacking: new THREE.MeshBasicMaterial({ color: '#777777' }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#a6a6a6', metalness: .18, roughness: .09,
      envMapIntensity: 2.2, clearcoat: 1, clearcoatRoughness: .04,
      transparent: true, opacity: .42, depthWrite: false,
    }),
    frame: new THREE.MeshStandardMaterial({ color: '#292929', metalness: .64, roughness: .3 }),
  }
}

function addWindows(parent: THREE.Group, geometry: THREE.BoxGeometry, material: THREE.Material, windows: Window[]) {
  if (!windows.length) return
  const panes = new THREE.InstancedMesh(geometry, material, windows.length)
  const matrix = new THREE.Matrix4()
  windows.forEach((window, index) => {
    matrix.makeScale(window.w, window.h, window.d)
    matrix.setPosition(window.x, window.y, window.z)
    panes.setMatrixAt(index, matrix)
  })
  panes.computeBoundingSphere()
  parent.add(panes)
}

/** Fill the four blocks beyond the sidewalks, reserving one lot for the existing corner building. */
export function createOuterBuildings(
  sidewalkEdge: number, groundEdge: number, posterTexture?: THREE.Texture, alternatePosterTexture = posterTexture, posterGlowScale = 1,
) {
  const city = new THREE.Group()
  city.name = 'outer-buildings'
  let posterHover: PaperPosterHover | undefined
  const lotSize = (groundEdge - sidewalkEdge) / 3
  const roof = makeConcrete([160, 157, 148], .85)
  roof.color.set('#707070')
  const ground = new THREE.MeshStandardMaterial({ color: '#383838', roughness: .98 })
  const glazing = createGlazingMaterials()
  const unitBox = new THREE.BoxGeometry(1, 1, 1)

  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const block = new THREE.Group()
    block.name = `outer-block-${sx}-${sz}`
    city.add(block)

    // A continuous gray base covers the narrow seams between adjacent lots.
    const base = new THREE.Mesh(new THREE.BoxGeometry(groundEdge - sidewalkEdge, .12, groundEdge - sidewalkEdge), ground)
    base.position.set(sx * (sidewalkEdge + groundEdge) / 2, -.01, sz * (sidewalkEdge + groundEdge) / 2)
    block.add(base)

    for (let ix = 0; ix < 3; ix++) for (let iz = 0; iz < 3; iz++) {
      if (sx === 1 && sz === -1 && ix === 0 && iz === 0) continue

      const building = new THREE.Group()
      building.name = `building-${sx}-${sz}-${ix}-${iz}`
      building.position.set(sx * (sidewalkEdge + (ix + .5) * lotSize), 0, sz * (sidewalkEdge + (iz + .5) * lotSize))
      block.add(building)

      const variant = (ix * 3 + iz * 5 + (sx + 1) + (sz + 1) * 2) % 6
      const width = lotSize - 1.1 - (variant % 3) * .35
      const depth = lotSize - 1.1 - ((variant + 1) % 3) * .35
      const upperLeft = sx === -1 && sz === -1 && ix === 0 && iz === 0
      const buildingIndex = ((sx + 1) / 2) * 18 + ((sz + 1) / 2) * 9 + ix * 3 + iz
      const shade = 56 + ((buildingIndex * 11) % 36) * 4
      const channel = shade.toString(16).padStart(2, '0')
      const wall = upperLeft ? beigeTileMaterial() : roof.clone()
      if (!upperLeft) wall.color.set(`#${channel.repeat(3)}`)
      const roofMaterial = upperLeft ? makeConcrete([tileRed, tileGreen, tileBlue], .65) : roof
      const floors = 4 + (ix * 2 + iz * 3 + variant) % 6
      const height = 4 + floors * 3.3

      // The right wall needs stronger grout contrast at the scene camera's grazing angle.
      const wallFaces = upperLeft ? [beigeTileMaterial(true), wall, wall, wall, wall, wall] : wall
      const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallFaces)
      sizeBoxTexture(body.geometry, upperLeft ? tileWidth * tileRepeat : 9, upperLeft ? tileHeight * tileRepeat : 9)
      body.name = 'building-body'
      body.position.y = .04 + height / 2
      building.add(body)

      const cap = new THREE.Mesh(new THREE.BoxGeometry(width + .35, .35, depth + .35), roofMaterial)
      if (upperLeft) cap.name = 'poster-building-roof'
      sizeBoxTexture(cap.geometry, 9, 9)
      cap.position.y = height + .22
      building.add(cap)
      if (variant % 2 === 0) {
        const rooftop = new THREE.Mesh(new THREE.BoxGeometry(width * .3, 1.5, depth * .25), upperLeft ? wall : roofMaterial)
        if (upperLeft) sizeBoxTexture(rooftop.geometry, tileWidth * tileRepeat, tileHeight * tileRepeat)
        rooftop.position.set(width * .13, height + 1.12, -depth * .15)
        building.add(rooftop)
      }

      if (upperLeft) {
        building.userData.facade = 'beige-tile'
        posterHover = addPaperPosters(building, body, posterGlowScale, posterTexture, alternatePosterTexture)
        continue
      }

      const backings: Window[] = [], litBackings: Window[] = [], glass: Window[] = [], frames: Window[] = []
      const baysX = Math.max(3, Math.floor(width / 4.6))
      const baysZ = Math.max(3, Math.floor(depth / 4.6))
      const paneHeight = 1.72
      for (let floor = 0; floor < floors; floor++) {
        const y = 2.75 + floor * 3.3
        for (let face = 0; face < 4; face++) {
          const alongX = face < 2
          const count = alongX ? baysX : baysZ
          const span = alongX ? width : depth
          const paneWidth = Math.min(2.8, span / count * .63)
          for (let bay = 0; bay < count; bay++) {
            const offset = -span / 2 + span * (bay + .5) / count
            const sign = face === 0 || face === 2 ? 1 : -1
            const wallEdge = alongX ? depth / 2 : width / 2
            const panel = (across: number, level: number, outward: number, w: number, h: number, thickness: number): Window => alongX
              ? { x: across, y: level, z: sign * (wallEdge + outward), w, h, d: thickness }
              : { x: sign * (wallEdge + outward), y: level, z: across, w: thickness, h, d: w }
            const backing = panel(offset, y, .045, paneWidth, paneHeight, .05)
            const backingSet = (floor * 7 + bay * 3 + face + variant) % 11 === 0 ? litBackings : backings
            backingSet.push(backing)
            glass.push(panel(offset, y, .105, paneWidth, paneHeight, .035))
            for (const side of [-1, 1]) {
              frames.push(panel(offset + side * paneWidth / 2, y, .115, .075, paneHeight + .13, .12))
              frames.push(panel(offset, y + side * paneHeight / 2, .115, paneWidth + .13, .075, .12))
            }
            frames.push(panel(offset, y, .13, .055, paneHeight, .09))
          }
        }
      }
      addWindows(building, unitBox, glazing.backing, backings)
      addWindows(building, unitBox, glazing.litBacking, litBackings)
      addWindows(building, unitBox, glazing.glass, glass)
      addWindows(building, unitBox, glazing.frame, frames)
    }
  }
  return Object.assign(city, { posterHover })
}
