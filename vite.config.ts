import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  base: mode === 'pages' ? '/Interactive_web_sky/' : '/',
  server: { host: '0.0.0.0', port: 5177, strictPort: true },
}))
