import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { apiOrigin as api, freshTotp, totp } from './authentication';
import type { UserActivityPageResponseDto } from '../src/shared/api/generated';

async function credentials(page: Page, email: string, password: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Электронная почта').fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
}

test('real account lifecycle uses generated passwords, PostgreSQL, MFA, sessions, and audit', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const admin = JSON.parse(
    await readFile('.e2e-live/credentials.json', 'utf8'),
  ) as { email: string; password: string; secret: string; userId: number };
  await credentials(page, admin.email, admin.password);
  await page
    .getByLabel('Код подтверждения')
    .fill(await freshTotp(admin.secret));
  await page.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toBeVisible();

  await page.goto('/users');
  await page.getByRole('button', { name: 'Создать сотрудника' }).click();
  const email = `employee-${randomBytes(6).toString('hex')}@example.com`;
  const form = page.getByRole('dialog');
  await form.getByLabel('Фамилия').fill('Проверяемый');
  await form.getByLabel('Имя').fill('Иван');
  await form.getByLabel('Отчество').fill('Иванович');
  await form.getByLabel('Электронная почта').fill(admin.email);
  let createRequests = 0;
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url() === `${api}/users`)
      createRequests++;
  });
  for (const [label, value] of [
    ['Фамилия', 'Проверяемый'],
    ['Имя', 'Иван'],
    ['Отчество', 'Иванович'],
  ]) {
    const input = form.getByLabel(label!);
    await input.fill('');
    await form.getByRole('button', { name: 'Создать', exact: true }).click();
    expect(
      await input.evaluate(
        (element: HTMLInputElement) => element.validity.valueMissing,
      ),
    ).toBe(true);
    expect(createRequests).toBe(0);
    await input.fill(value!);
  }
  await form.getByRole('button', { name: 'Создать', exact: true }).click();
  await expect(form.getByRole('alert')).toContainText(
    'Эта электронная почта уже используется',
  );
  await form.getByLabel('Электронная почта').fill(email);
  await form.getByRole('button', { name: 'Создать', exact: true }).click();
  const temporaryPassword = (await form
    .getByRole('status')
    .textContent())!.trim();
  expect(/^[A-Za-z0-9_-]{24}$/.test(temporaryPassword)).toBe(true);
  await form.getByRole('link', { name: 'Открыть профиль' }).click();
  await expect(page).toHaveURL(/\/users\/\d+$/);
  const userId = page.url().split('/').at(-1)!;
  const profileHeading = page.getByRole('heading', {
    name: 'Проверяемый Иван Иванович',
    exact: true,
  });
  await expect(profileHeading).toBeVisible();
  await expect(
    profileHeading.locator('..').getByText(`ID: ${userId}`, { exact: true }),
  ).toBeVisible();
  const initialTimeline = await (
    await page.request.get(`${api}/users/${userId}/activity`)
  ).json();
  expect(initialTimeline.items).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        source: 'audit',
        type: 'user.created',
        payloadVersion: 1,
        actorKind: 'user',
        actorId: String(admin.userId),
        actorUserId: admin.userId,
        effectiveUserId: admin.userId,
        resourceType: 'user',
        resourceId: userId,
        impersonationSessionUuid: null,
        details: { role: 'user' },
      }),
    ]),
  );
  expect(JSON.stringify(initialTimeline).includes(temporaryPassword)).toBe(
    false,
  );

  const editedEmail = `edited-${randomBytes(6).toString('hex')}@example.com`;
  for (const edited of [true, false]) {
    await page.getByRole('button', { name: 'Редактировать' }).click();
    const editor = page.getByRole('dialog');
    await editor
      .getByLabel('Фамилия')
      .fill(edited ? 'Редактор' : 'Проверяемый');
    await editor.getByLabel('Имя').fill(edited ? 'Пётр' : 'Иван');
    await editor.getByLabel('Отчество').fill(edited ? 'Петрович' : 'Иванович');
    await editor
      .getByLabel('Электронная почта')
      .fill(edited ? editedEmail : email);
    await editor.getByRole('combobox', { name: 'Роль', exact: true }).click();
    await page
      .getByRole('option', {
        name: edited ? 'Администратор' : 'Оператор',
        exact: true,
      })
      .click();
    if (edited) {
      // Remove only the real access credential: saving must rotate the retained refresh cookie.
      await page.context().clearCookies({ name: 'flcapital_access' });
      const refreshed = page.waitForResponse(
        (response) =>
          response.url() === `${api}/auth/refresh` &&
          response.request().method() === 'POST',
      );
      await editor.getByRole('button', { name: 'Сохранить' }).click();
      expect((await refreshed).status()).toBe(200);
    } else {
      await editor.getByRole('button', { name: 'Сохранить' }).click();
    }
    await expect(editor).toBeHidden();
    const profile = await (
      await page.request.get(`${api}/users/${userId}`)
    ).json();
    expect(profile).toMatchObject({
      firstName: edited ? 'Пётр' : 'Иван',
      lastName: edited ? 'Редактор' : 'Проверяемый',
      middleName: edited ? 'Петрович' : 'Иванович',
      email: edited ? editedEmail : email,
      role: edited ? 'administrator' : 'user',
    });
    await expect(
      page.getByRole('region', { name: 'Активность' }),
    ).toContainText(
      edited ? 'Новая роль: Администратор' : 'Новая роль: Оператор',
    );
    await page.goto('/users');
    const fullName = edited
      ? 'Редактор Пётр Петрович'
      : 'Проверяемый Иван Иванович';
    await page
      .getByRole('link', { name: fullName, exact: true })
      .filter({ visible: true })
      .click();
    await expect(
      page.getByRole('region', { name: 'Профиль', exact: true }),
    ).toContainText(edited ? editedEmail : email);
  }

  for (let index = 0; index < 8; index++) {
    const response = await page.request.post(`${api}/users`, {
      headers: { Origin: 'http://localhost:5174' },
      data: {
        firstName: 'Тест',
        middleName: 'Тестович',
        lastName: `Яковлев${index}`,
        email: `directory-${index}-${randomBytes(4).toString('hex')}@example.com`,
        roleCode: 'user',
      },
    });
    expect(response.status()).toBe(201);
  }
  await page.goto('/users');
  const directory = page.getByRole('region', { name: 'Список сотрудников' });
  await directory
    .getByRole('navigation', { name: 'Страницы сотрудников' })
    .filter({ visible: true })
    .getByRole('button', { name: 'Следующая страница' })
    .click();
  await expect(directory).toContainText('Страница 2 из 2');
  await directory
    .getByRole('navigation', { name: 'Страницы сотрудников' })
    .filter({ visible: true })
    .getByRole('button', { name: 'Предыдущая страница' })
    .click();
  await page
    .getByLabel('Поиск по имени, фамилии, отчеству или почте')
    .fill('Проверяемый');
  await page.getByRole('combobox', { name: 'Роль', exact: true }).click();
  await page.getByRole('option', { name: 'Операторы', exact: true }).click();
  await page.getByRole('combobox', { name: 'Статус', exact: true }).click();
  await page.getByRole('option', { name: 'Активные', exact: true }).click();
  await page
    .getByRole('button', { name: 'Сортировать: Последний вход' })
    .click();
  // Wait for the sorted directory render, including links carrying its return
  // state; the URL can update before React commits that navigation.
  await expect(
    page.getByRole('columnheader').filter({
      has: page.getByRole('button', { name: 'Сортировать: Последний вход' }),
    }),
  ).toHaveAttribute('aria-sort', 'descending');
  await expect(
    page.getByRole('table').getByText(`ID: ${userId}`, { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.get('q'))
    .toBe('Проверяемый');
  const listUrl = page.url();
  await page
    .getByRole('link', { name: 'Проверяемый Иван Иванович', exact: true })
    .filter({ visible: true })
    .click();
  await page.getByRole('link', { name: 'Все сотрудники', exact: true }).click();
  await expect(page).toHaveURL(listUrl);
  await page
    .getByRole('link', { name: 'Проверяемый Иван Иванович', exact: true })
    .filter({ visible: true })
    .click();

  await page.getByRole('button', { name: 'Редактировать' }).click();
  await page.getByRole('dialog').getByLabel('Фамилия').fill('Несохранённый');
  const current = await (
    await page.request.get(`${api}/users/${userId}`)
  ).json();
  const concurrent = await page.request.patch(`${api}/users/${userId}`, {
    headers: { Origin: 'http://localhost:5174' },
    data: {
      firstName: current.firstName,
      middleName: current.middleName,
      lastName: 'Обновлённый',
      email: current.email,
      roleCode: current.role,
      expectedUpdatedAt: current.updatedAt,
    },
  });
  expect(concurrent.status()).toBe(200);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Сохранить' })
    .click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Профиль изменён другим администратором',
  );
  await page
    .getByRole('button', { name: 'Загрузить актуальные данные' })
    .click();
  await expect(page.getByRole('dialog').getByLabel('Фамилия')).toHaveValue(
    'Обновлённый',
  );
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Отмена' })
    .click();

  const context = await browser.newContext({
    baseURL: 'http://localhost:5174',
  });
  const employee = await context.newPage();
  try {
    await credentials(employee, email, temporaryPassword);
    await expect(
      employee.getByRole('heading', { name: 'Сменить временный пароль' }),
    ).toBeVisible();
    const password = randomBytes(24).toString('base64url');
    await employee.getByLabel('Временный пароль').fill(temporaryPassword);
    await employee.getByLabel('Новый пароль', { exact: true }).fill(password);
    await employee.getByLabel('Повторите новый пароль').fill(password);
    await employee.getByRole('button', { name: 'Сменить пароль' }).click();
    await expect(
      employee.getByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeVisible();
    await credentials(employee, email, password);
    await expect(
      employee.getByRole('heading', { name: 'Настройте двухфакторную защиту' }),
    ).toBeVisible();
    await employee
      .getByRole('button', { name: 'Показать ключ для ручного ввода' })
      .click();
    const secret = (await employee
      .locator('#manual-setup-key code')
      .textContent())!.trim();
    const confirmedStep = Math.floor(Date.now() / 30_000);
    await employee
      .getByLabel('Код из приложения')
      .fill(totp(secret, confirmedStep));
    await employee.getByRole('button', { name: 'Подтвердить код' }).click();
    await expect(
      employee.getByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeVisible();
    // Replay prevention is real: wait for a fresh TOTP step instead of altering the DB.
    await expect
      .poll(() => Math.floor(Date.now() / 30_000), {
        timeout: 35_000,
        intervals: [500],
      })
      .toBeGreaterThan(confirmedStep);
    await credentials(employee, email, password);
    await employee.getByLabel('Код подтверждения').fill(totp(secret));
    await employee
      .getByRole('button', { name: 'Подтвердить', exact: true })
      .click();
    await expect(
      employee.getByRole('heading', { name: 'Добро пожаловать' }),
    ).toBeVisible();
    expect((await context.request.get(`${api}/auth/me`)).status()).toBe(200);
    expect((await context.request.get(`${api}/users`)).status()).toBe(403);
    await employee.goto('/users');
    await expect(
      employee.getByRole('heading', { name: 'Нет доступа' }),
    ).toBeVisible();
    await employee.goto('/');

    await page.reload();
    await page.getByRole('button', { name: 'Сбросить пароль' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Сбросить пароль' })
      .click();
    const replacement = (await page
      .getByRole('dialog')
      .getByRole('status')
      .textContent())!.trim();
    expect(
      /^[A-Za-z0-9_-]{24}$/.test(replacement) &&
        replacement !== temporaryPassword,
    ).toBe(true);
    await page.getByRole('button', { name: 'Готово' }).click();
    expect(
      await page.evaluate(
        (value) => document.body.textContent?.includes(value) ?? false,
        replacement,
      ),
    ).toBe(false);
    expect(
      await page.evaluate(
        (value) =>
          JSON.stringify({
            local: { ...localStorage },
            session: { ...sessionStorage },
            url: location.href,
          }).includes(value),
        replacement,
      ),
    ).toBe(false);
    expect((await context.request.get(`${api}/auth/me`)).status()).toBe(401);
    const changedPassword = randomBytes(24).toString('base64url');
    const temporarySignIn = await context.request.post(`${api}/auth/sign-in`, {
      headers: { Origin: 'http://localhost:5174' },
      data: { email, password: replacement },
    });
    expect(temporarySignIn.status()).toBe(409);
    expect((await temporarySignIn.json()).errorCode).toBe(
      'password_change_required',
    );
    const completed = await context.request.post(
      `${api}/auth/password/complete`,
      {
        headers: { Origin: 'http://localhost:5174' },
        data: {
          email,
          temporaryPassword: replacement,
          newPassword: changedPassword,
        },
      },
    );
    expect(completed.status()).toBe(204);
    const rejected = await context.request.post(
      `${api}/auth/password/complete`,
      {
        headers: { Origin: 'http://localhost:5174' },
        data: {
          email,
          temporaryPassword: replacement,
          newPassword: randomBytes(24).toString('base64url'),
        },
      },
    );
    expect(rejected.status()).toBeGreaterThanOrEqual(400);

    await page.getByRole('button', { name: 'Сбросить 2FA' }).click();
    let resetRequests = 0;
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        request.url().endsWith(`/users/${userId}/reset-mfa`)
      )
        resetRequests++;
    });
    await page.getByRole('dialog').getByLabel('Причина действия').fill('abc');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Сбросить 2FA' })
      .click();
    await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
      'не менее 8 символов',
    );
    expect(resetRequests).toBe(0);
    await page
      .getByRole('dialog')
      .getByLabel('Причина действия')
      .fill('Телефон утрачен: проверка реального API');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Сбросить 2FA' })
      .click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(
      page.getByRole('region', { name: 'Активность' }),
    ).toContainText('Причина: Телефон утрачен: проверка реального API');
    const enrollment = await context.request.post(`${api}/auth/sign-in`, {
      headers: { Origin: 'http://localhost:5174' },
      data: { email, password: changedPassword },
    });
    expect(enrollment.status()).toBe(200);
    expect((await enrollment.json()).user.mfaEnrollmentRequired).toBe(true);
    await employee.goto('/');
    await expect(
      employee.getByRole('heading', { name: 'Настройте двухфакторную защиту' }),
    ).toBeVisible();

    // Create enough real login events to cross the activity API page boundary.
    for (let batch = 0; batch < 6; batch++) {
      const responses = await Promise.all(
        Array.from({ length: 4 }, () =>
          context.request.post(`${api}/auth/sign-in`, {
            headers: { Origin: 'http://localhost:5174' },
            data: { email, password: changedPassword },
          }),
        ),
      );
      expect(responses.every((response) => response.status() === 200)).toBe(
        true,
      );
    }
    await page.reload();
    const sessionRegion = page.getByRole('region', {
      name: 'Сеансы',
      exact: true,
    });
    await expect(
      sessionRegion
        .getByRole('navigation', { name: 'Страницы сеансов' })
        .filter({ visible: true }),
    ).toBeVisible();
    await sessionRegion
      .getByRole('navigation', { name: 'Страницы сеансов' })
      .filter({ visible: true })
      .getByRole('button', { name: 'Следующая страница' })
      .click();
    await expect(sessionRegion).toContainText('Страница 2');
    const activityRegion = page.getByRole('region', {
      name: 'Активность',
      exact: true,
    });
    const beforeCount = await activityRegion.getByRole('listitem').count();
    await activityRegion
      .getByRole('button', { name: 'Загрузить ещё события' })
      .click();
    await expect
      .poll(() => activityRegion.getByRole('listitem').count())
      .toBeGreaterThan(beforeCount);

    const sessionsBefore = await (
      await page.request.get(
        `${api}/users/${userId}/sessions?page=1&pageSize=100&state=active`,
      )
    ).json();
    const selected = sessionsBefore.items[0].id;
    await sessionRegion
      .getByRole('navigation', { name: 'Страницы сеансов' })
      .filter({ visible: true })
      .getByRole('button', { name: 'Страница 1', exact: true })
      .click();
    await sessionRegion
      .getByRole('button', { name: 'Завершить', exact: true })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toContainText('Сеанс');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Завершить сеанс', exact: true })
      .click();
    await expect(page.getByRole('dialog')).toBeHidden();
    const sessionsAfter = await (
      await page.request.get(
        `${api}/users/${userId}/sessions?page=1&pageSize=100&state=active`,
      )
    ).json();
    expect(sessionsAfter.total).toBe(sessionsBefore.total - 1);
    expect(
      sessionsAfter.items.some((item: { id: string }) => item.id === selected),
    ).toBe(false);
    expect(
      (
        await context.request.post(`${api}/auth/sign-in`, {
          headers: { Origin: 'http://localhost:5174' },
          data: { email, password: changedPassword },
        })
      ).status(),
    ).toBe(200);
    const preBlockCookies = (await context.cookies(api))
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join('; ');
    await page.reload();

    await page
      .getByRole('region', { name: 'Профиль', exact: true })
      .getByRole('button', { name: 'Заблокировать' })
      .click();
    await page
      .getByRole('dialog')
      .getByLabel('Причина действия')
      .fill('Доступ временно приостановлен');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Заблокировать' })
      .click();
    await expect(page.getByRole('dialog')).toBeHidden();
    expect((await context.request.get(`${api}/auth/me`)).status()).toBe(401);
    expect(
      (
        await context.request.post(`${api}/auth/sign-in`, {
          headers: { Origin: 'http://localhost:5174' },
          data: { email, password: changedPassword },
        })
      ).status(),
    ).toBe(401);
    await expect(
      page.getByRole('region', { name: 'Активность' }),
    ).toContainText(`ID: ${userId}`);
    await page
      .getByRole('region', { name: 'Профиль', exact: true })
      .getByRole('button', { name: 'Разблокировать' })
      .click();
    await page
      .getByRole('dialog')
      .getByLabel('Причина действия')
      .fill('Доступ повторно согласован');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Разблокировать' })
      .click();
    await expect(page.getByRole('dialog')).toBeHidden();
    expect(
      (
        await page.request.get(`${api}/auth/me`, {
          headers: { Cookie: preBlockCookies },
        })
      ).status(),
    ).toBe(401);
    expect(
      (
        await context.request.post(`${api}/auth/sign-in`, {
          headers: { Origin: 'http://localhost:5174' },
          data: { email, password: changedPassword },
        })
      ).status(),
    ).toBe(200);
    await context.clearCookies();
    await employee.goto('/users');
    await expect(
      employee.getByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeVisible();
    for (const width of [390, 1280])
      for (const dark of [false, true]) {
        await page.setViewportSize({ width, height: 900 });
        const toggle = page.getByRole('button', {
          name: dark ? 'Включить тёмную тему' : 'Включить светлую тему',
        });
        if (await toggle.isVisible()) await toggle.click();
        await page.goto('/users');
        await expect(
          page.getByRole('heading', { name: 'Сотрудники' }),
        ).toBeVisible();
        if (width === 390)
          await expect(
            page.getByText('2FA: Требуется настройка', { exact: true }).first(),
          ).toBeVisible();
        await page.getByRole('button', { name: 'Создать сотрудника' }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Отмена' })
          .click();
        await page
          .getByRole('link', { name: 'Обновлённый Иван Иванович', exact: true })
          .filter({ visible: true })
          .click();
        await expect(
          page.getByRole('region', { name: 'Сеансы', exact: true }),
        ).toContainText('Местоположение по IP приблизительное');
        await page.getByRole('button', { name: 'Редактировать' }).click();
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Отмена' })
          .click();
        for (const name of [
          'Сбросить пароль',
          'Сбросить 2FA',
          'Заблокировать',
        ]) {
          await page.getByRole('button', { name, exact: true }).click();
          const bounds = await page.getByRole('dialog').boundingBox();
          expect(
            Boolean(
              bounds && bounds.x >= 0 && bounds.x + bounds.width <= width,
            ),
          ).toBe(true);
          await page
            .getByRole('dialog')
            .getByRole('button', { name: 'Отмена' })
            .click();
        }
        const revoke = page
          .getByRole('region', { name: 'Сеансы', exact: true })
          .getByRole('button', {
            name: width === 390 ? 'Завершить сеанс' : 'Завершить',
            exact: true,
          })
          .filter({ visible: true })
          .first();
        await revoke.click();
        await expect(page.getByRole('dialog')).toContainText('Сеанс');
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Отмена' })
          .click();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      }
    // Every account action above must have a real, attributable global-journal fact.
    const auditFacts: UserActivityPageResponseDto['items'] = [];
    let cursor: string | null = null;
    for (let index = 0; index < 10; index++) {
      const response = await page.request.get(
        `${api}/users/${userId}/activity?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
      );
      expect(response.status()).toBe(200);
      const history: UserActivityPageResponseDto = await response.json();
      auditFacts.push(
        ...history.items.filter(
          (item: { source: string }) => item.source === 'audit',
        ),
      );
      cursor = history.nextCursor;
      if (!cursor) break;
    }
    expect(cursor).toBeNull();
    expect([...new Set(auditFacts.map((item) => item.type))].sort()).toEqual([
      'user.blocked',
      'user.created',
      'user.mfa_reset',
      'user.password_reset',
      'user.profile_updated',
      'user.role_changed',
      'user.session_revoked',
      'user.unblocked',
    ]);
    expect(
      auditFacts.every(
        (item) =>
          item.actorUserId === admin.userId &&
          item.effectiveUserId === admin.userId &&
          item.resourceId === userId,
      ),
    ).toBe(true);
    await page
      .locator('aside')
      .getByRole('button', { name: 'Выйти', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeVisible();
    expect(
      (await page.context().cookies(api)).some((cookie) =>
        cookie.name.startsWith('flcapital_'),
      ),
    ).toBe(false);
    await page.goto('/users');
    await expect(
      page.getByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeVisible();
  } finally {
    // Browser contexts isolate real account cookies between acceptance runs.
    await context.close();
  }
});
