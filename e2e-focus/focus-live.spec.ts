import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { signInAdministrator, apiOrigin } from '../e2e/authentication';
import type {
  CustomerDetailResponseDto,
  CustomerReviewResponseDto,
} from '../src/shared/api/generated';

test('real company check compares the registry, records responses and supports manual KYC', async ({
  page,
}) => {
  await signInAdministrator(page);
  const created = await page.request.post(apiOrigin + '/customers', {
    headers: { origin: 'http://localhost:5174' },
    data: {
      customerType: 'company',
      companyName: 'ООО Тестовая карточка',
      shortName: 'Тестовая карточка',
      inn: '6663003127',
      ogrn: '1026605606620',
      kpp: '000000000',
      legalAddress: 'Тестовый адрес',
      registrationPlace: 'Екатеринбург',
      email: 'focus-browser@example.com',
      phone: '+79001234567',
      telegram: '@focus_browsertest',
    },
  });
  expect(created.status()).toBe(201);
  const card = (await created.json()) as CustomerDetailResponseDto;
  await page.goto('/clients/' + card.customerId);
  const panel = page.locator('#customer-company-checks');
  const review = page.locator('#customer-checks');
  await panel.getByRole('button', { name: 'Запустить проверку' }).click();
  await expect(panel.getByText('Проверка принята.')).toBeVisible();
  await expect(panel.getByText('Отчёт готов', { exact: true })).toBeVisible({
    timeout: 180_000,
  });
  await panel.getByRole('button', { name: 'Раскрыть отчёт' }).click();
  const table = panel.getByRole('table');
  await expect(table.getByRole('row', { name: /ИНН/u })).toContainText(
    'Совпадает',
  );
  await expect(
    table.getByRole('row', { name: /Полное название/u }),
  ).toContainText('Отличается');
  await expect(
    panel.getByText(/не считаются подтверждёнными бенефициарами/u),
  ).toBeVisible();
  if (process.env.FOCUS_SCREENSHOT_DIR) {
    const directory = resolve(process.env.FOCUS_SCREENSHOT_DIR);
    await mkdir(directory, { recursive: true });
    const screenshot = panel.getByRole('region', {
      name: 'Реквизиты и статус',
    });
    await screenshot.screenshot({
      path: resolve(directory, '01-company-comparison.png'),
      mask: [screenshot.locator('dl')],
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      table.getByRole('columnheader', { name: 'Сравнение' }),
    ).toHaveCount(1);
    await screenshot.screenshot({
      path: resolve(directory, '02-company-comparison-mobile.png'),
      mask: [screenshot.locator('dl')],
    });
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  await panel
    .getByRole('button', { name: 'История запросов', exact: true })
    .click();
  await expect(panel.getByText(/HTTP 200/u)).toHaveCount(4);
  await panel
    .getByRole('button', { name: 'Раскрыть исходный ответ' })
    .first()
    .click();
  await expect(panel.locator('pre')).toBeVisible();
  await panel
    .getByRole('button', { name: 'Скрыть ответ', exact: true })
    .click();
  await expect(panel.locator('pre')).toHaveCount(0);
  await panel
    .getByRole('button', { name: 'Использовать как основание КУС' })
    .click();
  await expect(review.getByText(/Основание · Контур.Фокус/u)).toBeVisible();
  await review
    .getByLabel('Основание и подтверждение проверки')
    .fill('Ручное решение после сверки с реестром.');
  await review.getByRole('combobox', { name: 'Решение', exact: true }).click();
  await page.getByRole('option', { name: 'Пройдена', exact: true }).click();
  const saved = page.waitForResponse(
    (response) =>
      response.url() ===
        apiOrigin + '/customers/' + card.customerId + '/reviews' &&
      response.request().method() === 'POST',
  );
  await review.getByRole('button', { name: 'Сохранить итоговый KYC' }).click();
  const decision = await saved;
  expect(decision.status()).toBe(201);
  const body = (await decision.json()) as CustomerReviewResponseDto;
  expect(body.sourceCompanyCheckId).toEqual(expect.any(Number));
  await page.reload();
  await expect(panel.getByText('Отчёт готов', { exact: true })).toBeVisible();
  await expect(panel.getByRole('table')).toHaveCount(0);
  await review.getByText(/История ручных решений/u).click();
  await expect(
    review.getByText('Контур.Фокус · проверка №' + body.sourceCompanyCheckId),
  ).toBeVisible();
});
