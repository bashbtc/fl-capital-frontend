import { defineConfig } from '@playwright/test';

const externalBaseURL = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  use: {
    baseURL: externalBaseURL || 'http://localhost:5173',
    browserName: 'chromium',
    channel: 'chrome',
    headless: false,
    launchOptions: { args: ['--no-sandbox'], slowMo: 160 },
    trace: 'retain-on-failure',
  },
  webServer: externalBaseURL
    ? undefined
    : {
        command: 'npm run dev -- --host localhost',
        url: 'http://localhost:5173',
        reuseExistingServer: true,
        timeout: 30_000,
      },
});
