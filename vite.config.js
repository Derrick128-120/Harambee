import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// During local dev, proxy /api to the local dev API server (scripts/devserver.mjs).
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
})
