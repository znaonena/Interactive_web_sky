import assert from 'node:assert/strict'
import test from 'node:test'
import { ClawGame, DECK, TOP, OUTLET } from '../src/claw-game.ts'

function advance(game: ClawGame, seconds: number, movement = { x: 0, z: 0 }) {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) game.step(1 / 60, movement)
}

test('all four directions work and the claw stays inside the cabinet', () => {
  const game = new ClawGame()
  advance(game, .5, { x: 1, z: 0 }); assert.ok(game.claw.x > 0)
  advance(game, 1, { x: -1, z: 0 }); assert.ok(game.claw.x < 0)
  advance(game, 1, { x: 0, z: -1 }); assert.ok(game.claw.z < 0)
  advance(game, 2, { x: 0, z: 1 }); assert.ok(game.claw.z > 0)
  advance(game, 10, { x: 1, z: 1 })
  assert.equal(game.claw.x, 2.45); assert.equal(game.claw.z, 1.65)
})

test('a cycle locks repeated drops and manual movement until it finishes', () => {
  const game = new ClawGame(() => 0)
  const start = { x: game.claw.x, z: game.claw.z }
  assert.equal(game.drop(), true)
  assert.equal(game.drop(), false)
  advance(game, 1, { x: 1, z: 1 })
  assert.equal(game.claw.x, start.x); assert.equal(game.claw.z, start.z)
  assert.equal(game.attempts, 1)
  advance(game, 11)
  assert.equal(game.phase, 'ready'); assert.equal(game.claw.y, TOP)
  assert.equal(game.claw.open, 1); assert.equal(game.drop(), true)
})

test('a centered stable grip carries an entire toy through the outlet', () => {
  const game = new ClawGame(() => .1)
  const toy = game.toys[5]
  game.claw.x = toy.x; game.claw.z = toy.z; game.drop()
  advance(game, 3)
  assert.equal(toy.state, 'held')
  advance(game, 2.1)
  assert.equal(game.claw.y, TOP)
  assert.ok(toy.y > DECK)
  advance(game, 2.1)
  assert.ok(Math.abs(game.claw.x - OUTLET.x) < .03)
  advance(game, 5)
  assert.equal(game.phase, 'ready'); assert.equal(game.won, 1)
  assert.equal(toy.state, 'won'); assert.ok(toy.z > 2.6)
})

test('an unstable grip can drop during lifting and leaves the toy available again', () => {
  const values = [.95, .1, .1]
  const game = new ClawGame(() => values.shift() ?? .1)
  const toy = game.toys[5]
  game.claw.x = toy.x; game.claw.z = toy.z; game.drop()
  advance(game, 3)
  assert.equal(toy.state, 'held')
  advance(game, 9)
  assert.equal(game.won, 0); assert.equal(toy.state, 'resting'); assert.equal(toy.y, DECK)
  assert.equal(game.phase, 'ready')
})

test('an unstable grip can also slip while traveling to the outlet', () => {
  const values = [.95, .9, .1]
  const game = new ClawGame(() => values.shift() ?? .1)
  const toy = game.toys[7]
  game.claw.x = toy.x; game.claw.z = toy.z; game.drop()
  advance(game, 5.1)
  assert.equal(toy.state, 'held')
  advance(game, 7)
  assert.equal(toy.state, 'resting'); assert.equal(game.won, 0)
})

test('a drop over an empty area completes normally without inventing a prize', () => {
  const game = new ClawGame(() => .1)
  game.claw.x = OUTLET.x; game.claw.z = OUTLET.z; game.drop()
  advance(game, 12)
  assert.equal(game.phase, 'ready'); assert.equal(game.won, 0)
  assert.ok(game.toys.every(toy => toy.state === 'resting'))
})
