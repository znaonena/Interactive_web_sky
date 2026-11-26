import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { ClawGame, DECK, OUTLET } from './claw-game'
import type { Toy } from './claw-game'

const sphere = new THREE.SphereGeometry(1, 28, 20)
const unitY = new THREE.Vector3(0, 1, 0)
const cream = '#f2eadc'

function textureCanvas(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
  draw(canvas.getContext('2d')!)
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export class ClawScene {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(36, 1, .1, 100)
  controls: OrbitControls
  private game: ClawGame
  private cabinet = new THREE.Group()
  private claw = new THREE.Group()
  private gantry = new THREE.Group()
  private trolley = new THREE.Group()
  private cable: THREE.Mesh
  private marker = new THREE.Group()
  private fingers: THREE.Mesh[][] = []
  private joints: THREE.Mesh[][] = []
  private plushes = new Map<number, THREE.Group>()
  private fabric: THREE.CanvasTexture
  private clothMaterials = new Map<string, THREE.MeshPhysicalMaterial>()
  private metal = new THREE.MeshStandardMaterial({ color: '#d9d8d1', metalness: .92, roughness: .19 })
  private dark = new THREE.MeshStandardMaterial({ color: '#353b39', roughness: .4, metalness: .35 })
  private cabinetRed = new THREE.MeshPhysicalMaterial({ color: '#b91f27', roughness: .3, metalness: .2, clearcoat: .7, clearcoatRoughness: .18 })
  private ivory = new THREE.MeshStandardMaterial({ color: cream, roughness: .36, metalness: .16 })
  private elapsed = 0

  constructor(canvas: HTMLCanvasElement, game: ClawGame) {
    this.game = game
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = .98
    this.scene.background = new THREE.Color('#eae6df')
    this.scene.fog = new THREE.Fog('#eae6df', 28, 65)
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const room = new RoomEnvironment()
    this.scene.environment = pmrem.fromScene(room, .04).texture
    room.dispose(); pmrem.dispose()
    this.scene.environmentIntensity = .55
    this.fabric = textureCanvas(512, 512, ctx => {
      ctx.fillStyle = '#f6f3ec'; ctx.fillRect(0, 0, 512, 512)
      let seed = 17
      const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
      for (let i = 0; i < 20000; i++) {
        const x = random() * 512, y = random() * 512
        ctx.strokeStyle = random() > .5 ? 'rgba(255,255,255,.45)' : 'rgba(99,85,66,.16)'
        ctx.lineWidth = .5 + random(); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + random() * 2 - 1, y + 2 + random() * 3); ctx.stroke()
      }
    })
    this.fabric.wrapS = this.fabric.wrapT = THREE.RepeatWrapping; this.fabric.repeat.set(3, 3)
    this.scene.add(new THREE.HemisphereLight('#fff7e8', '#b4b6aa', 1.05))
    const key = new THREE.DirectionalLight('#fff5df', 2.6); key.position.set(-6, 13, 7)
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.left = -9; key.shadow.camera.right = 9; key.shadow.camera.top = 12; key.shadow.camera.bottom = -8
    key.shadow.normalBias = .025; key.shadow.bias = -.0002; this.scene.add(key)
    const rim = new THREE.DirectionalLight('#e6f0ff', 1.7); rim.position.set(7, 9, -5); this.scene.add(rim)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#eae6df', roughness: .86 }))
    floor.rotation.x = -Math.PI / 2; floor.position.y = -.08; floor.receiveShadow = true; this.scene.add(floor)
    this.scene.add(this.cabinet)
    this.buildCabinet()
    this.buildClaw()
    this.cable = this.mesh(new THREE.CylinderGeometry(.027, .027, 1, 12), this.dark, [0, 7.1, .25], this.scene)
    const ring = new THREE.Mesh(new THREE.RingGeometry(.36, .385, 64), new THREE.MeshBasicMaterial({ color: '#b86450', transparent: true, opacity: .55, side: THREE.DoubleSide }))
    ring.rotation.x = -Math.PI / 2; this.marker.add(ring)
    for (const angle of [0, Math.PI / 2]) {
      const line = this.box([.17, .008, .015], [0, .005, 0], new THREE.MeshBasicMaterial({ color: '#b86450', transparent: true, opacity: .6 }), this.marker)
      line.rotation.y = angle
    }
    this.scene.add(this.marker)
    this.setGame(game)
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.target.set(0, 4.25, 0); this.controls.enableDamping = true; this.controls.enablePan = false
    this.controls.minDistance = 12; this.controls.maxDistance = 23
    this.controls.minPolarAngle = .65; this.controls.maxPolarAngle = Math.PI / 2
    this.controls.minAzimuthAngle = -.7; this.controls.maxAzimuthAngle = .9
    this.resetCamera()
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, at: number[], parent: THREE.Object3D = this.cabinet) {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(at[0], at[1], at[2]); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh
  }
  private box(size: number[], at: number[], material: THREE.Material, parent: THREE.Object3D = this.cabinet, radius = .04) {
    return this.mesh(new RoundedBoxGeometry(size[0], size[1], size[2], 3, Math.min(radius, ...size.map(v => v / 2))), material, at, parent)
  }
  private ball(size: number[], at: number[], material: THREE.Material, parent: THREE.Object3D) {
    const mesh = this.mesh(sphere, material, at, parent); mesh.scale.set(size[0], size[1], size[2]); return mesh
  }
  private cloth(color: string) {
    if (!this.clothMaterials.has(color)) this.clothMaterials.set(color, new THREE.MeshPhysicalMaterial({ color, map: this.fabric, bumpMap: this.fabric, bumpScale: .035, roughness: .97, sheen: .55, sheenRoughness: .95, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#f1e6d5'), .35) }))
    return this.clothMaterials.get(color)!
  }
  private label(text: string, width: number, height: number, at: number[], background = cream, foreground = '#4c4b43', subtitle = '') {
    const texture = textureCanvas(1024, 256, ctx => {
      ctx.fillStyle = background; ctx.fillRect(0, 0, 1024, 256)
      ctx.fillStyle = foreground; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '700 104px Arial'
      ctx.fillText(text, 512, subtitle ? 105 : 130)
      if (subtitle) { ctx.font = '500 27px Arial'; ctx.letterSpacing = '7px'; ctx.fillText(subtitle, 512, 199) }
    })
    return this.mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map: texture, roughness: .5 }), at)
  }
  private bar(a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material, parent: THREE.Object3D = this.cabinet) {
    const mesh = this.mesh(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 14), material, a.clone().add(b).multiplyScalar(.5).toArray(), parent)
    mesh.quaternion.setFromUnitVectors(unitY, b.clone().sub(a).normalize()); return mesh
  }

  private buildCabinet() {
    const champagne = new THREE.MeshStandardMaterial({ color: '#bba688', metalness: .8, roughness: .28 })
    const slot = new THREE.MeshStandardMaterial({ color: '#343933', roughness: .8 })
    // Base shell is built around a genuinely open prize passage.
    this.box([6.6, .3, 4.9], [0, .15, 0], this.cabinetRed, undefined, .13)
    this.box([.22, 2.35, 4.85], [-3.2, 1.43, 0], this.cabinetRed)
    this.box([.22, 2.35, 4.85], [3.2, 1.43, 0], this.cabinetRed)
    this.box([6.3, 2.35, .2], [0, 1.43, -2.32], this.cabinetRed)
    this.box([6.4, .57, .24], [0, 2.33, 2.32], this.cabinetRed)
    this.box([3.95, 1.85, .23], [1.25, 1.22, 2.32], this.cabinetRed)
    this.box([.35, 1.85, .23], [-3.05, 1.22, 2.32], this.cabinetRed)
    this.box([2.13, .1, 1.7], [-1.96, .38, 2.63], this.ivory)
    this.box([.09, .3, 1.7], [-3.01, .47, 2.63], champagne)
    this.box([.09, .3, 1.7], [-.91, .47, 2.63], champagne)
    this.box([2.2, .1, .1], [-1.96, .42, 3.45], champagne)
    this.box([2.13, 1.56, .08], [-1.96, 1.15, 1.32], slot)
    this.label('PRIZE OUT', 1.8, .22, [-1.96, 2.01, 2.46], '#b91f27', '#f7efe1')
    this.label('FREE PLAY', 1.08, .28, [1.75, 1.48, 2.46], '#971b22', '#f7efe1')
    this.box([.68, .47, .06], [1.75, .91, 2.48], champagne)
    this.box([.07, .28, .015], [1.75, .94, 2.522], slot)
    this.box([.32, .08, .018], [1.75, .72, 2.522], this.dark)
    for (const x of [-2.75, 2.75]) for (const z of [-1.95, 1.95]) this.mesh(new THREE.CylinderGeometry(.15, .17, .18, 20), this.dark, [x, .04, z])
    // Separate floor panels leave the collection chute unobstructed.
    const deck = this.cloth('#dfd4ba')
    this.box([6.15, .14, 2.95], [0, DECK - .07, -.725], deck)
    this.box([4.3, .14, 1.45], [.925, DECK - .07, 1.475], deck)
    this.box([.3, .14, 1.45], [-2.925, DECK - .07, 1.475], deck)
    this.box([6.15, .14, .12], [0, DECK - .07, 2.25], this.ivory)
    const chuteBorder = new THREE.MeshStandardMaterial({ color: '#bd8b77', metalness: .2, roughness: .4 })
    this.box([1.6, .07, .055], [OUTLET.x, DECK + .025, .75], chuteBorder)
    this.box([.055, .07, 1.46], [-2.85, DECK + .025, 1.45], chuteBorder)
    this.box([.055, .07, 1.46], [-1.25, DECK + .025, 1.45], chuteBorder)
    // Front control shelf, real joystick, two arcade buttons, and little screws.
    this.box([3.5, .2, .72], [1.12, 2.29, 2.58], this.ivory, undefined, .1)
    this.mesh(new THREE.CylinderGeometry(.24, .26, .06, 32), this.dark, [.3, 2.42, 2.64])
    this.mesh(new THREE.CylinderGeometry(.065, .065, .34, 16), this.metal, [.3, 2.59, 2.64])
    this.ball([.17, .17, .17], [.3, 2.79, 2.64], this.cabinetRed, this.cabinet)
    for (const [x, color] of [[1.45, '#c7836d'], [2.22, '#f4dfb4']] as const) {
      this.mesh(new THREE.CylinderGeometry(.25, .27, .07, 32), champagne, [x, 2.43, 2.64])
      this.mesh(new THREE.CylinderGeometry(.21, .23, .1, 32), new THREE.MeshPhysicalMaterial({ color, roughness: .2, clearcoat: 1 }), [x, 2.48, 2.64])
    }
    for (const x of [-2.95, 2.95]) for (const y of [2.42, 7.78]) this.ball([.04, .04, .02], [x, y, 2.49], this.metal, this.cabinet)
    // Glass, slim structural posts, and the rear striped lining.
    const lining = textureCanvas(512, 512, ctx => {
      ctx.fillStyle = '#e9e1d0'; ctx.fillRect(0, 0, 512, 512)
      ctx.fillStyle = '#e3d4c8'; for (let x = 0; x < 512; x += 64) ctx.fillRect(x, 0, 30, 512)
    })
    this.box([6.18, 4.75, .09], [0, 5.05, -2.31], new THREE.MeshStandardMaterial({ map: lining, roughness: .7 }))
    for (const x of [-3.13, 3.13]) for (const z of [-2.31, 2.31]) this.box([.15, 5.17, .15], [x, 5.17, z], champagne)
    for (const y of [2.71, 7.57]) {
      this.box([6.3, .13, .14], [0, y, 2.31], champagne)
      this.box([6.3, .13, .14], [0, y, -2.31], champagne)
      for (const x of [-3.13, 3.13]) this.box([.14, .13, 4.6], [x, y, 0], champagne)
    }
    const glass = new THREE.MeshPhysicalMaterial({ color: '#e1eee7', roughness: .04, metalness: .08, transmission: .65, thickness: .06, ior: 1.45, transparent: true, opacity: .19, depthWrite: false, side: THREE.DoubleSide })
    this.mesh(new THREE.PlaneGeometry(6.12, 4.72), glass, [0, 5.13, 2.32]).castShadow = false
    for (const x of [-3.13, 3.13]) { const side = this.mesh(new THREE.PlaneGeometry(4.5, 4.72), glass, [x, 5.13, 0]); side.rotation.y = Math.PI / 2; side.castShadow = false }
    // Roof marquee and warm LED strips inside the cabinet.
    this.box([6.72, .86, 4.94], [0, 8, 0], this.cabinetRed, undefined, .18)
    this.box([6.2, .65, .08], [0, 8, 2.5], this.ivory, undefined, .1)
    this.label('PLUSH CLUB', 4.8, .65, [0, 8.02, 2.551], cream, '#675547', 'PICK A LITTLE HAPPINESS')
    const glow = new THREE.MeshStandardMaterial({ color: '#fff1cf', emissive: '#ffe0a0', emissiveIntensity: 2.4 })
    for (const x of [-2.91, 2.91]) this.box([.055, 4.55, .055], [x, 5.15, -2.17], glow)
    this.box([5.7, .04, .09], [0, 7.52, 1.98], glow)
    const inside = new THREE.PointLight('#fff0cc', 13, 8, 2); inside.position.set(0, 6.8, .4); this.scene.add(inside)
    // Fixed guide rails and the moving bridge.
    for (const x of [-2.66, 2.66]) this.bar(new THREE.Vector3(x, 7.3, -2.05), new THREE.Vector3(x, 7.3, 2.05), .055, this.metal)
    this.box([5.65, .17, .24], [0, 7.3, 0], this.metal, this.gantry)
    this.bar(new THREE.Vector3(-2.7, 7.17, .15), new THREE.Vector3(2.7, 7.17, .15), .04, this.metal, this.gantry)
    for (const x of [-2.66, 2.66]) this.box([.3, .22, .46], [x, 7.3, 0], this.dark, this.gantry)
    this.box([.57, .25, .48], [0, 7.14, 0], this.cabinetRed, this.trolley, .07)
    this.scene.add(this.gantry, this.trolley)
  }

  private buildClaw() {
    this.mesh(new THREE.CylinderGeometry(.2, .25, .32, 32), this.metal, [0, .02, 0], this.claw)
    this.mesh(new THREE.CylinderGeometry(.22, .22, .06, 32), this.cabinetRed, [0, .17, 0], this.claw)
    this.mesh(new THREE.CylinderGeometry(.09, .11, .18, 24), this.dark, [0, .28, 0], this.claw)
    this.mesh(new THREE.CylinderGeometry(.15, .19, .09, 24), this.dark, [0, -.18, 0], this.claw)
    for (let i = 0; i < 3; i++) {
      this.fingers.push(Array.from({ length: 3 }, () => this.mesh(new THREE.CylinderGeometry(.045, .05, 1, 12), this.metal, [0, 0, 0], this.claw)))
      this.joints.push(Array.from({ length: 3 }, () => this.ball([.067, .067, .067], [0, 0, 0], this.metal, this.claw)))
    }
    this.scene.add(this.claw)
  }

  private seam(parent: THREE.Object3D, rx: number, ry: number, y: number, z: number) {
    const points = Array.from({ length: 81 }, (_, i) => { const a = i / 80 * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * rx, y + Math.sin(a) * ry, z) })
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineDashedMaterial({ color: '#9b8a75', transparent: true, opacity: .45, dashSize: .025, gapSize: .022 }))
    line.computeLineDistances(); parent.add(line)
  }
  private smile(parent: THREE.Object3D, y: number, z: number, width = .13) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-width, y + .035, z), new THREE.Vector3(0, y, z + .012), new THREE.Vector3(width, y + .035, z)])
    this.mesh(new THREE.TubeGeometry(curve, 12, .009, 6, false), this.cloth('#695249'), [0, 0, 0], parent)
  }
  private plush(toy: Toy) {
    const group = new THREE.Group(), material = this.cloth(toy.color), pale = this.cloth('#f2e7d5'), black = this.cloth('#353936')
    const eye = new THREE.MeshPhysicalMaterial({ color: '#242b2a', roughness: .13, clearcoat: 1 })
    const panda = toy.kind === 'panda', frog = toy.kind === 'frog', chick = toy.kind === 'chick'
    this.ball([chick ? .57 : .46, .51, .37], [0, .6, 0], material, group)
    for (const side of [-1, 1]) {
      const arm = this.ball([.19, chick ? .31 : .28, .2], [side * .46, .65, .02], panda ? black : material, group); arm.rotation.z = side * .25
      this.ball([.23, .18, .29], [side * .25, .16, .14], panda ? black : chick ? this.cloth('#d69b59') : material, group)
    }
    this.ball([.32, .35, .065], [0, .59, .342], pale, group); this.seam(group, .29, .32, .59, .4)
    this.ball([frog ? .57 : .46, frog ? .35 : .42, .37], [0, 1.2, .02], material, group)
    if (toy.kind === 'bear' || panda) {
      for (const side of [-1, 1]) {
        this.ball([.19, .2, .12], [side * .36, 1.53, -.01], panda ? black : material, group)
        if (!panda) this.ball([.11, .12, .025], [side * .36, 1.54, .105], pale, group)
      }
    } else if (toy.kind === 'bunny') {
      for (const side of [-1, 1]) {
        const ear = new THREE.Group(); ear.position.set(side * .23, 1.71, 0); ear.rotation.z = -side * .15
        this.ball([.145, .47, .12], [0, .15, 0], material, ear)
        this.ball([.075, .34, .024], [0, .16, .111], this.cloth('#dcaea6'), ear); group.add(ear)
      }
    } else if (toy.kind === 'cat') {
      for (const side of [-1, 1]) {
        const ear = this.mesh(new THREE.ConeGeometry(.23, .42, 3), material, [side * .31, 1.57, -.015], group); ear.rotation.y = Math.PI / 3
        const inner = this.mesh(new THREE.ConeGeometry(.13, .25, 3), this.cloth('#d1a29a'), [side * .31, 1.58, .085], group); inner.rotation.y = Math.PI / 3
      }
      const tail = new THREE.CatmullRomCurve3([new THREE.Vector3(.3, .3, -.1), new THREE.Vector3(.66, .42, -.12), new THREE.Vector3(.72, .77, -.15)])
      this.mesh(new THREE.TubeGeometry(tail, 16, .105, 10, false), material, [0, 0, 0], group)
    } else if (chick) {
      for (let i = -1; i <= 1; i++) this.ball([.07, .16, .055], [i * .08, 1.62 + (1 - Math.abs(i)) * .04, 0], this.cloth('#dbad5e'), group)
    }
    for (const side of [-1, 1]) {
      const x = side * (frog ? .31 : .18), y = frog ? 1.46 : 1.27
      if (frog) { this.ball([.21, .22, .19], [x, y, .1], material, group); this.ball([.135, .15, .065], [x, y, .265], pale, group) }
      if (panda) { const patch = this.ball([.135, .17, .06], [x, y - .015, .36], black, group); patch.rotation.z = side * .2 }
      this.ball([.047, .06, .035], [x, y, frog ? .33 : .375], eye, group)
      this.ball([.012, .015, .008], [x - .014, y + .02, frog ? .361 : .408], this.ivory, group)
      if (!panda && !chick) this.ball([.085, .04, .014], [side * .29, 1.1, .325], this.cloth('#d9a49c'), group)
    }
    if (chick) {
      const beak = this.mesh(new THREE.ConeGeometry(.13, .21, 4), this.cloth('#cb9151'), [0, 1.1, .44], group); beak.rotation.x = Math.PI / 2
    } else if (frog) this.smile(group, 1.07, .36, .22)
    else {
      this.ball([.21, .14, .075], [0, 1.1, .355], pale, group)
      this.ball([.065, .045, .035], [0, 1.14, .433], panda ? black : this.cloth('#9c7770'), group)
      this.smile(group, 1.035, .42, .075)
    }
    if (toy.kind === 'bunny' || toy.kind === 'bear') {
      const bow = this.cloth(toy.kind === 'bunny' ? '#8a9e8a' : '#9dabb5')
      for (const side of [-1, 1]) { const wing = this.ball([.13, .09, .045], [side * .1, .91, .35], bow, group); wing.rotation.z = side * -.3 }
      this.ball([.05, .055, .05], [0, .91, .39], bow, group)
    }
    // A woven side tag gives each toy a small manufactured detail.
    this.box([.13, .14, .025], [.44, .4, .13], this.ivory, group, .015)
    group.scale.setScalar(toy.scale)
    return group
  }

  setGame(game: ClawGame) {
    this.game = game
    const shared = new Set<THREE.Material>([...this.clothMaterials.values(), this.metal, this.dark, this.cabinetRed, this.ivory])
    const disposable = new Set<THREE.Material>()
    this.plushes.forEach(group => {
      this.scene.remove(group)
      group.traverse(object => {
        if (!(object instanceof THREE.Mesh || object instanceof THREE.Line)) return
        if (object.geometry !== sphere) object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach(material => { if (!shared.has(material)) disposable.add(material) })
      })
    })
    disposable.forEach(material => material.dispose()); this.plushes.clear()
    for (const toy of game.toys) { const group = this.plush(toy); this.plushes.set(toy.id, group); this.scene.add(group) }
  }
  resetCamera() { this.camera.position.set(0, 4.25, 18.2); this.controls?.target.set(0, 4.25, 0); this.controls?.update() }
  resize(width: number, height: number) {
    this.renderer.setSize(width, height, false); this.camera.aspect = width / height
    this.camera.fov = width / height < .85 ? 45 : 36; this.camera.updateProjectionMatrix()
  }
  render(dt: number) {
    this.elapsed += dt
    const state = this.game.claw
    this.claw.position.set(state.x, state.y, state.z)
    this.claw.rotation.y = Math.sin(this.elapsed * .8) * .035
    this.gantry.position.z = state.z; this.trolley.position.set(state.x, 0, state.z)
    const length = Math.max(.015, 7.06 - state.y - .32)
    this.cable.scale.y = length; this.cable.position.set(state.x, state.y + .32 + length / 2, state.z)
    this.marker.position.set(state.x, DECK + .015, state.z); this.marker.visible = this.game.phase === 'ready'
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + Math.PI / 6
      const radial = [new THREE.Vector2(.17, -.14), new THREE.Vector2(.31 + state.open * .12, -.48), new THREE.Vector2(.24 + state.open * .36, -.88), new THREE.Vector2(.055 + state.open * .36, -1.07)]
      const points = radial.map(p => new THREE.Vector3(Math.cos(a) * p.x, p.y, Math.sin(a) * p.x))
      for (let j = 0; j < 3; j++) {
        const bar = this.fingers[i][j]; bar.position.copy(points[j]).add(points[j + 1]).multiplyScalar(.5)
        bar.scale.y = points[j].distanceTo(points[j + 1]); bar.quaternion.setFromUnitVectors(unitY, points[j + 1].clone().sub(points[j]).normalize())
        this.joints[i][j].position.copy(points[j])
      }
    }
    for (const toy of this.game.toys) {
      const plush = this.plushes.get(toy.id)!
      plush.position.set(toy.x, toy.y, toy.z); plush.rotation.set(toy.rx, toy.ry, toy.rz)
    }
    this.controls.update(); this.renderer.render(this.scene, this.camera)
  }
}
