import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { CLOTHES, FUR } from './shared'
import type { Appearance, SnackId } from './shared'

const ballGeometry = new THREE.SphereGeometry(1, 24, 16)
const cubeGeometry = new RoundedBoxGeometry(1, 1, 1, 2, .12)
const cylinderGeometry = new THREE.CylinderGeometry(1, 1, 1, 12)
const materials = new Map<string, THREE.MeshStandardMaterial>()
export function material(color: string, glow = 0) {
  const key = color + glow
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, roughness: .65, metalness: .08, emissive: color, emissiveIntensity: glow }))
  return materials.get(key)!
}
export function mesh(geometry: THREE.BufferGeometry, color: string | THREE.Material, at: number[], parent: THREE.Object3D, shadow = true) {
  const object = new THREE.Mesh(geometry, typeof color === 'string' ? material(color) : color)
  object.position.set(at[0], at[1], at[2]); object.castShadow = shadow; object.receiveShadow = true; parent.add(object); return object
}
export function ball(size: number[], at: number[], color: string | THREE.Material, parent: THREE.Object3D) {
  const object = mesh(ballGeometry, color, at, parent); object.scale.set(size[0], size[1], size[2]); return object
}
export function box(size: number[], at: number[], color: string | THREE.Material, parent: THREE.Object3D) {
  const object = mesh(cubeGeometry, color, at, parent); object.scale.set(size[0], size[1], size[2]); return object
}
export function cylinder(radius: number, height: number, at: number[], color: string | THREE.Material, parent: THREE.Object3D) {
  const object = mesh(cylinderGeometry, color, at, parent); object.scale.set(radius, height, radius); return object
}
export function bar(a: number[], b: number[], radius: number, color: string | THREE.Material, parent: THREE.Object3D) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
  const object = cylinder(radius, start.distanceTo(end), start.clone().add(end).multiplyScalar(.5).toArray(), color, parent)
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize()); return object
}
export function textSprite(text: string, color = '#fff5ff', background = 'rgba(37,24,64,.78)') {
  const canvas = document.createElement('canvas'); canvas.width = 768; canvas.height = 160
  const context = canvas.getContext('2d')!
  context.fillStyle = background; context.beginPath(); context.roundRect(8, 12, 752, 136, 60); context.fill()
  context.font = '600 64px "Apple SD Gothic Neo", sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = color
  context.fillText(text, 384, 84, 695)
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false }))
  sprite.scale.set(3.4, .7, 1); return sprite
}
export function sign(text: string, size: number[], at: number[], parent: THREE.Object3D, color = '#ffe6ad') {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 256
  const context = canvas.getContext('2d')!
  context.fillStyle = '#32224e'; context.fillRect(0, 0, 1024, 256)
  context.strokeStyle = color; context.lineWidth = 8; context.strokeRect(14, 14, 996, 228)
  context.font = '700 100px "Apple SD Gothic Neo", sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillStyle = color; context.fillText(text, 512, 139, 920)
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
  return mesh(new THREE.PlaneGeometry(size[0], size[1]), new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: .55, roughness: .7 }), at, parent)
}

export class Animal {
  root = new THREE.Group()
  private model = new THREE.Group()
  private legs: THREE.Group[] = []
  private arms: THREE.Group[] = []
  private snack: THREE.Group | null = null
  private snackKind: SnackId | null = null
  constructor(appearance: Appearance, nickname: string, own = false) {
    const fur = appearance.animal === 4 ? '#eee9e7' : appearance.animal === 5 ? '#b5d5ab' : FUR[appearance.color]
    const clothes = CLOTHES[appearance.clothing], dark = '#353147', pale = '#fff0e3'
    this.root.add(this.model)
    const panda = appearance.animal === 4
    const head = new THREE.Group(); head.position.y = 1.52; this.model.add(head)
    ball([.57, .53, .49], [0, 0, 0], fur, head)
    ball([.34, .4, .27], [0, .67, 0], clothes, this.model)
    if (appearance.outfit === 0) {
      ball([.4, .36, .3], [0, 1.04, -.08], clothes, this.model)
      for (const x of [-.085, .085]) bar([x, .97, .28], [x, .75, .3], .014, pale, this.model)
      box([.3, .16, .045], [0, .55, .27], clothes, this.model)
    } else if (appearance.outfit === 1) {
      for (const x of [-.18, .18]) { box([.09, .5, .05], [x, .78, .27], '#e9e1f8', this.model); ball([.035, .035, .02], [x, .77, .31], '#ffe2a1', this.model) }
      box([.23, .18, .05], [0, .66, .3], clothes, this.model)
    } else if (appearance.outfit === 2) {
      for (const y of [.5, .68, .85]) box([.62, .065, .055], [0, y, .25], pale, this.model)
    } else {
      mesh(new THREE.CylinderGeometry(.27, .45, .48, 24), clothes, [0, .46, 0], this.model)
      ball([.075, .075, .025], [0, .94, .27], '#ffe0a5', this.model)
    }
    for (const side of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(side * .19, .34, 0); this.model.add(leg)
      box([.19, .27, .19], [0, -.12, 0], appearance.outfit === 1 ? clothes : '#635773', leg)
      ball([.16, .14, .23], [0, -.24, .065], pale, leg); this.legs.push(leg)
      const arm = new THREE.Group(); arm.position.set(side * .38, .94, 0); this.model.add(arm)
      ball([.135, .23, .14], [0, -.15, 0], appearance.outfit === 1 ? pale : clothes, arm)
      ball([.13, .13, .13], [0, -.35, .015], panda ? dark : fur, arm); this.arms.push(arm)
    }
    if (appearance.animal === 0) {
      for (const side of [-1, 1]) {
        const ear = new THREE.Group(); ear.position.set(side * .26, .51, -.02); ear.rotation.z = side * -.12; head.add(ear)
        ball([.15, .43, .13], [0, .14, 0], fur, ear); ball([.075, .31, .035], [0, .16, .115], '#e8abc5', ear)
      }
    } else if (appearance.animal === 2 || appearance.animal === 3) {
      for (const side of [-1, 1]) {
        const ear = mesh(new THREE.ConeGeometry(.26, .48, 3), fur, [side * .37, .47, -.04], head); ear.rotation.y = Math.PI / 3
        const inside = mesh(new THREE.ConeGeometry(.15, .28, 3), '#dba7bc', [side * .37, .48, .085], head); inside.rotation.y = Math.PI / 3
      }
      const tail = new THREE.Group(); tail.position.set(.28, .5, -.19); tail.rotation.z = -.6; this.model.add(tail)
      ball([.2, .4, .18], [0, .1, 0], fur, tail); ball([.16, .16, .16], [0, .4, 0], pale, tail)
    } else if (appearance.animal !== 5) {
      for (const side of [-1, 1]) { ball([.22, .22, .14], [side * .4, .4, -.02], panda ? dark : fur, head); if (!panda) ball([.12, .12, .03], [side * .4, .42, .11], '#e1b9bf', head) }
    }
    for (const side of [-1, 1]) {
      const y = appearance.animal === 5 ? .29 : .035, x = side * (appearance.animal === 5 ? .3 : .21)
      if (appearance.animal === 5) ball([.23, .23, .19], [x, y, .26], fur, head)
      if (panda) { const patch = ball([.15, .18, .055], [x, y, .44], dark, head); patch.rotation.z = side * .2 }
      ball([.065, .087, .045], [x, y, .465], '#282438', head)
      ball([.019, .023, .009], [x - .014, y + .028, .506], '#ffffff', head)
      if (!panda) ball([.095, .045, .02], [side * .34, -.12, .4], '#e5a9bd', head)
    }
    ball([.21, .13, .065], [0, -.2, .435], pale, head)
    ball([.065, .045, .03], [0, -.135, .5], '#a87890', head)
    const mouth = new THREE.CatmullRomCurve3([new THREE.Vector3(-.065, -.245, .493), new THREE.Vector3(0, -.27, .505), new THREE.Vector3(.065, -.245, .493)])
    mesh(new THREE.TubeGeometry(mouth, 10, .009, 5, false), '#866176', [0, 0, 0], head)
    const label = textSprite(nickname + (own ? ' · 나' : ''), own ? '#ffe6aa' : '#fff5ff')
    label.position.y = appearance.animal === 0 ? 3 : 2.6; label.scale.set(2.8, .56, 1); this.root.add(label)
    if (own) {
      const marker = mesh(new THREE.RingGeometry(.48, .55, 40), new THREE.MeshBasicMaterial({ color: '#ffdfa0', transparent: true, opacity: .75, side: THREE.DoubleSide, depthWrite: false }), [0, .035, 0], this.root, false)
      marker.rotation.x = -Math.PI / 2
    }
  }
  update(time: number, moving: boolean, riding: boolean, snack: SnackId | null) {
    const walk = moving && !riding ? Math.sin(time * 10) * .5 : 0
    this.legs.forEach((leg, i) => { leg.rotation.x = riding ? -1.35 : (i ? 1 : -1) * walk })
    this.arms.forEach((arm, i) => { arm.rotation.x = riding ? -1.2 : (i ? -1 : 1) * walk * .7; arm.rotation.z = i ? -.08 : .08 })
    this.model.position.y = riding ? -.52 : moving ? Math.abs(Math.sin(time * 10)) * .065 : Math.sin(time * 2) * .018
    if (snack !== this.snackKind) {
      if (this.snack) this.arms[1].remove(this.snack)
      this.snackKind = snack; this.snack = null
      if (snack) {
        const food = new THREE.Group(); food.position.set(0, -.43, .05); this.arms[1].add(food); this.snack = food
        if (snack === 'cotton') {
          cylinder(.023, .38, [0, -.1, 0], '#f9e5c4', food)
          for (const [x, y, z] of [[0, .15, 0], [-.1, .08, .01], [.1, .1, .01]]) ball([.18, .22, .16], [x, y, z], '#f6b3df', food)
        } else if (snack === 'popcorn') {
          mesh(new THREE.CylinderGeometry(.17, .12, .28, 10), '#e7a5d0', [0, 0, 0], food)
          for (let i = 0; i < 8; i++) ball([.065, .065, .065], [Math.cos(i * 2) * .12, .16 + (i % 2) * .035, Math.sin(i * 2) * .12], '#ffe9b5', food)
        } else {
          cylinder(.14, .25, [0, 0, 0], '#ac9be0', food)
          const handle = mesh(new THREE.TorusGeometry(.09, .025, 8, 16), '#ac9be0', [.16, 0, 0], food); handle.rotation.y = Math.PI / 2
          cylinder(.12, .015, [0, .13, 0], '#694957', food)
        }
      }
    }
    if (snack && !riding) { this.arms[1].rotation.x = -2.25 + Math.sin(time * 3) * .18; this.arms[1].rotation.z = -.2 }
  }
}
