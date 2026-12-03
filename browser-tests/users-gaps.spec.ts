import { expect, test, type Page } from '@playwright/test';
import type {
  UserActivityResponseDto,
  UserSessionResponseDto,
} from '../src/shared/api/generated';
import {
  adminPrincipal,
  installUserManagementApi,
} from './user-management-api';

const api = 'http://localhost:3000';
async function setup(page: Page) {
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({ json: { user: adminPrincipal } }),
  );
  return installUserManagementApi(page);
}

function session(index: number): UserSessionResponseDto {
  const location = { countryCode: 'RU', region: null, city: 'Москва' };
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    current: false,
    signedInAt: '2026-01-01T00:00:00Z',
    lastSeenAt: '2026-01-01T00:00:00Z',
    expiresAt: '2027-01-01T00:00:00Z',
    signIn: { ipAddress: '192.0.2.1', location },
    ipAddress: '192.0.2.1',
    location,
    lastIpChangedAt: null,
    authenticationMethods: ['pwd', 'mfa'],
    client: { browser: `Browser ${index}`, os: 'Linux', deviceType: 'desktop' },
    state: 'active',
    revokedAt: null,
    revokeReason: null,
  };
}

test('server pages expose sessions and attributed activity beyond 100 records', async ({
  page,
}) => {
  await setup(page);
  const sessions = Array.from({ length: 105 }, (_, i) => session(i + 1));
  const activities: UserActivityResponseDto[] = Array.from(
    { length: 105 },
    (_, i) => ({
      id: `audit:019535d9-3df7-79fb-b466-${String(105 - i).padStart(12, '0')}`,
      occurredAt: '2026-01-01T00:00:00Z',
      type: 'user.mfa_reset',
      source: 'audit',
      subjectUserId: 124,
      actorUserId: 1,
      actorDisplayName: null,
      effectiveDisplayName: null,
      actorKind: 'user',
      actorId: '1',
      effectiveUserId: 1,
      payloadVersion: 1,
      resourceType: 'user',
      resourceId: String(124),
      actorSessionUuid: '8a56ff84-62c8-4075-bad7-201b022a6991',
      impersonationSessionUuid: null,
      sessionUuid: null,
      reason: `Проверенная причина ${105 - i}`,
      details: null,
    }),
  );
  const requestedPages: number[] = [];
  const cursors: string[] = [];
  await page.route(`${api}/users/124/sessions?**`, (route) => {
    const url = new URL(route.request().url());
    const number = Number(url.searchParams.get('page'));
    const size = Number(url.searchParams.get('pageSize'));
    requestedPages.push(number);
    return route.fulfill({
      json: {
        items: sessions.slice((number - 1) * size, number * size),
        page: number,
        pageSize: size,
        total: sessions.length,
        pages: Math.ceil(sessions.length / size),
      },
    });
  });
  await page.route(`${api}/users/124/activity?**`, (route) => {
    const url = new URL(route.request().url());
    const cursor = url.searchParams.get('cursor');
    if (cursor) cursors.push(cursor);
    const offset = cursor ? Number(cursor.split(':')[1]) : 0;
    const limit = Number(url.searchParams.get('limit'));
    return route.fulfill({
      json: {
        items: activities.slice(offset, offset + limit),
        nextCursor:
          offset + limit < activities.length
            ? `opaque:${offset + limit}`
            : null,
      },
    });
  });
  await page.goto('/users/124');
  const sessionRegion = page.getByRole('region', {
    name: 'Сеансы',
    exact: true,
  });
  await expect(sessionRegion.getByLabel('Количество сеансов')).toHaveText(
    '105',
  );
  await sessionRegion
    .getByRole('button', { name: 'Страница 53', exact: true })
    .click();
  await expect(
    sessionRegion
      .getByRole('table')
      .getByText('Browser 105 · Linux', { exact: true }),
  ).toBeVisible();
  expect(requestedPages).toContain(53);
  const activity = page.getByRole('region', {
    name: 'Активность',
    exact: true,
  });
  for (let count = 20; count < 105; count += 20) {
    await activity
      .getByRole('button', { name: 'Загрузить ещё события' })
      .click();
    await expect(activity.getByRole('listitem')).toHaveCount(
      Math.min(count + 20, 105),
    );
  }
  await expect(
    activity.getByText('Причина: Проверенная причина 1', { exact: true }),
  ).toBeVisible();
  await expect(
    activity.getByText('Автор: Пользователь #1', {
      exact: true,
    }),
  ).toHaveCount(105);
  expect(cursors).toEqual([
    'opaque:20',
    'opaque:40',
    'opaque:60',
    'opaque:80',
    'opaque:100',
  ]);
  await expect(activity.getByRole('button')).toHaveCount(0);
});

test('history errors are retryable instead of being rendered as empty', async ({
  page,
}) => {
  await setup(page);
  let failing = true;
  await page.route(`${api}/users/124/sessions?**`, (route) =>
    route.fulfill(
      failing
        ? { status: 503, json: {} }
        : { json: { items: [], page: 1, pageSize: 2, pages: 1, total: 0 } },
    ),
  );
  await page.route(`${api}/users/124/activity?**`, (route) =>
    route.fulfill(
      failing
        ? { status: 503, json: {} }
        : { json: { items: [], nextCursor: null } },
    ),
  );
  await page.goto('/users/124');
  const sessions = page.getByRole('region', { name: 'Сеансы', exact: true });
  const activity = page.getByRole('region', {
    name: 'Активность',
    exact: true,
  });
  await expect(sessions.getByRole('alert')).toContainText(
    'Не удалось загрузить сеансы',
  );
  await expect(activity.getByRole('alert')).toContainText(
    'Не удалось загрузить активность',
  );
  failing = false;
  await sessions.getByRole('button', { name: 'Повторить' }).click();
  await activity.getByRole('button', { name: 'Повторить' }).click();
  await expect(
    sessions.getByText('У этого сотрудника пока нет сеансов.'),
  ).toBeVisible();
  await expect(activity.getByText('Событий пока нет.')).toBeVisible();
});

test('duplicate email preserves input and stale edits require an explicit reload', async ({
  page,
}) => {
  const state = await setup(page);
  await page.goto('/users/124');
  await page.getByRole('button', { name: 'Редактировать' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Электронная почта').fill('anna.mironova@example.com');
  await form.getByRole('button', { name: 'Сохранить' }).click();
  await expect(form.getByRole('alert')).toContainText(
    'Эта электронная почта уже используется',
  );
  await expect(form.getByLabel('Электронная почта')).toHaveValue(
    'anna.mironova@example.com',
  );
  await form.getByLabel('Электронная почта').fill('alexey.sokolov@example.com');
  await form.getByLabel('Фамилия').fill('Несохранённый');
  const target = state.users.find((user) => user.userId === 124)!;
  target.lastName = 'Изменённый';
  target.updatedAt = '2026-11-14T00:00:00Z';
  await form.getByRole('button', { name: 'Сохранить' }).click();
  await expect(form.getByRole('alert')).toContainText(
    'Профиль изменён другим администратором',
  );
  await expect(form.getByLabel('Фамилия')).toHaveValue('Несохранённый');
  await expect(form.getByRole('button', { name: 'Сохранить' })).toBeDisabled();
  await form
    .getByRole('button', { name: 'Загрузить актуальные данные' })
    .click();
  await expect(form.getByLabel('Фамилия')).toHaveValue('Изменённый');
  await form.getByLabel('Фамилия').fill('Сохранённый');
  await form.getByRole('button', { name: 'Сохранить' }).click();
  await expect(form).toBeHidden();
  await expect(
    page.getByRole('heading', { name: 'Сохранённый Алексей Игоревич' }),
  ).toBeVisible();
});

test('required names and short MFA reasons do not send mutations; valid reset is attributed', async ({
  page,
}) => {
  await setup(page);
  let requests = 0;
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname.startsWith('/users')
    )
      requests++;
  });
  await page.goto('/users');
  await page.getByRole('button', { name: 'Создать сотрудника' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Фамилия').fill('Тестовая');
  await form.getByLabel('Имя').fill('Анна');
  await form.getByLabel('Электронная почта').fill('test@example.com');
  await form.getByRole('button', { name: 'Создать', exact: true }).click();
  expect(requests).toBe(0);
  await form.getByRole('button', { name: 'Отмена' }).click();
  await page.goto('/users/124');
  await page.getByRole('button', { name: 'Сбросить 2FA' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Причина действия').fill('abc');
  await dialog.getByRole('button', { name: 'Сбросить 2FA' }).click();
  await expect(dialog.getByRole('alert')).toContainText('не менее 8 символов');
  expect(requests).toBe(0);
  await dialog
    .getByLabel('Причина действия')
    .fill('Телефон утрачен сотрудником');
  await dialog.getByRole('button', { name: 'Сбросить 2FA' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('region', { name: 'Безопасность' }),
  ).toContainText('Требуется повторная настройка');
  await expect(page.getByRole('region', { name: 'Активность' })).toContainText(
    'Причина: Телефон утрачен сотрудником',
  );
});

test('temporary password disappears after closing, reload and history navigation', async ({
  page,
}) => {
  await setup(page);
  await page.goto('/users/124');
  await page.getByRole('button', { name: 'Сбросить пароль' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Сбросить пароль' })
    .click();
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText(
    'Temporary-password-shown-once',
  );
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByText('Temporary-password-shown-once')).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Соколов Алексей Игоревич' }),
  ).toBeVisible();
  await expect(page.getByText('Temporary-password-shown-once')).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      JSON.stringify({
        local: { ...localStorage },
        session: { ...sessionStorage },
        url: location.href,
      }),
    ),
  ).not.toContain('Temporary-password-shown-once');
});

for (const width of [390, 1280])
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`directory and profile work at ${width}px in ${colorScheme} theme`, async ({
      page,
    }) => {
      await setup(page);
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.goto('/users');
      await expect(
        page.getByRole('heading', { name: 'Сотрудники' }),
      ).toBeVisible();
      if (width === 390)
        await expect(
          page.getByText('2FA: Требуется настройка', { exact: true }),
        ).toBeVisible();
      await expect(
        page
          .getByRole('link', { name: 'Соколов Алексей Игоревич', exact: true })
          .filter({ visible: true }),
      ).toBeVisible();
      await page
        .getByRole('link', { name: 'Соколов Алексей Игоревич', exact: true })
        .filter({ visible: true })
        .click();
      await expect(page.getByRole('region', { name: 'Сеансы' })).toContainText(
        'Местоположение по IP приблизительное',
      );
      await expect(
        page.getByRole('link', { name: 'IP Geolocation by DB-IP' }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.getByRole('button', { name: 'Редактировать' }).click();
      await page.getByRole('dialog').getByLabel('Фамилия').fill('Отменённый');
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Отмена' })
        .click();
      await expect(
        page.getByRole('heading', { name: 'Соколов Алексей Игоревич' }),
      ).toBeVisible();
    });
  }
