import sharp from 'sharp'
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Trace the supplied dark mark, not the white JPEG background. The contours
// are kept as real polygons so both the silhouette and its openings extrude.
const root = new URL('../', import.meta.url)
const files = await readdir(root)
const sourceName = files.find(name => name.toLowerCase().endsWith('.jpg') && name.normalize('NFC').includes('로고'))
if (!sourceName) throw new Error('Logo source JPG is missing from the project root')
const source = join(root.pathname, sourceName)
const assetDir = join(root.pathname, 'src/assets')
await mkdir(assetDir, { recursive: true })
await copyFile(source, join(assetDir, 'logo-source.jpg'))

const { data, info } = await sharp(source).flatten({ background: '#ffffff' }).resize({ width: 2500 }).blur(0.8).greyscale().raw().toBuffer({ resolveWithObject: true })
const { width, height } = info
const mask = new Uint8Array(width * height)
let minX = width, minY = height, maxX = 0, maxY = 0
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const i = y * width + x
    if (data[i] < 118) {
      mask[i] = 1
      minX = Math.min(minX, x); maxX = Math.max(maxX, x)
      minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
  }
}
if (minX >= maxX) throw new Error('No dark logo pixels found')
const at = (x, y) => x >= 0 && x < width && y >= 0 && y < height && mask[y * width + x]
const outgoing = new Map()
const edges = []
const key = (x, y) => `${x},${y}`
function add(x1, y1, x2, y2, dir) {
  const edge = { x1, y1, x2, y2, dir, used: false }
  edges.push(edge)
  const k = key(x1, y1)
  if (!outgoing.has(k)) outgoing.set(k, [])
  outgoing.get(k).push(edge)
}
for (let y = minY; y <= maxY; y++) {
  for (let x = minX; x <= maxX; x++) {
    if (!at(x, y)) continue
    if (!at(x, y - 1)) add(x, y, x + 1, y, 0)
    if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1, 1)
    if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1, 2)
    if (!at(x - 1, y)) add(x, y + 1, x, y, 3)
  }
}
function area(points) {
  let sum = 0
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length]
    sum += a[0] * b[1] - b[0] * a[1]
  }
  return sum / 2
}
function simplifyOpen(points, tolerance = 0.35) {
  if (points.length <= 2) return points
  const first = points[0], last = points.at(-1)
  const dx = last[0] - first[0], dy = last[1] - first[1]
  const length2 = dx * dx + dy * dy
  let best = -1, index = -1
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]
    const t = length2 ? Math.max(0, Math.min(1, ((p[0] - first[0]) * dx + (p[1] - first[1]) * dy) / length2)) : 0
    const distance2 = (p[0] - first[0] - t * dx) ** 2 + (p[1] - first[1] - t * dy) ** 2
    if (distance2 > best) { best = distance2; index = i }
  }
  if (best <= tolerance * tolerance) return [first, last]
  return [...simplifyOpen(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplifyOpen(points.slice(index), tolerance)]
}
function simplifyClosed(points) {
  // Subpixel smoothing removes raster staircase normals, while retaining the
  // traced outline. At this resolution the kernel spans less than 0.3% of height.
  for (let pass = 0; pass < 4; pass++) {
    points = points.map((_, i) => {
      const p = offset => points[(i + offset + points.length) % points.length]
      return [0, 1].map(axis => (p(-2)[axis] + 2 * p(-1)[axis] + 3 * p(0)[axis] + 2 * p(1)[axis] + p(2)[axis]) / 9)
    })
  }
  const half = Math.floor(points.length / 2)
  return [...simplifyOpen(points.slice(0, half + 1)).slice(0, -1), ...simplifyOpen([...points.slice(half), points[0]]).slice(0, -1)]
}
const loops = []
for (const start of edges) {
  if (start.used) continue
  const points = []
  let edge = start
  while (edge && !edge.used) {
    edge.used = true
    points.push([edge.x1, edge.y1])
    const choices = (outgoing.get(key(edge.x2, edge.y2)) || []).filter(candidate => !candidate.used)
    choices.sort((a, b) => {
      const rank = d => ({ 1: 0, 0: 1, 3: 2, 2: 3 })[d]
      return rank((a.dir - edge.dir + 4) % 4) - rank((b.dir - edge.dir + 4) % 4)
    })
    edge = choices[0]
  }
  if (points.length > 8 && Math.abs(area(points)) > 80) loops.push(simplifyClosed(points))
}
loops.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))
const main = loops[0]
const bounds = { minX: Math.min(...main.map(p => p[0])), maxX: Math.max(...main.map(p => p[0])), minY: Math.min(...main.map(p => p[1])), maxY: Math.max(...main.map(p => p[1])) }
const scale = 1 / (bounds.maxY - bounds.minY)
const encode = points => points.map(([x, y]) => [Number(((x - (bounds.minX + bounds.maxX) / 2) * scale).toFixed(5)), Number(((bounds.maxY - y) * scale).toFixed(5))])
const contours = { width: Number(((bounds.maxX - bounds.minX) * scale).toFixed(5)), height: 1, outer: encode(main), holes: loops.slice(1).filter(loop => area(loop) < 0).map(encode) }
await writeFile(join(assetDir, 'logo-contours.json'), JSON.stringify(contours))
const svgPath = loops.map(loop => `M${loop.map(([x, y]) => `${(x - bounds.minX).toFixed(3)},${(y - bounds.minY).toFixed(3)}`).join('L')}Z`).join('')
await writeFile(join(assetDir, 'logo-vector.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${bounds.maxX - bounds.minX} ${bounds.maxY - bounds.minY}"><path fill="black" fill-rule="evenodd" d="${svgPath}"/></svg>`)
console.log(JSON.stringify({ source: sourceName, pixels: [width, height], bounds, contourCount: loops.length, holes: contours.holes.length, vertices: loops.map(loop => loop.length) }))
