import { defineConfig } from 'vite'
import { attachParkServer } from './server/park-server.mjs'

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/Interactive_web_sky/' : '/',
  server: { host: '0.0.0.0' },
  plugins: [{
    name: 'local-park-multiplayer',
    configureServer(server) { if (server.httpServer) attachParkServer(server.httpServer) },
    configurePreviewServer(server) { if (server.httpServer) attachParkServer(server.httpServer) },
  }],
}))
