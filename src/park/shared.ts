export type RideId = 'coaster' | 'carousel' | 'viking'
export type Appearance = { animal: number; color: number; outfit: number; clothing: number }
export type Player = {
  id: string; nickname: string; appearance: Appearance; x: number; z: number; yaw: number
  moving: boolean; coins: number; ride: { id: RideId; seat: number; cycle: number } | null
  snack: { kind: SnackId; until: number } | null
}
export type Snapshot = { type: 'state'; now: number; epoch: number; players: Player[] }
export const RIDES = {
  coaster: { name: '별빛 롤러코스터', short: '롤러코스터', x: -15, z: 2, capacity: 8, loading: 12, duration: 30, offset: 0, color: '#d8a2fa' },
  carousel: { name: '달빛 회전목마', short: '회전목마', x: 1, z: .8, capacity: 6, loading: 12, duration: 24, offset: 8, color: '#f6b7d5' },
  viking: { name: '은하수 바이킹', short: '바이킹', x: 16, z: -1, capacity: 8, loading: 12, duration: 28, offset: 16, color: '#a7c7ff' },
} as const
export const SNACKS = {
  cotton: { name: '구름 솜사탕', price: 15, color: '#f8b6e4', icon: '☁' },
  popcorn: { name: '별빛 팝콘', price: 20, color: '#ffe1a0', icon: '✦' },
  cocoa: { name: '따뜻한 코코아', price: 10, color: '#d6b4ff', icon: '☕' },
} as const
export type SnackId = keyof typeof SNACKS
export const SNACK_CORNER = { x: 16, z: 12, name: '구름 스낵코너' }
export const ANIMALS = ['토끼', '곰', '고양이', '여우', '판다', '개구리']
export const FUR = ['#efdce9', '#d7b6a4', '#b8cddd', '#e9b991', '#eee9df', '#b2c9a4']
export const CLOTHES = ['#b29afa', '#f3a9c9', '#a4d9c9', '#ffd48b', '#8ebde8', '#db9fea', '#f0aa91', '#c6d797']

export function ridePhase(id: RideId, now: number, epoch: number) {
  const ride = RIDES[id]
  const total = ride.loading + ride.duration
  const elapsed = Math.max(0, (now - epoch) / 1000 + ride.offset)
  const cycle = Math.floor(elapsed / total)
  const local = elapsed % total
  const boarding = local < ride.loading
  return { boarding, cycle, remaining: boarding ? ride.loading - local : total - local, progress: boarding ? 0 : (local - ride.loading) / ride.duration }
}

export function coasterPoint(progress: number) {
  const u = ((progress % 1) + 1) % 1
  const angle = Math.PI / 2 + u * Math.PI * 2
  return { x: -15 + Math.cos(angle) * 10, y: .95 + (1 - Math.cos(u * Math.PI * 2)) * 2.7 + Math.sin(u * Math.PI * 4) ** 2 * 1.1, z: -8 + Math.sin(angle) * 7 }
}

export function canStand(x: number, z: number) {
  if (!Number.isFinite(x) || !Number.isFinite(z) || x < -28 || x > 28 || z < -20 || z > 23) return false
  if (Math.hypot(x - 1, z + 6) < 4.9) return false
  if (x > 10.2 && x < 21.8 && z > -11.2 && z < -3.3) return false
  if (x > -25.8 && x < -4.2 && z > -15.8 && z < .1) return false
  if (Math.abs(x - 16) < 3.9 && Math.abs(z - 8.6) < 2.5) return false
  if (Math.hypot(x + 9, z - 12) < 3.2) return false
  return true
}

export function cleanNickname(value: unknown) {
  return typeof value === 'string' ? [...value.normalize('NFC').replace(/[\p{C}<>]/gu, '').trim()].slice(0, 12).join('') : ''
}
