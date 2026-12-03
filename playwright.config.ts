import { defineConfig } from '@playwright/test';

const externalBaseURL = process.env.E2E_BASE_URL;
const headless = process.env.E2E_HEADLESS === '1';
const port = Number(process.env.E2E_CONTRACT_PORT ?? '5173');
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('E2E_CONTRACT_PORT must be an integer between 1 and 65535.');
const localBaseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: './browser-tests',
  timeout: 30_000,
  // Headed browsers share one display; keep focus and CSS animations isolated.
  workers: headless ? undefined : 1,
  use: {
    baseURL: externalBaseURL || localBaseURL,
    browserName: 'chromium',
    channel: 'chrome',
    headless,
    launchOptions: { args: ['--no-sandbox'], slowMo: headless ? 0 : 160 },
    trace: 'retain-on-failure',
  },
  webServer: externalBaseURL
    ? undefined
    : {
        command: `npm run dev -- --host localhost --port ${port} --strictPort`,
        env: { VITE_API_URL: 'http://localhost:3000' },
        url: localBaseURL,
        reuseExistingServer: false,
        timeout: 30_000,
      },
});
