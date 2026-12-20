// Web end-to-end (Playwright). `npx playwright test` from apps/web. Uses the vite DEV server, which loads
// .env.development.local (staging Quick Login values; gitignored). Evidence: docs/evidence/playwright/.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: '../../docs/evidence/playwright/results.json' }]],
  outputDir: '../../docs/evidence/playwright/artifacts',
  use: { baseURL: 'http://127.0.0.1:5181', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  webServer: { command: 'npx vite --port 5181 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5181', reuseExistingServer: false, timeout: 90_000 },
});
