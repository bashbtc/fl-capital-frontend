import { expect, test } from '@playwright/test';

const api = 'http://localhost:3000';
const user = {
  userId: 1,
  email: 'browser@example.ru',
  role: { roleId: 2, code: 'user', name: 'User' },
  sessionUuid: 'browser-session',
  mfaEnrollmentRequired: false,
};

test('real API allows the frontend origin and shows sign-in when unauthenticated', async ({
  page,
}) => {
  test.skip(!!process.env.CI, 'Requires a locally running backend API');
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
  await page.screenshot({
    path: 'test-results/sign-in-light.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('button', { name: 'Войти' })).toBeVisible();
  await page.screenshot({
    path: 'test-results/sign-in-mobile-light.png',
    fullPage: true,
  });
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
  await page.screenshot({
    path: 'test-results/sign-in-mobile-dark.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Включить светлую тему' }).click();
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await expect(
    page.getByRole('button', { name: 'Включить тёмную тему' }).locator('svg'),
  ).toHaveClass(/lucide-sun/);
  const signOutStatus = await page.evaluate(async () => {
    const response = await fetch('http://localhost:3000/auth/sign-out', {
      method: 'POST',
      credentials: 'include',
    });
    return response.status;
  });
  expect(signOutStatus).toBe(204);
});

test('mocked credential flow reaches dashboard, changes theme, and signs out', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.route(`${api}/auth/me`, async (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  );
  await page.route(`${api}/auth/refresh`, async (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  );
  let signInAttempts = 0;
  await page.route(`${api}/auth/sign-in`, async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      email: user.email,
      password: 'correct-password',
    });
    signInAttempts += 1;
    if (signInAttempts === 1) {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{}',
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user }),
    });
  });
  await page.route(`${api}/auth/sign-out`, async (route) =>
    route.fulfill({ status: 204, body: '' }),
  );
  await page.goto('/sign-in');
  await page.getByLabel('Электронная почта').fill(user.email);
  await page.getByLabel('Пароль', { exact: true }).fill('correct-password');
  await expect(page.getByLabel('Пароль', { exact: true })).toHaveAttribute(
    'type',
    'password',
  );
  await page.getByRole('button', { name: 'Показать пароль' }).click();
  await expect(page.getByLabel('Пароль', { exact: true })).toHaveAttribute(
    'type',
    'text',
  );
  await expect(page.getByLabel('Пароль', { exact: true })).toHaveValue(
    'correct-password',
  );
  await page.getByRole('button', { name: 'Скрыть пароль' }).click();
  await expect(page.getByLabel('Пароль', { exact: true })).toHaveAttribute(
    'type',
    'password',
  );
  await page.getByRole('button', { name: 'Войти' }).click();
  const signInError = page.getByRole('alert');
  await expect(signInError).toHaveText(
    'Не удалось войти. Проверьте почту и пароль.',
  );
  const errorFont = await signInError.evaluate(
    (element) => getComputedStyle(element).fontFamily,
  );
  expect(errorFont).toContain('Golos Text Variable');
  await page.screenshot({
    path: 'test-results/sign-in-error.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toBeVisible();
  await expect(page.getByText(user.email).last()).toBeVisible();
  await expect(
    page.locator('header').getByRole('button', { name: 'Выйти' }),
  ).toHaveCount(0);
  await expect(
    page.locator('aside').getByRole('button', { name: 'Выйти' }),
  ).toBeVisible();
  await page.screenshot({
    path: 'test-results/dashboard-light.png',
    fullPage: true,
  });
  await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.screenshot({
    path: 'test-results/dashboard-dark.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.locator('aside').getByRole('button', { name: 'Выйти' }),
  ).toBeHidden();
  const menuButton = page.getByRole('button', { name: 'Открыть меню' });
  await expect(menuButton).toBeVisible();
  await expect(page.locator('footer')).toHaveCount(0);
  await page.screenshot({
    path: 'test-results/dashboard-mobile-dark.png',
    fullPage: true,
  });
  await menuButton.click();
  const menu = page.getByRole('dialog', { name: 'Меню' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Главная' })).toBeVisible();
  await expect(menu.getByText(user.email)).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Выйти' })).toBeVisible();
  await page.screenshot({
    path: 'test-results/dashboard-mobile-menu-dark.png',
  });
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await menuButton.click();
  await menu.getByRole('button', { name: 'Закрыть меню' }).click();
  await expect(menu).toBeHidden();
  await menuButton.click();
  await menu.getByRole('link', { name: 'Главная' }).click();
  await expect(menu).toBeHidden();
  await menuButton.click();
  await menu.getByRole('button', { name: 'Выйти' }).click();
  await expect(
    page.getByRole('heading', { name: 'Войти в кабинет' }),
  ).toBeVisible();
});

test('password-change confirmation disappears after reload', async ({
  page,
}) => {
  await page.route(`${api}/auth/me`, async (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  );
  await page.route(`${api}/auth/refresh`, async (route) =>
    route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }),
  );
  await page.route(`${api}/auth/sign-in`, async (route) =>
    route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ errorCode: 'password_change_required' }),
    }),
  );
  await page.route(`${api}/auth/password/complete`, async (route) =>
    route.fulfill({ status: 204, body: '' }),
  );

  await page.goto('/sign-in');
  await page.getByLabel('Электронная почта').fill('test@example.ru');
  await page.getByLabel('Пароль', { exact: true }).fill('temporary-password');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(
    page.getByRole('heading', { name: 'Сменить временный пароль' }),
  ).toBeVisible();
  await page.getByLabel('Временный пароль').fill('temporary-password');
  await page
    .getByLabel('Новый пароль', { exact: true })
    .fill('new-password-123');
  await page.getByLabel('Повторите новый пароль').fill('new-password-123');
  await page.getByRole('button', { name: 'Сменить пароль' }).click();

  const confirmation = page.getByText(
    'Пароль изменён. Войдите с новым паролем.',
  );
  await expect(confirmation).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Войти в кабинет' }),
  ).toBeVisible();
  await expect(confirmation).toHaveCount(0);
});

test('mandatory MFA setup survives reload and requires a second sign-in', async ({
  page,
}) => {
  const enrollmentUser = { ...user, mfaEnrollmentRequired: true };
  let authenticated = false;
  let enrollmentRequests = 0;
  let confirmed = false;
  let signInRequests = 0;
  let refreshRequests = 0;

  await page.route(`${api}/auth/me`, async (route) =>
    route.fulfill(
      authenticated
        ? {
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ user: confirmed ? user : enrollmentUser }),
          }
        : { status: 401, contentType: 'application/json', body: '{}' },
    ),
  );
  await page.route(`${api}/auth/refresh`, async (route) => {
    refreshRequests += 1;
    await route.fulfill({
      status: 401,
      contentType: 'application/json',
      body: '{}',
    });
  });
  await page.route(`${api}/auth/sign-in`, async (route) => {
    signInRequests += 1;
    const body = route.request().postDataJSON();
    if (confirmed && !body.totpCode) {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ errorCode: 'mfa_required' }),
      });
      return;
    }
    if (confirmed && body.totpCode === '000000') {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ errorCode: 'mfa_required' }),
      });
      return;
    }
    if (confirmed) expect(body.totpCode).toBe('654321');
    authenticated = true;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: confirmed ? user : enrollmentUser }),
    });
  });
  await page.route(`${api}/auth/mfa/enroll`, async (route) => {
    enrollmentRequests += 1;
    const secret =
      enrollmentRequests === 1
        ? 'JBSWY3DPEHPK3PXP'
        : enrollmentRequests === 2
          ? 'KRUGS4ZANFZSAYJA'
          : 'MFRGGZDFMZTWQ2LK';
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        secret,
        uri: `otpauth://totp/FL%20Capital:browser%40example.ru?secret=${secret}&issuer=FL%20Capital`,
      }),
    });
  });
  await page.route(`${api}/auth/mfa/confirm`, async (route) => {
    expect(enrollmentRequests).toBeGreaterThan(0);
    const { code } = route.request().postDataJSON();
    if (code !== '123456') {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{}',
      });
      return;
    }
    confirmed = true;
    authenticated = false;
    await route.fulfill({ status: 204, body: '' });
  });

  await page.goto('/sign-in');
  await page.getByLabel('Электронная почта').fill(user.email);
  await page.getByLabel('Пароль', { exact: true }).fill('correct-password');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(
    page.getByRole('heading', { name: 'Настройте двухфакторную защиту' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/mfa\/setup$/);
  await expect(page.locator('aside')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toHaveCount(0);
  const qr = page.getByAltText(
    'QR-код для добавления аккаунта в приложение-аутентификатор',
  );
  await expect(qr).toHaveAttribute('src', /^data:image\/png;base64,/);
  expect(enrollmentRequests).toBe(1);
  await expect(page.getByText('JBSWY3DPEHPK3PXP')).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Настройте двухфакторную защиту' }),
  ).toBeVisible();
  expect(refreshRequests).toBe(1);
  await expect(qr).toHaveAttribute('src', /^data:image\/png;base64,/);
  expect(enrollmentRequests).toBe(2);
  await expect(page.getByText('KRUGS4ZANFZSAYJA')).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Показать ключ для ручного ввода' })
    .click();
  await expect(page.getByText('KRUGS4ZANFZSAYJA')).toBeVisible();
  await page.getByRole('button', { name: 'Скрыть ключ' }).click();
  await expect(page.getByText('KRUGS4ZANFZSAYJA')).toHaveCount(0);
  const previousQr = await qr.getAttribute('src');
  await page.getByRole('button', { name: 'Обновить QR-код' }).click();
  await expect(qr).toHaveAttribute('src', /^data:image\/png;base64,/);
  await expect.poll(() => enrollmentRequests).toBe(3);
  expect(await qr.getAttribute('src')).not.toBe(previousQr);
  await expect(page.getByText('MFRGGZDFMZTWQ2LK')).toHaveCount(0);
  await expect(page.getByLabel('Код из приложения')).not.toHaveAttribute(
    'placeholder',
  );
  await page.screenshot({
    path: 'test-results/mfa-setup-desktop.png',
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole('button', { name: 'Подтвердить код' }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: 'test-results/mfa-setup-mobile.png',
    fullPage: true,
  });
  await page.getByLabel('Код из приложения').fill('000000');
  await page.getByRole('button', { name: 'Подтвердить код' }).click();
  await expect(page.getByRole('alert')).toContainText('Неверный код');
  await page.getByLabel('Код из приложения').fill('123456');
  await page.getByRole('button', { name: 'Подтвердить код' }).click();
  await expect(
    page.getByText(
      'Двухфакторная защита настроена. Войдите с паролем и кодом из приложения.',
    ),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.getByLabel('Электронная почта').fill(user.email);
  await page.getByLabel('Пароль', { exact: true }).fill('correct-password');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(
    page.getByRole('heading', { name: 'Подтвердите вход' }),
  ).toBeVisible();
  await expect(page.getByText(user.email)).toHaveCount(0);
  await expect(page.getByLabel('Код подтверждения')).not.toHaveAttribute(
    'placeholder',
  );
  await page.getByLabel('Код подтверждения').fill('000000');
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'Не удалось подтвердить вход. Проверьте код и попробуйте снова.',
  );
  await expect(page.getByLabel('Код подтверждения')).toHaveValue('');
  await page.screenshot({
    path: 'test-results/sign-in-totp.png',
    fullPage: true,
  });
  await page.getByLabel('Код подтверждения').fill('654321');
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toBeVisible();
  expect(signInRequests).toBe(4);
});
