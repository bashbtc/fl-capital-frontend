import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';

test.skip(
  !process.env.CAPTURE_ADMIN_STORIES,
  'Run npm run screenshots:admin:headed to capture review images.',
);

const api = 'http://localhost:3000';
const destination = resolve('../docs/assets/frontend-admin-users');
const admin = {
  userId: 1,
  email: 'reviewer@example.com',
  role: { roleId: 1, code: 'administrator', name: 'Administrator' },
  sessionUuid: 'demo-session',
  mfaEnrollmentRequired: false,
};

test('capture mock administrator stories in a visible browser', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await mkdir(destination, { recursive: true });
  await page.route(`${api}/auth/me`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ user: admin }),
    }),
  );
  async function capture(name: string, fullPage = true) {
    await page.screenshot({
      path: resolve(destination, name),
      fullPage,
      animations: 'disabled',
    });
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/users');
  await expect(page.getByRole('table')).toBeVisible();
  await expect(page.getByText('Страница 1 из 2 · 12 записей')).toBeVisible();
  await capture('01-users-list-desktop-light.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
  await expect(
    page.getByRole('button', { name: 'Открыть меню' }),
  ).toBeVisible();
  await capture('02-users-list-mobile-dark.png');
  await page.getByRole('button', { name: 'Открыть меню' }).click();
  await expect(page.getByRole('dialog', { name: 'Меню' })).toBeVisible();
  await capture('02b-mobile-menu-dark.png', false);
  await page.getByRole('button', { name: 'Закрыть меню' }).click();
  await page.goto('/users/demo-004');
  await expect(
    page.getByRole('region', { name: 'Безопасность' }),
  ).toContainText('Требуется повторная настройка');
  await capture('03b-user-detail-mobile-dark.png');
  await page.getByRole('button', { name: 'Включить светлую тему' }).click();
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.goto('/users/demo-001');
  await expect(
    page.getByRole('region', { name: 'Сеансы' }).getByRole('table'),
  ).toBeVisible();
  await capture('03-user-detail.png');

  await page.getByRole('button', { name: 'Редактировать' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await capture('04-user-edit.png', false);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Отмена' })
    .click();

  await page.getByRole('button', { name: 'Заблокировать' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await capture('05-user-block-confirm.png', false);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Отмена' })
    .click();

  await page.getByRole('region', { name: 'Сеансы' }).scrollIntoViewIfNeeded();
  await capture('06-user-sessions.png', false);
  await page
    .getByRole('region', { name: 'Активность' })
    .scrollIntoViewIfNeeded();
  await capture('06b-user-activity.png', false);

  await page.getByRole('button', { name: 'Сбросить 2FA' }).click();
  await page
    .getByRole('dialog')
    .getByLabel('Причина сброса')
    .fill('Потерян телефон');
  await capture('07-reset-2fa-confirm.png', false);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Сбросить 2FA' })
    .click();
  await expect(page.getByRole('region', { name: 'Сеансы' })).toContainText(
    'пока нет сеансов',
  );
  await capture('08-reset-2fa-success.png');

  await page.getByRole('button', { name: 'Войти как пользователь' }).click();
  await expect(
    page.getByRole('button', { name: 'Завершить просмотр' }),
  ).toBeVisible();
  await capture('09-impersonation-preview.png');
  await page.getByRole('button', { name: 'Завершить просмотр' }).click();

  await page.goto('/users');
  await page.getByRole('button', { name: 'Создать пользователя' }).click();
  const create = page.getByRole('dialog');
  await create.getByLabel('Имя').fill('Новый');
  await create.getByLabel('Фамилия').fill('Оператор');
  await create.getByLabel('Электронная почта').fill('new.operator@example.com');
  await create.getByRole('button', { name: 'Создать', exact: true }).click();
  await expect(
    create.getByRole('heading', { name: 'Временный пароль', exact: true }),
  ).toBeVisible();
  await expect(create.getByRole('status')).toContainText('Demo-');
  await capture('10-create-user-result.png', false);
  await create.getByRole('button', { name: 'Закрыть' }).click();

  await page.goto('/users/demo-001');
  await page.getByRole('button', { name: 'Сбросить пароль' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await capture('11-reset-password-confirm.png', false);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Сбросить пароль' })
    .click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('heading', { name: 'Новый временный пароль', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('status')).toContainText(
    'Demo-',
  );
  await capture('12-reset-password-result.png', false);
});
