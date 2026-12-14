import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss()],
  server: {
    proxy: { '/api': mode === 'integration' ? 'http://127.0.0.1:5011' : 'http://127.0.0.1:5000' },
  },
}))
