import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { resolve, extname, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { networkInterfaces } from 'node:os'
import { attachParkServer } from './park-server.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../dist')
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
    let path = resolve(root, '.' + pathname)
    if (path !== root && !path.startsWith(root + '/')) { response.writeHead(403); response.end(); return }
    let exists = false
    try { exists = (await stat(path)).isFile() } catch {}
    if (!exists) path = resolve(root, 'index.html')
    const data = await readFile(path)
    response.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); response.end(data)
  } catch { response.writeHead(500); response.end('Build the project with npm run build before starting the server.') }
})
attachParkServer(server)
const port = Number(process.env.PORT || 5173)
server.listen(port, '0.0.0.0', () => {
  console.log(`차오동 교차로: http://localhost:${port}/`)
  console.log(`하늘의숲: http://localhost:${port}/examples/6`)
  for (const addresses of Object.values(networkInterfaces())) for (const address of addresses || []) if (address.family === 'IPv4' && !address.internal) console.log(`로컬 네트워크: http://${address.address}:${port}/examples/6`)
})
