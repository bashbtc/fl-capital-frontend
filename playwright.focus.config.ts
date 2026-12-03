import { defineConfig } from '@playwright/test';
import live from './playwright.live.config';

if (!process.env.FOCUS_API_KEY)
  throw new Error('Set FOCUS_API_KEY to an authorized demo or trial key.');
if (!Array.isArray(live.webServer) || !live.webServer[0])
  throw new Error('The isolated backend browser server is required.');
const [backend, ...frontend] = live.webServer;
export default defineConfig({
  ...live,
  testDir: './e2e-focus',
  outputDir: './.e2e-live/focus-results',
  timeout: 300_000,
  webServer: [
    {
      ...backend,
      env: {
        ...backend.env,
        FOCUS_ENABLED: 'true',
        FOCUS_DAILY_REQUEST_BUDGET: '12',
      },
    },
    ...frontend,
  ],
});
