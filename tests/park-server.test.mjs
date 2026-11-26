import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import { WebSocket } from 'ws'
import { ParkWorld } from '../server/park-world.mjs'
import { attachParkServer } from '../server/park-server.mjs'
import { RIDES, SNACK_CORNER, ridePhase, canStand } from '../src/park/shared.ts'

test('every entry gets a nickname and a distinct randomized animal outfit', () => {
  const world = new ParkWorld(0, () => .2)
  const appearances = new Set()
  for (let i = 0; i < 32; i++) {
    const { player } = world.join('친구' + i)
    assert.equal(player.nickname, '친구' + i)
    appearances.add(JSON.stringify(player.appearance))
  }
  assert.equal(appearances.size, 32)
  assert.ok(world.join('추가 친구').error)
  assert.ok(new ParkWorld().join('   ').error)
})

test('movement is bounded, normalized, stops with stale input, and cannot cross ride structures', () => {
  const world = new ParkWorld(0), { player } = world.join('산책')
  const start = { x: player.x, z: player.z }
  world.input(player.id, { x: 100, z: 100 }, 0); world.tick(.1, 100)
  assert.ok(Math.hypot(player.x - start.x, player.z - start.z) <= .551)
  const after = { x: player.x, z: player.z }
  world.tick(.1, 600); assert.deepEqual({ x: player.x, z: player.z }, after)
  world.input(player.id, { x: NaN, z: 0 }, 600); world.tick(.1, 650)
  assert.ok(Number.isFinite(player.x))
  assert.equal(canStand(1, -6), false); assert.equal(canStand(0, 18), true)
})

for (const id of Object.keys(RIDES)) test(`${id}: two friends board separate seats, travel together, and disembark automatically`, () => {
  const world = new ParkWorld(0), ride = RIDES[id]
  const players = [world.join('하늘').player, world.join('숲').player]
  let now = 0
  while (!ridePhase(id, now, 0).boarding) now += 1000
  for (const player of players) {
    Object.assign(player, { x: ride.x, z: ride.z })
    assert.ok(!world.board(player.id, id, now).error)
  }
  assert.notEqual(players[0].ride.seat, players[1].ride.seat)
  assert.equal(players[0].ride.cycle, players[1].ride.cycle)
  const movingAt = now + ridePhase(id, now, 0).remaining * 1000 + 100
  world.input(players[0].id, { x: 1, z: 1 }, movingAt); world.tick(.1, movingAt)
  assert.equal(players[0].x, ride.x); assert.equal(players[0].z, ride.z)
  assert.ok(world.exit(players[0].id, movingAt).error)
  world.tick(.1, movingAt + ride.duration * 1000)
  assert.ok(players.every(player => player.ride === null && player.z > ride.z))
})

test('boarding enforces proximity and capacity; seats are freed after disconnection', () => {
  const world = new ParkWorld(0)
  const far = world.join('멀리').player
  assert.ok(world.board(far.id, 'carousel', 0).error)
  const riders = []
  for (let i = 0; i < 6; i++) {
    const player = world.join('탑승' + i).player; Object.assign(player, { x: RIDES.carousel.x, z: RIDES.carousel.z })
    assert.ok(!world.board(player.id, 'carousel', 0).error); riders.push(player)
  }
  Object.assign(far, { x: RIDES.carousel.x, z: RIDES.carousel.z })
  assert.ok(world.board(far.id, 'carousel', 0).error)
  world.leave(riders[0].id); assert.ok(!world.board(far.id, 'carousel', 0).error)
})

test('snacks charge virtual coins, animate eating, and reject invalid or distant purchases', () => {
  const world = new ParkWorld(0), player = world.join('간식').player
  assert.ok(world.buy(player.id, 'cotton', 0).error)
  Object.assign(player, { x: SNACK_CORNER.x, z: SNACK_CORNER.z })
  assert.ok(!world.buy(player.id, 'cotton', 0).error); assert.equal(player.coins, 85)
  assert.equal(player.snack.kind, 'cotton'); assert.ok(world.buy(player.id, 'cocoa', 100).error)
  world.tick(.1, 9001); assert.equal(player.snack, null)
  assert.ok(world.buy(player.id, '__proto__', 9100).error)
  player.coins = 0; assert.ok(world.buy(player.id, 'popcorn', 9100).error)
})

test('two real WebSocket connections share arrivals, movement, and departures', async () => {
  const server = createServer(), park = attachParkServer(server)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const url = `ws://127.0.0.1:${server.address().port}/park-socket`
  const clients = [new WebSocket(url), new WebSocket(url)]
  const inboxes = clients.map(socket => { const messages = []; socket.on('message', data => messages.push(JSON.parse(data))); return messages })
  const until = async predicate => { for (let i = 0; i < 100; i++) { if (predicate()) return; await new Promise(resolve => setTimeout(resolve, 20)) } throw new Error('Timed out waiting for multiplayer state') }
  try {
    await until(() => clients.every(socket => socket.readyState === WebSocket.OPEN))
    clients[0].send(JSON.stringify({ type: 'join', nickname: '첫째' })); clients[1].send(JSON.stringify({ type: 'join', nickname: '둘째' }))
    await until(() => inboxes.every(messages => messages.some(message => message.type === 'state' && message.players.length === 2)))
    const welcome = inboxes[0].find(message => message.type === 'welcome')
    const startX = welcome.player.x
    clients[0].send(JSON.stringify({ type: 'input', x: 1, z: 0 }))
    await until(() => inboxes[1].some(message => message.type === 'state' && message.players.some(player => player.id === welcome.id && player.x > startX)))
    clients[0].close()
    await until(() => inboxes[1].some(message => message.type === 'state' && message.players.length === 1))
  } finally {
    clients.forEach(socket => socket.terminate()); park.close(); await new Promise(resolve => server.close(resolve))
  }
})
