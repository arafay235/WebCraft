import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The preview frame is sandboxed, so it loads its scripts from the origin
// "null", which the local servers have to allow besides localhost.
const cors = {
  origin: [/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/, 'null'],
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { cors },
  preview: { cors },
  build: {
    rolldownOptions: {
      input: { main: 'index.html', preview: 'preview.html' },
    },
  },
})
