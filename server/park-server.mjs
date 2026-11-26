import { WebSocketServer, WebSocket } from 'ws'
import { ParkWorld } from './park-world.mjs'
import { networkInterfaces } from 'node:os'

export function attachParkServer(httpServer) {
  const world = new ParkWorld()
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 })
  const connections = new Map()
  const send = (socket, value) => { if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < 262144) socket.send(JSON.stringify(value)) }
  const onUpgrade = (request, socket, head) => {
    try {
      if (new URL(request.url, 'http://localhost').pathname !== '/park-socket') return
      if (request.headers.origin && new URL(request.headers.origin).host !== request.headers.host) { socket.destroy(); return }
    } catch { socket.destroy(); return }
    sockets.handleUpgrade(request, socket, head, ws => sockets.emit('connection', ws))
  }
  httpServer.on('upgrade', onUpgrade)
  sockets.on('connection', socket => {
    let id = null, count = 0, windowAt = Date.now()
    socket.alive = true; socket.on('pong', () => { socket.alive = true })
    const address = httpServer.address()
    const port = typeof address === 'object' && address ? address.port : 5173
    const lanUrls = Object.values(networkInterfaces()).flat().filter(item => item?.family === 'IPv4' && !item.internal).map(item => `http://${item.address}:${port}/examples/6`)
    send(socket, { type: 'connected', now: Date.now(), epoch: world.epoch, lanUrls })
    socket.on('message', data => {
      const now = Date.now()
      if (now - windowAt > 1000) { count = 0; windowAt = now }
      if (++count > 80) return
      let message; try { message = JSON.parse(data.toString()) } catch { return }
      if (!message || typeof message !== 'object') return
      if (message.type === 'join' && !id) {
        const result = world.join(message.nickname)
        if (result.error) return send(socket, { type: 'notice', ...result })
        id = result.player.id; connections.set(id, socket)
        send(socket, { ...world.snapshot(now), type: 'welcome', id, player: result.player })
      } else if (message.type === 'input' && id) world.input(id, message, now)
      else if (message.type === 'board' && id) send(socket, { type: 'notice', ...world.board(id, message.ride, now) })
      else if (message.type === 'exit' && id) send(socket, { type: 'notice', ...world.exit(id, now) })
      else if (message.type === 'buy' && id) send(socket, { type: 'notice', ...world.buy(id, message.kind, now) })
    })
    socket.on('close', () => { if (id) { world.leave(id); connections.delete(id) } })
    socket.on('error', () => {})
  })
  let last = Date.now(), frame = 0
  const timer = setInterval(() => {
    const now = Date.now(); world.tick((now - last) / 1000, now); last = now
    if (++frame % 2 === 0) { const snapshot = world.snapshot(now); sockets.clients.forEach(socket => send(socket, snapshot)) }
  }, 1000 / 30)
  const heartbeat = setInterval(() => sockets.clients.forEach(socket => { if (!socket.alive) socket.terminate(); else { socket.alive = false; socket.ping() } }), 15000)
  const close = () => { clearInterval(timer); clearInterval(heartbeat); sockets.clients.forEach(socket => socket.close()); sockets.close(); httpServer.off('upgrade', onUpgrade) }
  httpServer.once('close', close)
  return { world, sockets, close }
}
