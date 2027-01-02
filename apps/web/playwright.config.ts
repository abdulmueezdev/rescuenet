import { defineConfig } from '@playwright/test'

export function browserConfig(database: boolean) {
  const baseURL = 'http://127.0.0.1:4173'
  return defineConfig({
    testDir: 'tests',
    testMatch: database
      ? [
          '**/database.spec.ts',
          '**/labs.spec.ts',
          '**/desktop-review.spec.ts',
          '**/v2-m01-studio.spec.ts',
          '**/v2-m02-b.spec.ts',
          '**/v2-m02-c-data-truth.spec.ts',
        ]
      : '**/foundation.spec.ts',
    workers: 1,
    timeout: database ? 90_000 : 30_000,
    use: { baseURL, reducedMotion: 'reduce' },
    webServer: [
      ...(database ? [{
        command: 'test -n "$RESCUENET_TEST_URL" && DATABASE_URL="$RESCUENET_TEST_URL" python scripts/serve_local.py',
        cwd: '../..',
        url: 'http://127.0.0.1:4181/api/v1/ready',
        env: {
          RESCUENET_HOST: '127.0.0.1',
          RESCUENET_PORT: '4181',
          ALLOWED_ORIGINS: 'http://127.0.0.1:4181',
          COOKIE_SECURE: 'false',
        },
        reuseExistingServer: false,
      }] : []),
      {
        command:
          (database
            ? 'test -n "$RESCUENET_TEST_URL" && DATABASE_URL="$RESCUENET_TEST_URL" '
            : 'DATABASE_URL= ') +
          'python -m flask --app app run --no-reload --host 127.0.0.1 --port 5011',
        cwd: '../api',
        url: 'http://127.0.0.1:5011/api/v1/health',
        env: {
          ALLOWED_ORIGINS: baseURL,
          COOKIE_SECURE: 'false',
          FLASK_DEBUG: '0',
          FLASK_SKIP_DOTENV: '1',
        },
        reuseExistingServer: false,
      },
      {
        command: 'npm run preview -- --mode integration --host 127.0.0.1 --strictPort',
        url: baseURL,
        reuseExistingServer: false,
      },
    ],
  })
}

export default browserConfig(false)
