import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // Send /api calls to Django, so the browser sees one origin (no CORS setup needed).
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
})
