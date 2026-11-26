import * as THREE from 'three'
import { Animal, ball, bar, box, cylinder, material, mesh, sign, textSprite } from './art'
import { RIDES, SNACK_CORNER, coasterPoint, ridePhase } from './shared'
import type { Player, RideId } from './shared'

const gold = '#f5cc85', dark = '#54416e'

export class ParkScene {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(48, 1, .1, 250)
  overview = false
  zoom = 1
  private ownId = ''
  private players: Player[] = []
  private animals = new Map<string, Animal>()
  private seats: Record<RideId, THREE.Group[]> = { coaster: [], carousel: [], viking: [] }
  private cars: THREE.Group[] = []
  private carousel = new THREE.Group()
  private horses: THREE.Group[] = []
  private shipPivot = new THREE.Group()
  private waypoint = new THREE.Group()
  private stars: THREE.Points
  private fireworks: THREE.Points
  private firePositions = new Float32Array(480 * 3)
  private fireColors = new Float32Array(480 * 3)
  private fountain = new THREE.Group()
  private tempPosition = new THREE.Vector3()
  private tempQuaternion = new THREE.Quaternion()
  private lookAt = new THREE.Vector3(0, 0, 0)
  private width = 1
  private height = 1
  private npc: Animal

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7))
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.25
    this.scene.background = new THREE.Color('#17112f'); this.scene.fog = new THREE.FogExp2('#241538', .0065)
    this.scene.add(new THREE.HemisphereLight('#d6b5ff', '#4f345b', 1.8))
    const moonlight = new THREE.DirectionalLight('#c6c6ff', 2); moonlight.position.set(-20, 35, 12)
    moonlight.castShadow = true; moonlight.shadow.mapSize.set(2048, 2048)
    Object.assign(moonlight.shadow.camera, { left: -38, right: 38, top: 32, bottom: -32, far: 100 })
    moonlight.shadow.normalBias = .035; moonlight.shadow.bias = -.0003; this.scene.add(moonlight)
    const floor = mesh(new THREE.PlaneGeometry(250, 250), '#2f2444', [0, -.1, 0], this.scene, false); floor.rotation.x = -Math.PI / 2
    const island = cylinder(36, .3, [0, -.12, 0], '#423353', this.scene); island.scale.z *= .85
    this.buildPaths(); this.buildForest(); this.buildCoaster(); this.buildCarousel(); this.buildViking(); this.buildSnack(); this.buildDecorations()
    this.npc = new Animal({ animal: 1, color: 1, outfit: 1, clothing: 3 }, '구름이')
    this.npc.root.position.set(16, .1, 8.8); this.scene.add(this.npc.root)
    const starPositions = new Float32Array(600 * 3)
    for (let i = 0; i < 600; i++) { const a = i * 2.39996, r = 70 + (i % 7) * 5; starPositions[i * 3] = Math.cos(a) * r; starPositions[i * 3 + 1] = 18 + (Math.sin(i * 8.76) + 1) * 35; starPositions[i * 3 + 2] = Math.sin(a) * r }
    const starGeometry = new THREE.BufferGeometry(); starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3))
    this.stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: '#eedbff', size: .12, transparent: true, opacity: .8, depthWrite: false })); this.scene.add(this.stars)
    const fireGeometry = new THREE.BufferGeometry(); fireGeometry.setAttribute('position', new THREE.BufferAttribute(this.firePositions, 3)); fireGeometry.setAttribute('color', new THREE.BufferAttribute(this.fireColors, 3))
    this.fireworks = new THREE.Points(fireGeometry, new THREE.PointsMaterial({ size: .24, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.fireworks.frustumCulled = false; this.scene.add(this.fireworks)
    const ring = mesh(new THREE.RingGeometry(1.3, 1.42, 64), new THREE.MeshBasicMaterial({ color: '#ffdcaa', transparent: true, opacity: .7, side: THREE.DoubleSide }), [0, .05, 0], this.waypoint, false); ring.rotation.x = -Math.PI / 2
    const arrow = mesh(new THREE.ConeGeometry(.25, .55, 4), material('#ffdb9c', .7), [0, 2.9, 0], this.waypoint); arrow.rotation.z = Math.PI
    this.scene.add(this.waypoint); this.waypoint.visible = false
    this.camera.position.set(0, 36, 43); this.camera.lookAt(0, 0, 0)
  }

  private light(x: number, y: number, z: number, color: string, intensity = 18, distance = 12) {
    const light = new THREE.PointLight(color, intensity, distance, 2); light.position.set(x, y, z); this.scene.add(light)
  }
  private buildPaths() {
    const path = '#6d5682'
    box([53, .1, 5.4], [-.5, .01, 4.8], path, this.scene)
    box([5.5, .1, 24], [0, .015, 11], path, this.scene)
    box([5.3, .1, 8], [-15, .02, 2.5], path, this.scene)
    box([5.3, .1, 8], [16, .02, 1.8], path, this.scene)
    box([5, .1, 11], [16, .02, 10], path, this.scene)
    box([19, .1, 4.3], [-9, .015, 17], path, this.scene)
    for (let z = 1; z < 23; z += 1.5) for (const x of [-2.7, 2.7]) box([.12, .04, .55], [x, .09, z], material('#bc9ed6', .35), this.scene)
    for (let x = -25; x < 26; x += 1.8) for (const z of [2.15, 7.45]) box([.5, .04, .1], [x, .09, z], material('#ba98d8', .3), this.scene)
    for (const [x, z] of [[-23, 5], [-12, 6], [-3, 3], [8, 6], [24, 5], [-3.8, 17], [4, 17], [12, 13], [-18, 17]]) {
      cylinder(.09, 3.1, [x, 1.55, z], '#897397', this.scene)
      cylinder(.25, .15, [x, .1, z], dark, this.scene)
      ball([.33, .4, .33], [x, 3.2, z], material('#ffdfa8', 2), this.scene)
      mesh(new THREE.ConeGeometry(.48, .35, 8), '#90739c', [x, 3.65, z], this.scene)
      this.light(x, 3.1, z, '#ffcda4', 11, 9)
    }
  }
  private buildForest() {
    const cone = new THREE.ConeGeometry(1, 1, 7), trunk = new THREE.CylinderGeometry(.13, .22, 1, 7)
    const leaves = new THREE.InstancedMesh(cone, new THREE.MeshStandardMaterial({ color: '#68577f', roughness: 1, flatShading: true }), 150)
    const trunks = new THREE.InstancedMesh(trunk, material('#695066'), 50)
    const transform = new THREE.Object3D()
    for (let i = 0; i < 50; i++) {
      const side = i % 3
      const x = side === 0 ? -30 - i % 4 : side === 1 ? 30 + i % 4 : -28 + (i / 3) * 3.6
      const z = side === 2 ? -22 - i % 5 : -20 + Math.floor(i / 3) * 2.7
      const size = 1.1 + (i % 5) * .17
      transform.position.set(x, .8, z); transform.scale.set(1, 1.6, 1); transform.rotation.set(0, 0, 0); transform.updateMatrix(); trunks.setMatrixAt(i, transform.matrix)
      for (let j = 0; j < 3; j++) {
        transform.position.set(x, 1.7 + j * size * 1.05, z); transform.scale.set(size * (1.5 - j * .28), size * 2, size * (1.5 - j * .28)); transform.updateMatrix()
        leaves.setMatrixAt(i * 3 + j, transform.matrix); leaves.setColorAt(i * 3 + j, new THREE.Color(['#5a4b73', '#736384', '#78648f', '#4b566e'][i % 4]))
      }
    }
    leaves.castShadow = true; trunks.castShadow = true; this.scene.add(leaves, trunks)
    for (const [x, z] of [[-23, 12], [-20, 8], [8, 13], [23, 15], [-16, 20], [8, -17]]) {
      cylinder(.2, 2.4, [x, 1.2, z], '#7f5e83', this.scene)
      for (const [dx, dy, dz] of [[0, 3, 0], [-.8, 2.6, .1], [.8, 2.8, .1]]) ball([1.2, 1.15, 1.1], [x + dx, dy, z + dz], '#ad81b6', this.scene)
    }
    const moon = ball([2.5, 2.5, .5], [-21, 26, -43], material('#f3dfc2', 1), this.scene)
    moon.castShadow = false
    for (let i = 0; i < 9; i++) {
      const mountain = mesh(new THREE.ConeGeometry(11 + i % 3 * 2, 17 + i % 4 * 4, 5), '#342742', [-58 + i * 15, 6, -48 - i % 2 * 8], this.scene); mountain.rotation.y = i
    }
  }
  private gate(id: RideId) {
    const ride = RIDES[id]
    for (const x of [-1.6, 1.6]) cylinder(.1, 2.9, [ride.x + x, 1.45, ride.z - .5], gold, this.scene)
    sign(ride.name, [4.3, .85], [ride.x, 3, ride.z - .45], this.scene, ride.color)
    const plate = cylinder(1.65, .06, [ride.x, .07, ride.z], material(ride.color, .18), this.scene); plate.scale.z = .75
  }
  private buildCoaster() {
    const tracks: THREE.Vector3[][] = [[], []]
    for (let i = 0; i < 180; i++) {
      const a = coasterPoint(i / 180), b = coasterPoint((i + .1) / 180)
      const direction = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize()
      for (const [side, points] of tracks.entries()) points.push(new THREE.Vector3(a.x + direction.z * (side ? .67 : -.67), a.y, a.z - direction.x * (side ? .67 : -.67)))
      if (i % 3 === 0) bar([a.x - direction.z * .8, a.y - .05, a.z + direction.x * .8], [a.x + direction.z * .8, a.y - .05, a.z - direction.x * .8], .045, '#d1a4db', this.scene)
      if (i % 12 === 0) {
        bar([a.x, .1, a.z], [a.x, a.y - .2, a.z], .13, '#8664a4', this.scene)
        bar([a.x - .7, .1, a.z], [a.x, a.y - .2, a.z], .07, '#715589', this.scene)
      }
    }
    for (const points of tracks) mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 400, .09, 8, true), material('#d9b1fa', .25), [0, 0, 0], this.scene)
    box([9, .5, 3], [-14, .25, .1], '#8e6d9f', this.scene)
    for (let i = 0; i < 3; i++) box([4, .15, .5], [-15, .1 + i * .13, 2 - i * .45], '#ad90b5', this.scene)
    for (let i = 0; i < 4; i++) {
      const car = new THREE.Group(); this.cars.push(car); this.scene.add(car)
      box([1.95, .55, 1.7], [0, .37, 0], i % 2 ? '#bc83b5' : '#9b78c4', car)
      box([1.85, .17, 1.5], [0, .7, 0], '#d8badc', car)
      box([1.9, .6, .15], [0, .95, -.68], '#ae82bd', car)
      for (const side of [-1, 1]) {
        for (const z of [-.48, .48]) { const wheel = cylinder(.23, .13, [side * 1.02, .1, z], '#352b44', car); wheel.rotation.z = Math.PI / 2 }
        const seat = new THREE.Group(); seat.position.set(side * .43, .8, 0); car.add(seat); this.seats.coaster.push(seat)
        bar([side * .83, .7, .5], [side * .83, 1.25, .5], .04, gold, car)
      }
      bar([-.85, 1.25, .5], [.85, 1.25, .5], .045, gold, car)
      if (i === 0) for (const x of [-.65, .65]) ball([.15, .13, .07], [x, .5, .86], material('#ffdfa5', 2), car)
    }
    this.light(-15, 4, -1, '#e4b2ff', 40, 16); this.gate('coaster')
  }
  private buildCarousel() {
    const center = new THREE.Group(); center.position.set(1, 0, -6); this.scene.add(center)
    cylinder(4.6, .35, [0, .18, 0], '#896b9f', center)
    cylinder(4.3, .18, [0, .44, 0], '#bc8fb8', center)
    cylinder(4.15, .07, [0, .57, 0], '#e0c3d1', center)
    cylinder(.4, 5.4, [0, 3, 0], '#e4bfd9', center)
    this.carousel.position.y = .58; center.add(this.carousel)
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, x = Math.sin(a) * 2.8, z = Math.cos(a) * 2.8
      cylinder(.055, 4.4, [x, 2.2, z], gold, this.carousel)
      const horse = new THREE.Group(); horse.position.set(x, .85, z); horse.rotation.y = a + Math.PI / 2; this.carousel.add(horse); this.horses.push(horse)
      const color = ['#f4dfd6', '#e0c5ed', '#d2ddea'][i % 3]
      ball([.3, .33, .65], [0, .35, 0], color, horse)
      ball([.21, .5, .24], [0, .76, .43], color, horse)
      ball([.24, .22, .38], [0, 1.1, .6], color, horse)
      box([.47, .13, .55], [0, .66, -.1], '#b884bd', horse)
      for (const x2 of [-.22, .22]) for (const z2 of [-.4, .4]) bar([x2, .2, z2], [x2, -.25, z2 + .14], .075, color, horse)
      for (const side of [-1, 1]) { mesh(new THREE.ConeGeometry(.07, .26, 6), color, [side * .13, 1.38, .48], horse); ball([.035, .045, .04], [side * .215, 1.15, .65], '#3e3049', horse) }
      const seat = new THREE.Group(); seat.position.set(0, .86, -.08); horse.add(seat); this.seats.carousel.push(seat)
    }
    const roof = new THREE.Group(); roof.position.y = 5.15; center.add(roof)
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, b = (i + 1) / 12 * Math.PI * 2
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.1, 0, Math.sin(a) * 4.6, 0, Math.cos(a) * 4.6, Math.sin(b) * 4.6, 0, Math.cos(b) * 4.6], 3)); geometry.computeVertexNormals()
      mesh(geometry, new THREE.MeshStandardMaterial({ color: i % 2 ? '#d1a0cb' : '#906caf', side: THREE.DoubleSide, roughness: .6 }), [0, 0, 0], roof)
      bar([0, 2.12, 0], [Math.sin(a) * 4.6, .01, Math.cos(a) * 4.6], .025, gold, roof)
    }
    cylinder(4.62, .25, [0, 0, 0], '#b28cba', roof)
    for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; ball([.075, .075, .075], [Math.sin(a) * 4.64, -.04, Math.cos(a) * 4.64], material('#ffe5b5', 2), roof) }
    ball([.24, .24, .24], [0, 2.25, 0], material(gold, .7), roof)
    this.light(1, 4, -6, '#ffd0e3', 55, 13); this.gate('carousel')
  }
  private buildViking() {
    const frame = new THREE.Group(); frame.position.set(16, 0, -7); this.scene.add(frame)
    box([11, .25, 7], [0, .12, 0], '#6b557f', frame)
    for (const z of [-2.3, 2.3]) {
      for (const side of [-1, 1]) bar([side * 4.8, .3, z], [0, 8.7, z], .19, '#b298cb', frame)
      bar([-3.1, 3.2, z], [3.1, 3.2, z], .12, '#a18ab9', frame)
    }
    bar([0, 8.7, -2.8], [0, 8.7, 2.8], .23, gold, frame)
    this.shipPivot.position.y = 8.7; frame.add(this.shipPivot)
    const ship = new THREE.Group(); ship.position.y = -5.6; this.shipPivot.add(ship)
    const shape = new THREE.Shape(); shape.moveTo(-3.9, .25); shape.quadraticCurveTo(-3.1, -1.15, 0, -1.15); shape.quadraticCurveTo(3.1, -1.15, 3.9, .25); shape.lineTo(-3.9, .25)
    mesh(new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: true, bevelSize: .08, bevelThickness: .08, bevelSegments: 2, steps: 1 }), '#a978ac', [0, 0, -1.3], ship)
    box([7.2, .16, 2.45], [0, .28, 0], '#d8b6ca', ship)
    for (const side of [-1, 1]) {
      bar([0, 5.6, side * 1.05], [-2.8, .45, side * 1.05], .09, gold, ship)
      bar([0, 5.6, side * 1.05], [2.8, .45, side * 1.05], .09, gold, ship)
      bar([-3.5, 1.04, side * 1.22], [3.5, 1.04, side * 1.22], .055, gold, ship)
      for (let x = -3; x <= 3; x += 1.5) bar([x, .3, side * 1.22], [x, 1.05, side * 1.22], .04, gold, ship)
    }
    for (let i = 0; i < 4; i++) for (const z of [-.57, .57]) {
      box([1.1, .2, .65], [-2.3 + i * 1.53, .55, z], '#8864a6', ship)
      const seat = new THREE.Group(); seat.position.set(-2.3 + i * 1.53, .68, z); ship.add(seat); this.seats.viking.push(seat)
    }
    sign('GALAXY VOYAGER', [4, .65], [0, -.48, 1.4], ship, '#f9dbaa')
    for (const side of [-1, 1]) ball([.23, .23, .23], [side * 3.7, .38, 0], material('#a9cfff', 1.5), ship)
    this.light(16, 6, -7, '#afbaff', 55, 16); this.gate('viking')
  }
  private buildSnack() {
    const shop = new THREE.Group(); shop.position.set(16, 0, 8.6); this.scene.add(shop)
    box([7, .3, 4.6], [0, .15, 0], '#a17fae', shop)
    box([6.6, 2.3, .25], [0, 1.5, -1.8], '#b196be', shop)
    for (const x of [-3.2, 3.2]) box([.22, 3.7, 4], [x, 1.9, 0], '#9c80b3', shop)
    box([6.5, 1.2, .7], [0, .88, 1.65], '#c99cbd', shop)
    box([6.8, .16, 1], [0, 1.55, 1.65], '#f0d5db', shop)
    for (let i = 0; i < 8; i++) box([.87, .3, 5.2], [-3.04 + i * .87, 3.85, .3], i % 2 ? '#d5b0d7' : '#8663a7', shop)
    sign('구름 스낵코너', [5.2, .95], [0, 3.3, 2.94], shop, '#ffe1b3')
    for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) ball([.09, .09, .09], [x, 2.75, 2.8], material('#ffdc9e', 2), shop)
    for (const x of [-2.2, -1.5]) {
      cylinder(.08, .65, [x, 1.95, 1.5], '#e9d4aa', shop)
      ball([.33, .42, .3], [x, 2.35, 1.5], x === -2.2 ? '#f1acd5' : '#c9b0ef', shop)
    }
    for (const x of [1.3, 2.1]) { cylinder(.23, .4, [x, 1.82, 1.5], '#f0b3d0', shop); for (let i = 0; i < 5; i++) ball([.09, .09, .09], [x + Math.cos(i * 2) * .15, 2.06, 1.5 + Math.sin(i * 2) * .15], '#ffe7ab', shop) }
    this.light(16, 3, 10, '#ffd9af', 35, 11)
    const label = textSprite('간식 먹고 갈래요?', '#ffe7af'); label.position.set(16, 5, 9); this.scene.add(label)
  }
  private buildDecorations() {
    for (const x of [-4.1, 4.1]) { cylinder(.25, 5, [x, 2.5, 22], '#b29acb', this.scene); ball([.35, .35, .35], [x, 5.15, 22], material(gold, 1), this.scene) }
    const arch = new THREE.CatmullRomCurve3([new THREE.Vector3(-4.1, 4.7, 22), new THREE.Vector3(0, 6.5, 22), new THREE.Vector3(4.1, 4.7, 22)])
    mesh(new THREE.TubeGeometry(arch, 40, .16, 10, false), '#a58dbf', [0, 0, 0], this.scene)
    sign('하늘의숲', [5.6, 1.2], [0, 5.25, 22.3], this.scene, '#f9dfaa')
    for (let i = 0; i < 13; i++) { const p = arch.getPoint(i / 12); ball([.08, .08, .08], p.toArray(), material(i % 2 ? '#ffd9b3' : '#e7b3ff', 2), this.scene) }
    this.fountain.position.set(-9, 0, 12); this.scene.add(this.fountain)
    cylinder(3, .5, [0, .25, 0], '#9c86b6', this.fountain)
    cylinder(2.65, .1, [0, .56, 0], new THREE.MeshPhysicalMaterial({ color: '#9ba8df', roughness: .12, metalness: .4, emissive: '#7766bb', emissiveIntensity: .35 }), this.fountain)
    cylinder(.5, 1.65, [0, 1.25, 0], '#bda5d2', this.fountain)
    ball([.53, .53, .53], [0, 2.35, 0], material('#dfb9ff', 1.3), this.fountain)
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(Math.cos(a) * .45, 2.2, Math.sin(a) * .45), new THREE.Vector3(Math.cos(a) * 1.4, 2.4, Math.sin(a) * 1.4), new THREE.Vector3(Math.cos(a) * 2.3, .65, Math.sin(a) * 2.3)])
      mesh(new THREE.TubeGeometry(curve, 20, .035, 5, false), material('#b5bcf1', .65), [0, 0, 0], this.fountain)
    }
    this.light(-9, 2.5, 12, '#d5a8ff', 18, 9)
    for (const [x, z, angle] of [[-14, 12, Math.PI / 2], [-5, 12, -Math.PI / 2], [-15, 18, 0], [8, 17, 0]]) {
      const bench = new THREE.Group(); bench.position.set(x, 0, z); bench.rotation.y = angle; this.scene.add(bench)
      box([2.7, .15, .8], [0, .65, 0], '#ad8ba9', bench); box([2.7, .7, .12], [0, 1, -.37], '#a889a7', bench)
      for (const side of [-1, 1]) box([.13, .6, .7], [side * 1, .3, 0], '#6e597d', bench)
    }
    for (const [x, z] of [[-21, 17], [22, 17]]) {
      cylinder(.18, 1.2, [x, .6, z], '#ad8cab', this.scene); cylinder(1.15, .15, [x, 1.2, z], '#c5a1c3', this.scene)
      for (const dx of [-1.6, 1.6]) cylinder(.45, .55, [x + dx, .28, z], '#aa91b8', this.scene)
    }
  }

  setPlayers(players: Player[], ownId: string) {
    this.players = players; this.ownId = ownId
    const present = new Set(players.map(p => p.id))
    for (const [id, animal] of this.animals) if (!present.has(id)) { this.scene.remove(animal.root); this.animals.delete(id) }
    for (const player of players) if (!this.animals.has(player.id)) { const animal = new Animal(player.appearance, player.nickname, player.id === ownId); animal.root.position.set(player.x, 0, player.z); this.animals.set(player.id, animal); this.scene.add(animal.root) }
  }
  setTarget(target: RideId | 'snack' | null) {
    this.waypoint.visible = !!target && !!this.ownId
    if (target) { const point = target === 'snack' ? SNACK_CORNER : RIDES[target]; this.waypoint.position.set(point.x, 0, point.z) }
  }
  resize(width: number, height: number) { this.width = width; this.height = height; this.camera.aspect = width / height; this.camera.fov = width / height < .8 ? 55 : 48; this.camera.updateProjectionMatrix(); this.renderer.setSize(width, height, false) }

  render(dt: number, now: number, epoch: number) {
    const time = now / 1000
    const coaster = ridePhase('coaster', now, epoch)
    this.cars.forEach((car, i) => {
      const u = coaster.progress - i * .022, p = coasterPoint(u), ahead = coasterPoint(u + .001)
      car.position.set(p.x, p.y + .12, p.z)
      car.rotation.set(-Math.atan2(ahead.y - p.y, Math.hypot(ahead.x - p.x, ahead.z - p.z)), Math.atan2(ahead.x - p.x, ahead.z - p.z), 0, 'YXZ')
    })
    const carousel = ridePhase('carousel', now, epoch)
    this.carousel.rotation.y = carousel.progress * Math.PI * 8
    this.horses.forEach((horse, i) => { horse.position.y = .82 + (carousel.boarding ? 0 : Math.sin(carousel.progress * Math.PI * 12 + i * 2) * .23) })
    const viking = ridePhase('viking', now, epoch)
    this.shipPivot.rotation.z = Math.sin(viking.progress * Math.PI * 8) * Math.sin(viking.progress * Math.PI) ** .5 * 1.02
    this.scene.updateMatrixWorld(true)
    for (const player of this.players) {
      const animal = this.animals.get(player.id)!
      if (player.ride) {
        const seat = this.seats[player.ride.id][player.ride.seat]
        seat.getWorldPosition(this.tempPosition); seat.getWorldQuaternion(this.tempQuaternion)
      } else { this.tempPosition.set(player.x, .06, player.z); this.tempQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), player.yaw) }
      animal.root.position.lerp(this.tempPosition, Math.min(1, dt * 14)); animal.root.quaternion.slerp(this.tempQuaternion, Math.min(1, dt * 12))
      animal.update(time, player.moving, !!player.ride, player.snack?.kind ?? null)
    }
    this.npc.update(time, false, false, null)
    this.waypoint.children[1].position.y = 2.9 + Math.sin(time * 2.5) * .16
    const own = this.animals.get(this.ownId)
    const mobile = this.width / this.height < .8
    let target: THREE.Vector3, camera: THREE.Vector3
    if (!own || this.overview) {
      target = new THREE.Vector3(0, 0, 0); camera = new THREE.Vector3(0, 36, 43).multiplyScalar(mobile ? 1.4 : 1)
    } else {
      target = own.root.position.clone().add(new THREE.Vector3(0, .8, 0))
      camera = target.clone().add(new THREE.Vector3(0, mobile ? 21 : 17, mobile ? 26 : 21).multiplyScalar(this.zoom))
    }
    this.lookAt.lerp(target, Math.min(1, dt * 4)); this.camera.position.lerp(camera, Math.min(1, dt * 3)); this.camera.lookAt(this.lookAt)
    this.animateFireworks(time)
    ;(this.stars.material as THREE.PointsMaterial).opacity = .7 + Math.sin(time * .7) * .15
    this.renderer.render(this.scene, this.camera)
  }
  private animateFireworks(time: number) {
    const palette = [new THREE.Color('#ffd3a1'), new THREE.Color('#e8acff'), new THREE.Color('#9edbff'), new THREE.Color('#ffb7d8')]
    for (let burst = 0; burst < 4; burst++) {
      const t = (time + burst * 2.1) % 8.4, cycle = Math.floor((time + burst * 2.1) / 8.4)
      const x = Math.sin(cycle * 7.13 + burst * 5.7) * 24, y = 19 + (burst % 3) * 3.2, z = -28 - burst * 2
      for (let i = 0; i < 120; i++) {
        const index = (burst * 120 + i) * 3, directionY = 1 - 2 * (i + .5) / 120, radius = Math.sqrt(1 - directionY * directionY), a = i * 2.39996
        const age = Math.max(0, t - .8), expansion = age * 3.4
        this.firePositions[index] = x + (t < .8 ? 0 : Math.cos(a) * radius * expansion)
        this.firePositions[index + 1] = t < .8 ? 3 + t / .8 * (y - 3) : y + directionY * expansion - age * age * .7
        this.firePositions[index + 2] = z + (t < .8 ? 0 : Math.sin(a) * radius * expansion)
        const fade = t < .8 ? (i < 4 ? 1 : 0) : Math.max(0, 1 - age / 2.7)
        this.fireColors[index] = palette[burst].r * fade * 1.5; this.fireColors[index + 1] = palette[burst].g * fade * 1.5; this.fireColors[index + 2] = palette[burst].b * fade * 1.5
      }
    }
    this.fireworks.geometry.attributes.position.needsUpdate = true; this.fireworks.geometry.attributes.color.needsUpdate = true
  }
}
