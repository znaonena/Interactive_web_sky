// Bake surface wear into the street artwork so its fine details filter with distance.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = path.join(root, 'public/textures')
const scale = 4
const width = 640 * scale, height = 290 * scale
// Artwork number, center from the top left, printed width, clockwise tilt.
// Back sheets come first. The space between clusters belongs to the spray lettering.
const layout = [
  [1, 131, 38, 211, -5], [3, 69, 213, 99, 7], [5, 262, 204, 86, 4],
  [4, 375, 48, 72, -4], [6, 527, 157, 87, 8], [2, 548, 247, 153, -7],
  [9, 556, 43, 113, 4], [8, 153, 173, 31, -8], [7, 89, 247, 103, -5],
  [11, 435, 217, 47, -10], [12, 34, 84, 38, 9], [10, 181, 235, 46, 8],
  [13, 604, 117, 49, -4], [14, 281, 40, 46, 5],
]

function hash(x, y, seed) {
  let n = Math.imul(x + seed, 374761393) + Math.imul(y, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function noise(x, y, seed) {
  const i = Math.floor(x), j = Math.floor(y)
  const u = x - i, v = y - j
  const a = hash(i, j, seed) * (1 - u) + hash(i + 1, j, seed) * u
  const b = hash(i, j + 1, seed) * (1 - u) + hash(i + 1, j + 1, seed) * u
  return a * (1 - v) + b * v
}

const clamp = value => Math.max(0, Math.min(1, value))

const paperStock = [241, 230, 208]

function agePrint(data, w, h, channels, seed) {
  // Work in sheet coordinates so fibres and worn margins survive on the smaller pasted prints.
  const scale = w / 450
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const px = x / scale, py = y / scale
    const edge = Math.min(x, y, w - 1 - x, h - 1 - y) / scale
    const pulp = noise(px / 26, py / 22, seed)
    const fibre = noise((px + py * .45) / 4.8, py / .9, seed + 1)
    const tooth = noise(px / 1.7, py / 1.7, seed + 2)
    const margin = Math.exp(-edge / 7) * (.35 + .65 * pulp)
    const abrasion = clamp((fibre * .67 + tooth * .33 - .58) * 1.8)
    const fade = .025 + pulp * .045 + abrasion * .43 + margin * (.08 + .36 * tooth)
    const shade = .97 + (pulp - .5) * .08 + (fibre - .5) * .05 - margin * .07
    const i = (y * w + x) * channels
    for (let c = 0; c < 3; c++) {
      const stock = paperStock[c]
      const ink = data[i + c] * stock / 255
      data[i + c] = Math.min(255, (ink + (stock - ink) * fade) * shade)
    }
  }
}

const posterDir = path.join(root, 'public/posters')
for (const [i, name] of ['no-party-wall-poster', 'asia-tour-wall-poster'].entries()) {
  const { data, info } = await sharp(path.join(posterDir, name + '.jpg')).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  agePrint(data, info.width, info.height, info.channels, 103 + i * 13)
  await sharp(data, { raw: info }).webp({ quality: 93 }).toFile(path.join(posterDir, name + '-aged.webp'))
}

const clear = { r: 0, g: 0, b: 0, alpha: 0 }
const prints = [], reliefs = []
for (const [id, cx, cy, span, tilt] of layout) {
  const source = path.join(root, '벽스티커', `벽스티커${id}.png`)
  const artwork = sharp(source).resize(span * scale)
  // The six-panel print has open gaps between its individual pieces of paper.
  if (id === 1) artwork.ensureAlpha()
  else artwork.flatten({ background: 'white' }).removeAlpha()
  const { data, info } = await artwork.toColourspace('srgb').raw().toBuffer({ resolveWithObject: true })
  const w = info.width, h = info.height
  agePrint(data, w, h, info.channels, id)
  const color = Buffer.alloc(w * h * 4), relief = Buffer.alloc(color.length)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    const grain = hash(x, y, id)
    const fibre = noise(x / 7, y / 1.4, id)
    const paste = noise(x / 37, y / 39, id)
    const edge = Math.min(x, y, w - 1 - x, h - 1 - y)
    const nick = noise(x / 6, y / 6, id + 16) * 2 + grain * .8
    const sourcePixel = i * info.channels
    const coverage = info.channels === 4 ? data[sourcePixel + 3] : 255
    const alpha = Math.round(coverage * clamp(edge + 1 - nick))
    // A tapered pressure crease and a lifted corner give each print a distinct profile.
    const u = x / w, v = y / h
    const line = (v - .25 - .43 * hash(id, 2, 11) - (u - .5) * .48) * h + 2 * Math.sin(u * 9 + id)
    const taper = Math.sin(Math.PI * u) ** 2
    const ridge = Math.exp(-((line / 3.5) ** 2)) * taper
    const trough = Math.exp(-(((line - 3.5) / 5) ** 2)) * taper
    const cornerX = id % 2 ? x : w - x
    const cornerY = id % 3 ? h - y : y
    const corner = Math.exp(-(cornerX * .65 + cornerY) / 12)
    const fleck = clamp((2.8 + nick - edge) / 3) * (.24 + .44 * fibre)
    const shade = .95 + (paste - .5) * .075 + (fibre - .5) * .038 + ridge * .15 - trough * .11 + corner * .10
    for (let c = 0; c < 3; c++) {
      const stock = paperStock[c]
      const ink = data[sourcePixel + c]
      color[i * 4 + c] = Math.max(0, Math.min(255, (ink * (1 - fleck) + stock * fleck) * shade + 4 + (grain - .5) * 8))
    }
    color[4 * i + 3] = relief[4 * i + 3] = alpha
    const elevation = Math.round(80 + paste * 18 + fibre * 9 + grain * 5 + ridge * 50 + corner * 78)
    relief.fill(elevation, i * 4, i * 4 + 3)
  }
  const rotated = async pixels => sharp(pixels, { raw: { width: w, height: h, channels: 4 } })
    .rotate(tilt, { background: clear }).png().toBuffer({ resolveWithObject: true })
  const sheet = await rotated(color)
  const left = Math.round(cx * scale - sheet.info.width / 2)
  const top = Math.round(cy * scale - sheet.info.height / 2)
  // Contact darkening is printed under this sheet, including where it laps an earlier one.
  const padding = 8
  const shadow = await sharp(sheet.data).extend({ top: padding, bottom: padding, left: padding, right: padding, background: clear })
    .linear([0, 0, 0, .47], [37, 30, 26, 0]).blur(2.1).png().toBuffer()
  prints.push({ input: shadow, left: left - padding + 2, top: top - padding + 4 }, { input: sheet.data, left, top })
  reliefs.push({ input: (await rotated(relief)).data, left, top })
}
const canvas = background => sharp({ create: { width, height, channels: 4, background } })
await canvas(clear).composite(prints).webp({ quality: 93, alphaQuality: 100, effort: 6 }).toFile(path.join(output, 'graffiti-wall-posters.webp'))
await canvas('#303030').composite(reliefs).removeAlpha().webp({ quality: 84 }).toFile(path.join(output, 'graffiti-wall-paper-relief.webp'))
