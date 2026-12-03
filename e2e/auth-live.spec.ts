import { apiOrigin as api } from './authentication';
import { expect, test } from '@playwright/test';

test('real API allows the frontend origin and shows sign-in when unauthenticated', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  const responses: number[] = [];
  page.on('response', (response) => {
    if (response.url().startsWith(`${api}/auth/`))
      responses.push(response.status());
  });
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Войти в кабинет' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(responses).toContain(401);
  await expect(page.getByLabel('Электронная почта')).toBeVisible();
  await expect(page.getByText('Уверенность в каждом решении.')).toHaveCount(0);
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href',
    '/favicon.svg',
  );
  await expect(
    page.getByRole('button', { name: 'Включить тёмную тему' }).locator('svg'),
  ).toHaveClass(/lucide-sun/);
  const iconResponse = await page.request.get('/favicon.svg');
  expect(iconResponse.ok()).toBe(true);
  const fontFamily = await page.evaluate(
    () => getComputedStyle(document.body).fontFamily,
  );
  expect(fontFamily).toContain('Golos Text Variable');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();
  await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(
    page.getByRole('button', { name: 'Включить светлую тему' }).locator('svg'),
  ).toHaveClass(/lucide-moon/);
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await expect(
    page.getByRole('button', { name: 'Включить светлую тему' }).locator('svg'),
  ).toHaveClass(/lucide-moon/);
  await page.getByRole('button', { name: 'Включить светлую тему' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await expect(
    page.getByRole('button', { name: 'Включить тёмную тему' }).locator('svg'),
  ).toHaveClass(/lucide-sun/);
  const signOutStatus = await page.evaluate(async (origin) => {
    const response = await fetch(`${origin}/auth/sign-out`, {
      method: 'POST',
      credentials: 'include',
    });
    return response.status;
  }, api);
  expect(signOutStatus).toBe(204);
});
