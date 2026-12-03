import { apiOrigin } from './e2e/authentication';
import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';

const credentialsFile = resolve('.e2e-live/credentials.json');
const backendDirectory = resolve(process.env.E2E_BACKEND_DIR ?? '../backend');
const shellQuote = (value: string) =>
  "'" + value.replaceAll("'", "'\\''") + "'";
export default defineConfig({
  testDir: './e2e',
  outputDir: './.e2e-live/results',
  workers: 1,
  timeout: 90_000,
  use: {
    baseURL: 'http://localhost:5174',
    actionTimeout: 30_000,
    navigationTimeout: 30_000,
    channel: 'chrome',
    headless: process.env.E2E_HEADLESS === '1',
    launchOptions: { args: ['--no-sandbox'] },
    // Real generated credentials must not be captured in retained traces.
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
  webServer: [
    {
      command: `npm run browser:api --prefix ${shellQuote(backendDirectory)} -- ${shellQuote(credentialsFile)} ${new URL(apiOrigin).port || '80'}`,
      env: { FOCUS_ENABLED: 'false' },
      url: `${apiOrigin}/health/ready`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: 'npm run dev -- --host localhost --port 5174 --strictPort',
      env: { VITE_API_URL: apiOrigin },
      url: 'http://localhost:5174',
      reuseExistingServer: false,
    },
  ],
});
