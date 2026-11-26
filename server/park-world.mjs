import { randomUUID } from 'node:crypto'
import { RIDES, SNACKS, SNACK_CORNER, ridePhase, canStand, cleanNickname } from '../src/park/shared.ts'

export class ParkWorld {
  constructor(now = Date.now(), random = Math.random) { this.epoch = now; this.random = random; this.players = new Map(); this.inputs = new Map() }
  join(nickname) {
    nickname = cleanNickname(nickname)
    if (!nickname) return { error: '닉네임을 1~12자로 입력해 주세요.' }
    if (this.players.size >= 32) return { error: '공원이 가득 찼어요. 잠시 후 다시 입장해 주세요.' }
    const used = new Set([...this.players.values()].map(p => JSON.stringify(p.appearance)))
    let appearance, variant = Math.floor(this.random() * 1152)
    do {
      appearance = { animal: variant % 6, color: Math.floor(variant / 6) % 6, outfit: Math.floor(variant / 36) % 4, clothing: Math.floor(variant / 144) % 8 }
      variant = (variant + 149) % 1152
    } while (used.has(JSON.stringify(appearance)))
    const player = { id: randomUUID(), nickname, appearance, x: (this.players.size % 5 - 2) * 1.2, z: 18 + Math.floor(this.players.size / 5) % 3, yaw: Math.PI, moving: false, coins: 100, ride: null, snack: null }
    this.players.set(player.id, player); this.inputs.set(player.id, { x: 0, z: 0, at: Date.now() }); return { player }
  }
  leave(id) { this.players.delete(id); this.inputs.delete(id) }
  input(id, message, now) {
    if (!Number.isFinite(message.x) || !Number.isFinite(message.z)) return
    let x = Math.max(-1, Math.min(1, message.x)), z = Math.max(-1, Math.min(1, message.z))
    const length = Math.max(1, Math.hypot(x, z)); x /= length; z /= length
    this.inputs.set(id, { x, z, at: now })
  }
  board(id, rideId, now) {
    const player = this.players.get(id), ride = typeof rideId === 'string' && Object.hasOwn(RIDES, rideId) ? RIDES[rideId] : null
    if (!player || !ride) return { error: '놀이기구를 찾을 수 없어요.' }
    if (player.ride) return { error: '이미 놀이기구에 탑승했어요.' }
    if (Math.hypot(player.x - ride.x, player.z - ride.z) > 3.5) return { error: '놀이기구 입구에 조금 더 가까이 와 주세요.' }
    const phase = ridePhase(rideId, now, this.epoch)
    if (!phase.boarding) return { error: '운행 중이에요. 다음 탑승 시간을 기다려 주세요.' }
    const occupied = new Set([...this.players.values()].filter(p => p.ride?.id === rideId).map(p => p.ride.seat))
    let seat = 0; while (occupied.has(seat)) seat++
    if (seat >= ride.capacity) return { error: '이번 회차의 좌석이 모두 찼어요.' }
    player.ride = { id: rideId, seat, cycle: phase.cycle }; player.moving = false; player.snack = null
    this.inputs.set(id, { x: 0, z: 0, at: now })
    return { message: `${ride.name}에 탑승했어요. 함께 출발해요!` }
  }
  exit(id, now) {
    const player = this.players.get(id)
    if (!player?.ride) return { error: '탑승 중이 아니에요.' }
    if (!ridePhase(player.ride.id, now, this.epoch).boarding) return { error: '운행 중에는 내릴 수 없어요. 도착할 때까지 기다려 주세요.' }
    this.unseat(player); return { message: '놀이기구에서 내렸어요.' }
  }
  unseat(player) {
    const ride = RIDES[player.ride.id]
    player.x = ride.x + (player.ride.seat % 3 - 1) * .8; player.z = ride.z + 2; player.ride = null; player.yaw = 0
    this.inputs.set(player.id, { x: 0, z: 0, at: 0 })
  }
  buy(id, kind, now) {
    const player = this.players.get(id), item = typeof kind === 'string' && Object.hasOwn(SNACKS, kind) ? SNACKS[kind] : null
    if (!player || !item) return { error: '간식을 선택해 주세요.' }
    if (player.ride || Math.hypot(player.x - SNACK_CORNER.x, player.z - SNACK_CORNER.z) > 3.5) return { error: '스낵코너 앞으로 와 주세요.' }
    if (player.snack) return { error: '지금 먹고 있는 간식을 다 먹어 주세요.' }
    if (player.coins < item.price) return { error: '별코인이 부족해요.' }
    player.coins -= item.price; player.snack = { kind, until: now + 9000 }
    return { message: `${item.name} 냠냠! 맛있는 밤을 보내세요.` }
  }
  tick(dt, now) {
    for (const player of this.players.values()) {
      if (player.ride) {
        const phase = ridePhase(player.ride.id, now, this.epoch)
        if (phase.cycle !== player.ride.cycle) this.unseat(player)
        player.moving = false
      } else {
        const input = this.inputs.get(player.id)
        const fresh = input && now - input.at < 500
        const x = fresh ? input.x : 0, z = fresh ? input.z : 0
        const step = Math.min(dt, .1) * 5.5
        const oldX = player.x, oldZ = player.z
        if (canStand(player.x + x * step, player.z)) player.x += x * step
        if (canStand(player.x, player.z + z * step)) player.z += z * step
        player.moving = Math.hypot(player.x - oldX, player.z - oldZ) > .001
        if (player.moving) player.yaw = Math.atan2(x, z)
      }
      if (player.snack && now >= player.snack.until) player.snack = null
    }
  }
  snapshot(now) { return { type: 'state', now, epoch: this.epoch, players: [...this.players.values()] } }
}
