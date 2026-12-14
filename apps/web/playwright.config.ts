import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4173', reducedMotion: 'reduce' },
  webServer: [
    {
      command: 'python -m flask --app app run --no-reload',
      cwd: '../api',
      url: 'http://127.0.0.1:5000/api/v1/health',
      env: { DATABASE_URL: '' },
      reuseExistingServer: true,
    },
    { command: 'npm run preview -- --host 127.0.0.1 --strictPort', url: 'http://127.0.0.1:4173' },
  ],
})
