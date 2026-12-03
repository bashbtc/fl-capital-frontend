import { expect, test } from '@playwright/test';
import {
  adminPrincipal,
  installUserManagementApi,
} from './user-management-api';

const api = 'http://localhost:3000';

async function authenticateAsAdministrator(
  page: Parameters<typeof installUserManagementApi>[0],
) {
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: adminPrincipal }),
    }),
  );
}

test('administrator uses the backend directory and sees backend IDs', async ({
  page,
}) => {
  const userRequests: string[] = [];
  page.on('request', (request) => {
    if (
      request.url().startsWith(api) &&
      new URL(request.url()).pathname.startsWith('/users')
    ) {
      userRequests.push(request.url());
    }
  });
  await authenticateAsAdministrator(page);
  await installUserManagementApi(page);

  await page.goto('/users');
  await expect(page.getByRole('heading', { name: 'Сотрудники' })).toBeVisible();
  await expect(page.getByRole('table').getByText('ID: 123')).toBeVisible();
  await expect(
    page.getByRole('table').getByText('Миронова Анна Сергеевна'),
  ).toBeVisible();

  await page
    .getByLabel('Поиск по имени, фамилии, отчеству или почте')
    .fill('Соколов');
  await expect(
    page.getByRole('table').getByText('Соколов Алексей Игоревич'),
  ).toBeVisible();
  await expect
    .poll(() =>
      userRequests.some(
        (url) => new URL(url).searchParams.get('q') === 'Соколов',
      ),
    )
    .toBe(true);

  await page.getByRole('button', { name: 'Создать сотрудника' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Фамилия').fill('Новая');
  await dialog.getByLabel('Имя').fill('Вера');
  await dialog.getByLabel('Отчество').fill('Ивановна');
  await dialog.getByLabel('Электронная почта').fill('vera.new@example.com');
  await dialog.getByRole('button', { name: 'Создать', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText(
    'Temporary-password-shown-once',
  );
  await dialog.getByRole('link', { name: 'Открыть профиль' }).click();
  await expect(page.getByText('ID: 127', { exact: true })).toBeVisible();
});

test('search debounces typing and keeps focus when the URL updates', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await authenticateAsAdministrator(page);
  await installUserManagementApi(page);
  await page.goto('/users');
  await expect(page.getByRole('table').getByText('ID: 123')).toBeVisible();
  // Keep action delays from advancing the debounce clock between explicit ticks.
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));

  const search = page.getByLabel('Поиск по имени, фамилии, отчеству или почте');
  const requests: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin === api && url.pathname === '/users') {
      requests.push(url.searchParams.get('q') ?? '');
    }
  });

  await search.fill('Сок');
  await page.clock.runFor(200);
  await search.fill('Соколов');
  await page.clock.runFor(299);
  expect(requests).toEqual([]);
  await page.clock.runFor(1);
  await expect.poll(() => requests).toEqual(['Соколов']);
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('Соколов');

  await search.fill('');
  await page.clock.runFor(300);
  await expect.poll(() => requests).toEqual(['Соколов', '']);
  await expect(search).toBeFocused();
  await expect(page).toHaveURL(/\/users$/);

  // Let query notifications and rendering run normally outside the timing checks.
  await page.clock.resume();
  await search.fill('Нет такого пользователя');
  await expect(
    page.getByRole('heading', { name: 'Сотрудники не найдены' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Сбросить фильтры' }).click();
  await expect(search).toHaveValue('');
  await expect(page).toHaveURL(/\/users$/);
  await expect(page.getByRole('table').getByText('ID: 123')).toBeVisible();
});

test('filter changes preserve pending search and cannot be overwritten by its debounce', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await authenticateAsAdministrator(page);
  await installUserManagementApi(page);
  await page.goto('/users');
  await expect(page.getByRole('table').getByText('ID: 123')).toBeVisible();
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  const search = page.getByLabel('Поиск по имени, фамилии, отчеству или почте');
  await search.fill('Соколов');
  await page.clock.runFor(290);
  await page.getByRole('combobox', { name: 'Роль', exact: true }).click();
  await page.getByRole('option', { name: 'Операторы', exact: true }).click();
  await expect
    .poll(() => new URL(page.url()).searchParams.get('q'))
    .toBe('Соколов');
  await page.clock.runFor(500);
  expect(new URL(page.url()).searchParams.get('role')).toBe('user');
  await expect(search).toHaveValue('Соколов');
  // Resume query notifications before waiting for the sorted table controls.
  await page.clock.resume();
  await page.getByRole('combobox', { name: 'Статус', exact: true }).click();
  await page.getByRole('option', { name: 'Активные', exact: true }).click();
  // Wait for the status navigation to commit before starting another navigation.
  await expect
    .poll(() => new URL(page.url()).searchParams.get('status'))
    .toBe('active');
  await page
    .getByRole('button', { name: 'Сортировать: Последний вход' })
    .click();
  expect(new URL(page.url()).searchParams.get('q')).toBe('Соколов');
  expect(new URL(page.url()).searchParams.get('role')).toBe('user');
  expect(new URL(page.url()).searchParams.get('status')).toBe('active');
});

test('history navigation restores URL search and cancels pending typing', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await authenticateAsAdministrator(page);
  await installUserManagementApi(page);
  await page.goto('/users?q=' + encodeURIComponent('Миронова'));
  const search = page.getByLabel('Поиск по имени, фамилии, отчеству или почте');
  await expect(search).toHaveValue('Миронова');

  await page.getByRole('combobox', { name: 'Роль', exact: true }).click();
  await page
    .getByRole('option', { name: 'Администраторы', exact: true })
    .click();
  await expect(page).toHaveURL(/role=administrator/);
  await search.fill('Соколов');
  await expect
    .poll(() => new URL(page.url()).searchParams.get('q'))
    .toBe('Соколов');
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  await search.fill('Белов');

  await page.goBack();
  await expect(search).toHaveValue('Миронова');
  await page.clock.runFor(500);
  expect(new URL(page.url()).searchParams.get('q')).toBe('Миронова');
  expect(new URL(page.url()).searchParams.get('role')).toBeNull();

  await page.goForward();
  await expect(search).toHaveValue('Соколов');
  await page.clock.runFor(500);
  expect(new URL(page.url()).searchParams.get('q')).toBe('Соколов');
  expect(new URL(page.url()).searchParams.get('role')).toBe('administrator');
});

test('administrator edits security state and sees audited activity', async ({
  page,
}) => {
  await authenticateAsAdministrator(page);
  await installUserManagementApi(page);
  await page.goto('/users/124');

  const profile = page.getByRole('region', { name: 'Профиль' });
  await profile.getByRole('button', { name: 'Редактировать' }).click();
  const edit = page.getByRole('dialog');
  await edit.getByLabel('Фамилия').fill('Обновлённый');
  await edit.getByRole('button', { name: 'Сохранить' }).click();
  await expect(edit).toBeHidden();
  await expect(
    page.getByRole('heading', { name: 'Обновлённый Алексей Игоревич' }),
  ).toBeVisible();

  await profile.getByRole('button', { name: 'Заблокировать' }).click();
  const block = page.getByRole('dialog');
  await block
    .getByLabel('Причина действия')
    .fill('Временное ограничение доступа');
  await block.getByRole('button', { name: 'Заблокировать' }).click();
  await expect(profile.getByText('Заблокирован')).toBeVisible();

  await page.getByRole('button', { name: 'Сбросить пароль' }).click();
  const reset = page.getByRole('dialog');
  await reset.getByRole('button', { name: 'Сбросить пароль' }).click();
  await expect(reset.getByRole('status')).toContainText(
    'Temporary-password-shown-once',
  );
  await reset.getByRole('button', { name: 'Готово' }).click();

  await expect(
    page
      .getByRole('region', { name: 'Активность' })
      .getByText('Профиль обновлён'),
  ).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: 'Активность' })
      .getByText('Сотрудник заблокирован'),
  ).toBeVisible();
});

test('ordinary user cannot render or request user management data', async ({
  page,
}) => {
  let userApiRequested = false;
  page.on('request', (request) => {
    if (
      request.url().startsWith(api) &&
      new URL(request.url()).pathname.startsWith('/users')
    ) {
      userApiRequested = true;
    }
  });
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        user: {
          ...adminPrincipal,
          role: { roleId: 2, code: 'user', name: 'User' },
        },
      }),
    }),
  );

  await page.goto('/users/123');
  await expect(
    page.getByRole('heading', { name: 'Нет доступа' }),
  ).toBeVisible();
  expect(userApiRequested).toBe(false);
});
