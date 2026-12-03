import { randomBytes } from 'node:crypto';
import { apiOrigin as api, freshTotp } from './authentication';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import type {
  AuthenticationResponseDto,
  UserActivityPageResponseDto,
  UserProvisioningResponseDto,
} from '../src/shared/api/generated';

const origin = 'http://localhost:5174';

test('administrator impersonation records real start/action/end in both profiles and preserves the target login', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const runtimeErrors: string[] = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  const admin = JSON.parse(
    await readFile('.e2e-live/credentials.json', 'utf8'),
  ) as { email: string; password: string; secret: string; userId: number };
  await page.goto('/sign-in');
  await page.getByLabel('Электронная почта').fill(admin.email);
  await page.getByLabel('Пароль', { exact: true }).fill(admin.password);
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await page
    .getByLabel('Код подтверждения')
    .fill(await freshTotp(admin.secret));
  await page.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toBeVisible();
  const original: AuthenticationResponseDto = await (
    await page.request.get(`${api}/auth/me`)
  ).json();
  const email = `impersonation-${randomBytes(6).toString('hex')}@example.com`;
  const created = await page.request.post(`${api}/users`, {
    headers: { Origin: origin },
    data: {
      firstName: 'Алексей',
      middleName: 'Сергеевич',
      lastName: 'Соколов',
      email,
      roleCode: 'user',
    },
  });
  expect(created.status()).toBe(201);
  const provisioned: UserProvisioningResponseDto = await created.json();
  const userId = provisioned.user.userId;
  const password = `Real-${randomBytes(24).toString('base64url')}-Aa1!`;
  const target = await browser.newContext();
  try {
    expect(
      (
        await target.request.post(`${api}/auth/password/complete`, {
          headers: { Origin: origin },
          data: {
            email,
            temporaryPassword: provisioned.temporaryPassword,
            newPassword: password,
          },
        })
      ).status(),
    ).toBe(204);
    expect(
      (
        await target.request.post(`${api}/auth/sign-in`, {
          headers: { Origin: origin },
          data: { email, password },
        })
      ).status(),
    ).toBe(200);
    await page.goto(`/users/${userId}`);
    await page
      .getByRole('button', { name: 'Войти от имени пользователя' })
      .click();
    await expect(page.getByRole('dialog')).toContainText('до 15 минут');
    await expect(page.getByRole('dialog').getByRole('textbox')).toHaveCount(0);
    await capture('01-start-confirmation.png');
    await page
      .getByRole('button', { name: 'Начать работу', exact: true })
      .click();
    const banner = page.getByRole('status', {
      name: 'Работа от имени пользователя',
    });
    await expect(banner).toContainText(email);
    await expect(banner).toContainText(admin.email);
    await expect(
      page
        .getByRole('navigation', { name: 'Основная навигация' })
        .getByRole('link', { name: 'Сотрудники' }),
    ).toHaveCount(0);
    const active: AuthenticationResponseDto = await (
      await page.request.get(`${api}/auth/me`)
    ).json();
    expect(active.user.userId).toBe(userId);
    expect(active.user.sessionUuid).toBe(original.user.sessionUuid);
    const modeId = active.user.impersonation!.sessionUuid;
    await page.getByRole('button', { name: 'Показать мои сеансы' }).click();
    await expect(
      page.getByRole('region', { name: 'Мои сеансы' }),
    ).toContainText('Активных сеансов: 1');
    await capture('02-active-context-desktop.png');
    expect((await page.request.get(`${api}/users`)).status()).toBe(403);
    expect(
      (
        await page.request.post(`${api}/auth/sign-out-all`, {
          headers: { Origin: origin },
        })
      ).status(),
    ).toBe(403);
    await page.reload();
    await expect(banner).toContainText(email);
    await page
      .getByRole('button', { name: 'Вернуться в свой аккаунт' })
      .click();
    await expect(page).toHaveURL(new RegExp(`/users/${userId}$`));
    await expect(banner).toHaveCount(0);
    const targetActivity = page.getByRole('region', {
      name: 'Активность',
    });
    await expect(targetActivity).toContainText('Начало работы');
    await expect(targetActivity).toContainText('Просмотр сеансов пользователя');
    await expect(targetActivity).toContainText('Возврат в свой аккаунт');
    await expect(targetActivity).toContainText('Администратор');
    await targetActivity.scrollIntoViewIfNeeded();
    await capture('03-target-profile-activity.png');
    const targetHistory: UserActivityPageResponseDto = await (
      await page.request.get(`${api}/users/${userId}/activity?limit=100`)
    ).json();
    const actual = targetHistory.items.filter(
      (item) => item.impersonationSessionUuid === modeId,
    );
    expect(actual.map((item) => item.type).sort()).toEqual([
      'impersonation.ended',
      'impersonation.started',
      'session.listed',
    ]);
    expect(
      actual.every(
        (item) =>
          item.actorUserId === admin.userId &&
          item.effectiveUserId === userId &&
          item.actorSessionUuid === original.user.sessionUuid,
      ),
    ).toBe(true);
    await targetActivity
      .locator(`a[href="/users/${admin.userId}"]`)
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/users/${admin.userId}$`));
    await expect(
      page.getByRole('heading', {
        name: 'Administrator Browser Test',
        exact: true,
        level: 1,
      }),
    ).toBeVisible();
    const adminActivity = page.getByRole('region', {
      name: 'Активность',
    });
    await expect(adminActivity).toContainText('Просмотр сеансов пользователя');
    await expect(adminActivity).toContainText('Соколов Алексей Сергеевич');
    await adminActivity.scrollIntoViewIfNeeded();
    await capture('04-administrator-profile-activity.png');
    const adminHistory: UserActivityPageResponseDto = await (
      await page.request.get(`${api}/users/${admin.userId}/activity?limit=100`)
    ).json();
    expect(
      adminHistory.items
        .filter((item) => item.impersonationSessionUuid === modeId)
        .map((item) => item.id)
        .sort(),
    ).toEqual(actual.map((item) => item.id).sort());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.goto(`/users/${userId}`);
    await page
      .getByRole('button', { name: 'Войти от имени пользователя' })
      .click();
    await page
      .getByRole('button', { name: 'Начать работу', exact: true })
      .click();
    await expect(banner).toContainText(email);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await capture('05-active-context-mobile-dark.png');
    await page.getByRole('button', { name: 'Открыть меню' }).click();
    await page
      .getByRole('button', { name: 'Выйти', exact: true })
      .filter({ visible: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeVisible();
    const targetStillSignedIn = await target.request.get(`${api}/auth/me`);
    expect(targetStillSignedIn.status()).toBe(200);
    expect((await targetStillSignedIn.json()).user.userId).toBe(userId);
    expect((await page.request.get(`${api}/auth/me`)).status()).toBe(401);
    expect(runtimeErrors).toEqual([]);
  } finally {
    await target.close();
  }

  async function capture(name: string) {
    if (process.env.CAPTURE_IMPERSONATION_STORIES !== '1') return;
    const destination = resolve('../docs/assets/frontend-impersonation');
    await mkdir(destination, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: resolve(destination, name),
      animations: 'disabled',
    });
  }
});
