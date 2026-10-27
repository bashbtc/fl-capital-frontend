import { expect, test } from '@playwright/test';

const api = 'http://localhost:3000';
const baseUser = {
  userId: 1,
  email: 'reviewer@example.com',
  role: { roleId: 1, code: 'administrator', name: 'Administrator' },
  sessionUuid: 'demo-session',
  mfaEnrollmentRequired: false,
};

test('administrator directory works in the visible browser and mobile drawer', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(api)) requests.push(request.url());
  });
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: baseUser }),
    }),
  );
  await page.goto('/users');
  await expect(
    page.getByRole('heading', { name: 'Пользователи' }),
  ).toBeVisible();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(
    page.getByRole('table').getByText('Анна Миронова'),
  ).toBeVisible();
  await expect(
    page.getByRole('table').getByText('anna.mironova@example.com'),
  ).toBeVisible();
  const desktopPagination = await page
    .getByRole('navigation', { name: 'Страницы пользователей' })
    .boundingBox();
  const desktopCount = await page
    .getByText('Страница 1 из 2 · 12 записей')
    .boundingBox();
  expect(desktopPagination!.x).toBeLessThan(desktopCount!.x);
  await expect(
    page.getByRole('button', { name: 'Страница 1' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: 'Страница 2' })).toBeVisible();
  await expect(
    page.getByRole('table').getByText('Оператор').first(),
  ).toBeVisible();
  await expect(page.getByRole('option', { name: 'Отключённые' })).toHaveCount(
    0,
  );
  await expect(
    page
      .getByRole('table')
      .locator('tbody tr')
      .first()
      .locator('span[aria-hidden="true"]'),
  ).toHaveCount(0);
  await page.screenshot({
    path: 'test-results/admin-users-desktop-light.png',
    fullPage: true,
  });

  await page
    .getByRole('button', { name: 'Сортировать: Последний вход' })
    .click();
  await expect(page).toHaveURL(/sort=lastSignIn.*dir=desc/);
  await expect(
    page.getByRole('columnheader', { name: 'Последний вход' }),
  ).toHaveAttribute('aria-sort', 'descending');
  await expect(
    page.getByRole('table').locator('tbody tr').first(),
  ).toContainText('Ольга Романова');
  await page
    .getByRole('button', { name: 'Сортировать: Последний вход' })
    .click();
  await expect(
    page.getByRole('columnheader', { name: 'Последний вход' }),
  ).toHaveAttribute('aria-sort', 'ascending');
  await expect(
    page.getByRole('table').locator('tbody tr').first(),
  ).toContainText('Павел Егоров');

  await page.getByLabel('Поиск по имени или почте').fill('Волкова');
  await expect(page).toHaveURL(/q=/);
  await expect(
    page.getByRole('table').getByText('София Волкова'),
  ).toBeVisible();
  await expect(page.getByText('Страница 1 из 1')).toBeVisible();
  await page
    .getByRole('table')
    .getByRole('link', { name: 'София Волкова', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'София Волкова' }),
  ).toBeVisible();
  const profile = page.getByRole('region', { name: 'Профиль' });
  const security = page.getByRole('region', { name: 'Безопасность' });
  await expect(profile.getByText('Активен', { exact: true })).toBeVisible();
  await expect(page.getByText('Идентификатор')).toHaveCount(0);
  await expect(security).toHaveClass(/border-amber-500\/40/);
  await expect(
    page.getByText('Требуется повторная настройка при следующем входе'),
  ).toBeVisible();
  await expect(
    page.getByText('У этого пользователя пока нет сеансов.'),
  ).toBeVisible();
  await page.screenshot({
    path: 'test-results/admin-user-detail-light.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: 'Все пользователи' }).click();
  await expect(page.getByLabel('Поиск по имени или почте')).toHaveValue(
    'Волкова',
  );
  await page.getByLabel('Поиск по имени или почте').fill('Миронова');
  await page
    .getByRole('table')
    .getByRole('link', { name: 'Анна Миронова', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Анна Миронова' }),
  ).toBeVisible();
  await expect(profile.getByText('Активен', { exact: true })).toBeVisible();
  await expect(security).not.toHaveClass(/border-amber-500\/40/);
  await expect(page.getByRole('table').getByText('192.0.2.11')).toBeVisible();
  await expect(
    page.getByRole('table').getByText('Россия, Москва'),
  ).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Вход' })).toBeVisible();
  await expect(
    page.getByRole('columnheader', { name: 'Последняя активность' }),
  ).toBeVisible();
  await page.screenshot({
    path: 'test-results/admin-user-sessions-light.png',
    fullPage: true,
  });
  await page.getByRole('link', { name: 'Все пользователи' }).click();
  await page.getByLabel('Поиск по имени или почте').fill('');
  await expect(page.getByText('Страница 1 из 2')).toBeVisible();
  await page.getByRole('button', { name: 'Страница 2' }).click();
  await expect(page.getByText('Страница 2 из 2')).toBeVisible();
  await expect(page).toHaveURL(/page=2/);
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Страница 2' }),
  ).toHaveAttribute('aria-current', 'page');
  await page
    .getByRole('table')
    .locator('tbody tr')
    .first()
    .locator('td:first-child a')
    .click();
  await page.getByRole('link', { name: 'Все пользователи' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText('Страница 2 из 2')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole('table')).toBeHidden();
  const mobilePagination = await page
    .getByRole('navigation', { name: 'Страницы пользователей' })
    .boundingBox();
  const mobileCount = await page
    .getByText('Страница 2 из 2 · 12 записей')
    .boundingBox();
  expect(mobilePagination!.y).toBeLessThanOrEqual(mobileCount!.y);
  await expect(
    page.getByRole('button', { name: 'Страница 2' }),
  ).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  const drawer = page.getByRole('dialog', { name: 'Меню' });
  await expect(
    drawer.getByRole('link', { name: 'Пользователи' }),
  ).toBeVisible();
  await drawer.getByRole('link', { name: 'Пользователи' }).click();
  await expect(drawer).toBeHidden();
  await page.screenshot({
    path: 'test-results/admin-users-mobile-light.png',
    fullPage: true,
  });
  expect(requests.every((url) => url.endsWith('/auth/me'))).toBe(true);
});

test('shadcn filters work with pointer and keyboard on desktop and mobile', async ({
  page,
}) => {
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: baseUser }),
    }),
  );
  await page.goto('/users');

  const role = page.getByRole('combobox', { name: 'Роль' });
  await role.click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.getByRole('option', { name: 'Операторы' }).click();
  await expect(page).toHaveURL(/role=user/);
  await expect(role).toContainText('Операторы');

  const status = page.getByRole('combobox', { name: 'Статус' });
  await status.focus();
  await status.press('Enter');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.getByRole('option', { name: 'Заблокированные' }).click();
  await expect(page).toHaveURL(/role=user.*status=locked/);
  await expect(page.getByText('Страница 1 из 1 · 3 записей')).toBeVisible();

  await page.reload();
  await expect(role).toContainText('Операторы');
  await expect(status).toContainText('Заблокированные');

  await page.setViewportSize({ width: 390, height: 844 });
  const sort = page.getByRole('combobox', { name: 'Сортировка' });
  await sort.click();
  await page.getByRole('option', { name: 'По последнему входу' }).click();
  await expect(page).toHaveURL(/sort=lastSignIn.*dir=desc/);
  await expect(sort).toContainText('По последнему входу');
  await expect(
    page.getByRole('button', { name: 'Сортировать по возрастанию' }),
  ).toBeVisible();
});

test('administrator can use mock profile, recovery, session, and preview flows', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(api)) requests.push(request.url());
  });
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: baseUser }),
    }),
  );
  await page.goto('/users/demo-001');
  const profile = page.getByRole('region', { name: 'Профиль' });
  await expect(profile).toBeVisible();

  await profile.getByRole('button', { name: 'Редактировать' }).click();
  let dialog = page.getByRole('dialog');
  await dialog.getByLabel('Имя').fill('Алиса');
  await dialog.getByLabel('Электронная почта').fill('alice@example.com');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('heading', { name: 'Алиса Миронова' }),
  ).toBeVisible();
  const activity = page.getByRole('region', { name: 'Активность' });
  await expect(activity.getByText('Профиль обновлён')).toBeVisible();
  await activity
    .getByRole('navigation', { name: 'Страницы активности' })
    .getByRole('button', { name: 'Страница 2' })
    .click();
  await expect(activity.getByText('Предыдущий сеанс · Демо')).toBeVisible();
  await activity
    .getByRole('navigation', { name: 'Страницы активности' })
    .getByRole('button', { name: 'Страница 1' })
    .click();

  const sessions = page.getByRole('region', { name: 'Сеансы' });
  await sessions
    .getByRole('navigation', { name: 'Страницы сеансов' })
    .getByRole('button', { name: 'Страница 2' })
    .click();
  await expect(
    sessions.getByRole('table').getByText('Firefox · Windows'),
  ).toBeVisible();
  await sessions
    .getByRole('navigation', { name: 'Страницы сеансов' })
    .getByRole('button', { name: 'Страница 1' })
    .click();
  await sessions
    .getByRole('button', { name: 'Завершить', exact: true })
    .click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Завершить сеанс' })
    .click();
  await expect(sessions.getByText('Завершён').first()).toBeVisible();

  await profile.getByRole('button', { name: 'Заблокировать' }).click();
  dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Алиса Миронова');
  await dialog.getByRole('button', { name: 'Отмена' }).click();
  await expect(profile.getByText('Активен', { exact: true })).toBeVisible();
  await profile.getByRole('button', { name: 'Заблокировать' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Заблокировать' })
    .click();
  await expect(
    profile.getByText('Заблокирован', { exact: true }),
  ).toBeVisible();
  await profile.getByRole('button', { name: 'Разблокировать' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Разблокировать' })
    .click();
  await expect(profile.getByText('Активен', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Сбросить пароль' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Сбросить пароль' })
    .click();
  await expect(
    page.getByRole('dialog').getByText('Новый временный пароль'),
  ).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText(
    /^Demo-/,
  );
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Готово' })
    .click();
  await expect(
    page.getByText('При следующем входе потребуется смена пароля.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Сбросить 2FA' }).click();
  await page
    .getByRole('dialog')
    .getByLabel('Причина сброса')
    .fill('Потерян телефон');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Сбросить 2FA' })
    .click();
  await expect(
    page.getByText('Требуется повторная настройка при следующем входе'),
  ).toBeVisible();
  await expect(
    sessions.getByText('У этого пользователя пока нет сеансов.'),
  ).toBeVisible();
  await expect(activity.getByText('2FA сброшена')).toBeVisible();
  await expect(
    activity.getByText('Причина: Потерян телефон · Демо'),
  ).toBeVisible();

  await profile.getByRole('button', { name: 'Войти как пользователь' }).click();
  await expect(
    page.getByText('Настоящий администратор: reviewer@example.com'),
  ).toBeVisible();
  await expect(
    page.getByText('Просмотр от имени Алиса Миронова'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Завершить просмотр' }).click();
  await expect(
    page.getByRole('heading', { name: 'Алиса Миронова' }),
  ).toBeVisible();
  expect(requests.every((url) => url.endsWith('/auth/me'))).toBe(true);
});

test('administrator can create a mock user but not duplicate an email', async ({
  page,
}) => {
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: baseUser }),
    }),
  );
  await page.goto('/users');
  await page.getByRole('button', { name: 'Создать пользователя' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Имя').fill('Новый');
  await dialog.getByLabel('Фамилия').fill('Оператор');
  await dialog
    .getByLabel('Электронная почта')
    .fill('anna.mironova@example.com');
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('уже существует');
  await dialog.getByLabel('Электронная почта').fill('new.operator@example.com');
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click();
  await expect(dialog.getByText('Временный пароль')).toBeVisible();
  await expect(dialog.getByRole('status')).toContainText(/^Demo-/);
  await dialog.getByRole('link', { name: 'Открыть профиль' }).click();
  await expect(
    page.getByRole('heading', { name: 'Новый Оператор' }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Безопасность' }),
  ).toContainText('Требуется повторная настройка');
});

test('ordinary user cannot view the administrator directory directly', async ({
  page,
}) => {
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: { ...baseUser, role: { roleId: 2, code: 'user', name: 'User' } },
      }),
    }),
  );
  await page.goto('/users/demo-001');
  await expect(
    page.getByRole('heading', { name: 'Нет доступа' }),
  ).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(
    page.locator('aside').getByRole('link', { name: 'Пользователи' }),
  ).toHaveCount(0);
});

test('out-of-range page returns to the last available page', async ({
  page,
}) => {
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: baseUser }),
    }),
  );
  await page.goto('/users?page=999');
  await expect(page.getByText('Страница 2 из 2')).toBeVisible();
  await expect(page).toHaveURL(/page=2/);
  await expect(
    page.getByRole('button', { name: 'Страница 2' }),
  ).toHaveAttribute('aria-current', 'page');
});
