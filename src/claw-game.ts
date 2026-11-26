export type Phase = 'ready' | 'lowering' | 'closing' | 'lifting' | 'travel' | 'releasing' | 'returning'
export type ToyKind = 'bear' | 'bunny' | 'cat' | 'frog' | 'chick' | 'panda'
export type Toy = {
  id: number; kind: ToyKind; color: string; x: number; y: number; z: number; scale: number
  rx: number; ry: number; rz: number; vy: number
  prizeIndex?: number
  state: 'resting' | 'held' | 'falling' | 'chute' | 'won'
}

// test

export const DECK = 2.65
export const TOP = 6.85
export const OUTLET = { x: -2.05, z: 1.45 }
const ease = (t: number) => t * t * (3 - 2 * t)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const durations: Record<Exclude<Phase, 'ready'>, number> = { lowering: 1.9, closing: .95, lifting: 2, travel: 2.2, releasing: .95, returning: 1.8 }

export function createToys(): Toy[] {
  const layout: [ToyKind, string, number, number, number, number][] = [
    ['bunny', '#eed1cf', -2.15, -1.32, .79, .25], ['bear', '#b88c69', -.72, -1.35, .88, -.12],
    ['panda', '#f1ebdc', .83, -1.3, .85, -.18], ['cat', '#d8b88d', 2.15, -1.25, .79, -.3],
    ['frog', '#a6b98b', -2.12, -.05, .8, .24], ['chick', '#f2ce77', -.75, -.02, .82, -.12],
    ['bunny', '#c7bbdb', .72, -.05, .8, .12], ['bear', '#d5a5a0', 2.17, .08, .8, -.32],
    ['cat', '#9ebfc1', -.48, 1.27, .82, .12], ['frog', '#bac9a0', .98, 1.28, .8, -.2],
    ['chick', '#e6c29d', 2.22, 1.35, .77, -.35],
  ]
  return layout.map(([kind, color, x, z, scale, ry], id) => ({ id, kind, color, x, y: DECK, z, scale, rx: 0, ry, rz: (id % 3 - 1) * .07, vy: 0, state: 'resting' }))
}

export class ClawGame {
  phase: Phase = 'ready'
  time = 0
  claw = { x: 0, y: TOP, z: .25, open: 1 }
  toys = createToys()
  attempts = 0
  won = 0
  message = '마음에 드는 인형 위로 집게를 옮겨보세요.'
  held: Toy | null = null
  private candidate: Toy | null = null
  private grip: 'stable' | 'unstable' | 'miss' = 'miss'
  private slipPhase: 'lifting' | 'travel' = 'lifting'
  private slipAt = .5
  private start = { x: 0, z: 0 }
  private low = 4.1
  private random: () => number
  constructor(random: () => number = Math.random) { this.random = random }

  drop() {
    if (this.phase !== 'ready') return false
    this.attempts++
    this.start = { x: this.claw.x, z: this.claw.z }
    this.candidate = this.toys.filter(toy => toy.state === 'resting')
      .sort((a, b) => this.distance(a) - this.distance(b))[0] ?? null
    const distance = this.candidate ? this.distance(this.candidate) : Infinity
    if (!this.candidate || distance > .58 * this.candidate.scale + .1) this.candidate = null
    this.low = this.candidate ? this.candidate.y + 1.1 + .75 * this.candidate.scale : 3.95
    const chance = this.random()
    this.grip = !this.candidate ? 'miss' : distance < .27 ? (chance < .82 ? 'stable' : 'unstable') : (chance < .22 ? 'stable' : chance < .88 ? 'unstable' : 'miss')
    this.slipPhase = this.random() < .6 ? 'lifting' : 'travel'
    this.slipAt = .35 + this.random() * .35
    this.message = '집게가 내려가고 있어요.'
    this.setPhase('lowering')
    return true
  }

  private distance(toy: Toy) { return Math.hypot(toy.x - this.claw.x, toy.z - this.claw.z) }
  private setPhase(phase: Phase) { this.phase = phase; this.time = 0 }
  private release() {
    if (!this.held) return
    this.held.state = 'falling'; this.held.vy = 0
    this.held = null
  }

  step(dt: number, movement = { x: 0, z: 0 }) {
    dt = Math.min(dt, .05)
    this.time += dt
    if (this.phase === 'ready') {
      const length = Math.max(1, Math.hypot(movement.x, movement.z))
      this.claw.x = Math.max(-2.45, Math.min(2.45, this.claw.x + movement.x / length * dt * 1.85))
      this.claw.z = Math.max(-1.65, Math.min(1.65, this.claw.z + movement.z / length * dt * 1.85))
    } else {
      const progress = Math.min(1, this.time / durations[this.phase])
      const t = ease(progress)
      switch (this.phase) {
        case 'lowering': this.claw.y = lerp(TOP, this.low, t); break
        case 'closing': this.claw.open = 1 - t; break
        case 'lifting': this.claw.y = lerp(this.low, TOP, t); break
        case 'travel': this.claw.x = lerp(this.start.x, OUTLET.x, t); this.claw.z = lerp(this.start.z, OUTLET.z, t); break
        case 'releasing': this.claw.open = t; if (progress > .45) this.release(); break
        case 'returning': this.claw.x = lerp(OUTLET.x, 0, t); this.claw.z = lerp(OUTLET.z, .25, t); break
      }
      if (this.held && this.grip === 'unstable' && this.phase === this.slipPhase && progress > this.slipAt) {
        this.release(); this.message = '앗, 인형이 집게 사이로 미끄러졌어요.'
      }
      if (progress === 1) {
        switch (this.phase) {
          case 'lowering': this.setPhase('closing'); break
          case 'closing':
            if (this.candidate && this.grip !== 'miss') { this.held = this.candidate; this.held.state = 'held' }
            this.setPhase('lifting'); break
          case 'lifting': this.setPhase('travel'); break
          case 'travel': this.setPhase('releasing'); break
          case 'releasing': this.setPhase('returning'); break
          case 'returning':
            this.message = this.grip === 'stable' ? '출구를 확인해 보세요. 다음 인형에도 도전해요!' : '조금 더 정확히 맞추면 잡을 수 있어요. 다시 도전해 보세요!'
            this.setPhase('ready'); break
        }
      }
    }
    if (this.held) {
      this.held.x = this.claw.x; this.held.z = this.claw.z
      this.held.y = this.claw.y - 1.1 - .75 * this.held.scale
      this.held.rz = Math.sin(this.time * 5) * (this.grip === 'unstable' ? .22 : .045)
    }
    for (const toy of this.toys) {
      if (toy.state === 'falling') {
        toy.vy -= 9.8 * dt; toy.y += toy.vy * dt; toy.rz += dt * .5
        if (toy.y <= DECK) {
          if (Math.abs(toy.x - OUTLET.x) < .68 && Math.abs(toy.z - OUTLET.z) < .65) toy.state = 'chute'
          else { toy.y = DECK; toy.rz = Math.max(-.18, Math.min(.18, toy.rz)); toy.state = 'resting'; toy.vy = 0 }
        }
      } else if (toy.state === 'chute') {
        toy.x = lerp(toy.x, OUTLET.x, Math.min(1, dt * 5))
        toy.vy -= 5 * dt; toy.y = Math.max(.4, toy.y + toy.vy * dt)
        toy.rx = lerp(toy.rx, Math.PI * .43, Math.min(1, dt * 5))
        if (toy.y < 1.15) toy.z += 2.3 * dt
        if (toy.z > 2.95) {
          toy.state = 'won'; toy.vy = 0; toy.prizeIndex = this.won
          this.won++; this.message = '축하해요! 새로운 친구가 출구로 나왔어요.'
        }
      } else if (toy.state === 'won') {
        const index = toy.prizeIndex ?? 0
        const settle = Math.min(1, dt * 4)
        toy.x = lerp(toy.x, -1.22 - index % 2 * .15, settle)
        toy.y = lerp(toy.y, .8 + Math.floor(index / 2) * .14, settle)
        toy.z = lerp(toy.z, 2.83 + index % 2 * .24, settle)
        toy.rx = lerp(toy.rx, 0, settle); toy.ry = lerp(toy.ry, 0, settle); toy.rz = lerp(toy.rz, Math.PI / 2, settle)
      }
    }
  }
}
