import { expect, test } from '@playwright/test';

const baseURL = process.env.E2E_BASE_URL;
const api = process.env.E2E_API_URL || 'https://api.dev.example.com';
const email = 'container@example.ru';
const user = {
  userId: 1,
  email,
  role: { roleId: 2, code: 'user', name: 'User' },
  sessionUuid: 'container-session',
  mfaEnrollmentRequired: false,
};

test.skip(!baseURL, 'Set E2E_BASE_URL to a running production container');

test('production container uses the configured API origin and supports sign-out', async ({
  page,
}) => {
  const corsHeaders = {
    'access-control-allow-origin': new URL(baseURL!).origin,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  const apiRequests: string[] = [];
  const wrongApiRequests: string[] = [];
  let signedIn = false;

  await page.route('http://localhost:3000/**', async (route) => {
    wrongApiRequests.push(route.request().url());
    await route.abort();
  });
  await page.route(`${api}/auth/**`, async (route) => {
    const request = route.request();
    apiRequests.push(request.url());
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }

    const pathname = new URL(request.url()).pathname;
    if (pathname === '/auth/me') {
      await route.fulfill({
        status: signedIn ? 200 : 401,
        headers: corsHeaders,
        contentType: 'application/json',
        body: JSON.stringify(signedIn ? { user } : {}),
      });
      return;
    }
    if (pathname === '/auth/refresh') {
      await route.fulfill({
        status: 401,
        headers: corsHeaders,
        contentType: 'application/json',
        body: '{}',
      });
      return;
    }
    if (pathname === '/auth/sign-in') {
      expect(request.postDataJSON()).toEqual({
        email,
        password: 'correct-password',
      });
      signedIn = true;
      await route.fulfill({
        status: 200,
        headers: corsHeaders,
        contentType: 'application/json',
        body: JSON.stringify({ user }),
      });
      return;
    }
    if (pathname === '/auth/sign-out') {
      signedIn = false;
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    throw new Error(`Unexpected API request: ${request.url()}`);
  });

  await page.goto('/sign-in');
  await expect(
    page.getByRole('heading', { name: 'Войти в кабинет' }),
  ).toBeVisible();
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill('correct-password');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  const menu = page.getByRole('dialog', { name: 'Меню' });
  await expect(menu.getByText(email)).toBeVisible();
  await menu.getByRole('button', { name: 'Выйти' }).click();
  await expect(
    page.getByRole('heading', { name: 'Войти в кабинет' }),
  ).toBeVisible();

  expect(apiRequests).toContain(`${api}/auth/sign-in`);
  expect(apiRequests).toContain(`${api}/auth/sign-out`);
  expect(wrongApiRequests).toEqual([]);
});
