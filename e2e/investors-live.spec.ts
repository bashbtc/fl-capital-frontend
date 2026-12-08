import { test, expect, type Page, type Locator } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { apiOrigin, signInAdministrator } from './authentication';
import type {
  CustomerDetailResponseDto,
  InvestorSummaryDto,
  InvestorTestDetailDto,
} from '../src/shared/api/generated';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const capture = process.env.CAPTURE_INVESTOR_STORIES === '1';
async function screenshot(panel: Locator, name: string) {
  if (!capture) return;
  const directory = resolve('../docs/assets/customer-investor-print-layout');
  await mkdir(directory, { recursive: true });
  await panel.page().evaluate(() => document.fonts.ready);
  await panel.screenshot({
    path: resolve(directory, name),
    animations: 'disabled',
  });
}
async function api<T>(
  page: Page,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const response = await page.request.fetch(apiOrigin + path, {
    method,
    headers: { Origin: 'http://localhost:5174' },
    ...(body === undefined ? {} : { data: body }),
  });
  expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
  return response.json() as Promise<T>;
}
test('real investor workflow prints six templates, persists manual qualification, retries freely and preserves evidence', async ({
  page,
  browser,
}, testInfo) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await signInAdministrator(page);
  const customer = await api<CustomerDetailResponseDto>(
    page,
    'POST',
    '/customers',
    {
      customerType: 'individual',
      firstName: 'Иван',
      middleName: 'Иванович',
      lastName: 'Проверяемый',
      email: `investor-${randomUUID()}@example.com`,
      phone: '+79001234567',
      telegram: '@investor_browser_test',
      inn: '123456789012',
    },
  );
  const person = customer.persons[0]!;
  await api(
    page,
    'PUT',
    `/customers/${customer.customerId}/persons/${person.customerPersonId}/identity-document`,
    {
      version: person.version,
      documentTypeId: 1,
      birthDate: '1990-01-02',
      citizenship: 'Россия',
      address: 'Синтетический адрес, дом 5',
      series: '4500',
      number: '123456',
      issuedAt: '2010-01-02',
      issuedBy: 'Тестовый орган',
      issuingCountry: 'Россия',
    },
  );
  await page.goto(`/clients/${customer.customerId}`);
  const panel = page.locator('#customer-investor');
  await expect(
    panel.getByRole('heading', { name: 'Статус инвестора', exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText('Тестирование ещё не проводилось.'),
  ).toBeVisible();
  await expect(panel.getByText('0 ₽', { exact: true })).toBeVisible();
  const sections = page.getByRole('navigation', { name: 'Разделы карточки' });
  const investorShortcut = sections.getByRole('link', {
    name: /^Статус инвестора/u,
  });
  await expect(investorShortcut).toContainText('Не квал');
  await expect(
    page
      .locator('aside')
      .getByRole('link', { name: 'Сотрудники', exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator('aside')
      .getByRole('link', { name: 'Инструкции', exact: true }),
  ).toHaveCount(0);
  expect(
    await page.locator('#customer-checks').evaluate((element) => {
      const investor = document.getElementById('customer-investor');
      return (
        !!investor &&
        !!(
          element.compareDocumentPosition(investor) &
          Node.DOCUMENT_POSITION_FOLLOWING
        )
      );
    }),
  ).toBe(true);
  await screenshot(sections, '10-investor-shortcut.png');
  await screenshot(page.locator('aside'), '12-employees-navigation.png');
  await screenshot(panel, '01-default-status.png');
  await panel
    .getByRole('button', { name: 'Новая попытка', exact: true })
    .dblclick();
  await expect(
    panel.getByRole('heading', { name: 'Попытка № 1', exact: true }),
  ).toBeVisible();
  const forms = [
    'Заявление на тестирование',
    'Тест',
    'Решение по результатам тестирования',
    'Уведомление о рисках',
    'Уведомление о последствиях признания квалифицированным инвестором',
    'Уведомление об оценке результатов тестирования',
  ];
  await expect(
    panel.getByText('Ежегодное информационное сообщение', { exact: true }),
  ).toHaveCount(0);
  await panel
    .getByRole('button', { name: `Сформировать: ${forms[0]}`, exact: true })
    .click();
  const application = page.frameLocator(
    `iframe[title="Печатная форма: ${forms[0]}"]`,
  );
  const applicationBody = await application.locator('body').innerHTML();
  await panel.getByRole('button', { name: 'Закрыть предпросмотр' }).click();
  const packageFrameTitle = 'Печатная форма: Пакет документов инвестора';
  // Count calls to native print without opening a modal in headed runs.
  await page.evaluate((title) => {
    document.addEventListener(
      'load',
      (event) => {
        const target = event.target;
        if (
          target instanceof HTMLIFrameElement &&
          target.title === title &&
          target.contentWindow
        ) {
          target.contentWindow.print = () => {
            target.dataset.printCalls = String(
              Number(target.dataset.printCalls ?? 0) + 1,
            );
          };
        }
      },
      true,
    );
  }, packageFrameTitle);
  await panel
    .getByRole('button', { name: 'Печать всего пакета', exact: true })
    .click();
  const packageIframe = panel.locator(`iframe[title="${packageFrameTitle}"]`);
  await expect(packageIframe).toHaveAttribute('data-print-calls', '1');
  const sectionsInPackage = page
    .frameLocator(`iframe[title="${packageFrameTitle}"]`)
    .locator('body > section.investor-print-document');
  await expect(sectionsInPackage).toHaveCount(forms.length);
  expect(await sectionsInPackage.first().innerHTML()).toBe(applicationBody);
  await expect(sectionsInPackage.nth(1).locator('.question')).toHaveCount(8);
  await expect(sectionsInPackage.nth(3)).toContainText(/рисках/i);
  await expect(sectionsInPackage.nth(5)).toContainText(
    /оценке результатов тестирования/i,
  );
  await page.emulateMedia({ media: 'print' });
  expect(
    await sectionsInPackage
      .nth(1)
      .evaluate((element) => getComputedStyle(element).breakBefore),
  ).toBe('page');
  await page.emulateMedia({ media: null });
  await panel
    .getByRole('button', { name: 'Печать пакета ещё раз', exact: true })
    .click();
  await expect(packageIframe).toHaveAttribute('data-print-calls', '2');
  if (process.env.E2E_HEADLESS === '1') {
    const html = await page
      .frameLocator(`iframe[title="${packageFrameTitle}"]`)
      .locator('html')
      .evaluate((element) => element.outerHTML);
    const printPage = await browser.newPage();
    try {
      await printPage.setContent(`<!doctype html>${html}`);
      const pdf = await printPage.pdf({
        path: testInfo.outputPath('investor-print-package.pdf'),
        preferCSSPageSize: true,
      });
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(1000);
    } finally {
      await printPage.context().close();
    }
  }
  await panel.getByRole('button', { name: 'Закрыть предпросмотр' }).click();
  let firstHtml = '';
  for (const label of forms) {
    await panel
      .getByRole('button', { name: `Открыть: ${label}`, exact: true })
      .click();
    const frame = page.frameLocator(`iframe[title="Печатная форма: ${label}"]`);
    await expect(frame.locator('body')).toContainText(
      'Проверяемый Иван Иванович',
    );
    await expect(frame.locator('body')).not.toContainText('INV-');
    if (label !== 'Тест')
      await expect(frame.locator('section.summary')).toHaveCount(0);
    if (label === 'Тест') {
      await expect(frame.locator('section.summary')).toContainText(
        '123456789012',
      );
      for (const hidden of [
        'Клиент №',
        'Адрес:',
        'Email:',
        'Документ №',
        'Сотрудник:',
      ])
        await expect(frame.locator('section.summary')).not.toContainText(
          hidden,
        );
      await expect(frame.locator('.question')).toHaveCount(8);
      await expect(frame.locator('.answer')).toHaveCount(8);
      expect(await frame.locator('input').count()).toBe(0);
      firstHtml = await frame.locator('html').innerHTML();
      await screenshot(panel, '03-questionnaire-preview.png');
    }
    if (label === 'Заявление на тестирование')
      await screenshot(panel, '02-application-preview.png');
    if (label === 'Решение по результатам тестирования') {
      await expect(frame.locator('body')).toContainText('_____ из 8');
      await expect(frame.locator('body')).toContainText(
        '№ _________ от «___» ____________ 20___ г.',
      );
      await screenshot(panel, '04-decision-preview.png');
    }
    await panel.getByRole('button', { name: 'Закрыть предпросмотр' }).click();
    await expect(panel.locator('iframe')).toHaveCount(0);
  }
  await panel
    .getByRole('button', { name: 'Открыть: Тест', exact: true })
    .click();
  expect(
    await page
      .frameLocator('iframe[title="Печатная форма: Тест"]')
      .locator('html')
      .innerHTML(),
  ).toBe(firstHtml);
  await panel.getByRole('button', { name: 'Закрыть предпросмотр' }).click();
  await expect(
    panel.getByRole('button', { name: 'Сохранить решение', exact: true }),
  ).toBeDisabled();
  await expect(
    panel.getByText('Прикрепите подписанный скан, чтобы сохранить решение.', {
      exact: true,
    }),
  ).toBeVisible();
  expect(
    (
      await api<InvestorSummaryDto>(
        page,
        'GET',
        `/customers/${customer.customerId}/investor`,
      )
    ).isQualified,
  ).toBe(false);
  await panel.getByLabel('Подписанный скан', { exact: true }).setInputFiles({
    name: 'signed-test-attempt-1.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await panel
    .getByRole('button', { name: 'Загрузить скан', exact: true })
    .click();
  await expect(
    panel.getByText('signed-test-attempt-1.png', { exact: true }),
  ).toBeVisible();
  await panel
    .getByRole('checkbox', { name: 'Квалифицированный инвестор', exact: true })
    .check();
  await panel.getByLabel('Дата присвоения статуса').fill('01.12.2026');
  await panel
    .getByRole('button', { name: 'Сохранить решение', exact: true })
    .click();
  await expect(
    panel.getByRole('status').filter({ hasText: 'Решение сохранено' }),
  ).toBeVisible();
  let summary = await api<InvestorSummaryDto>(
    page,
    'GET',
    `/customers/${customer.customerId}/investor`,
  );
  expect(summary.isQualified).toBe(true);
  expect(summary.qualifiedOn).toBe('2026-12-01');
  expect(summary.assignedBy?.fullName).toBeTruthy();
  expect(summary.assignedAt).toBeTruthy();
  const firstAttemptId = summary.sourceAttemptId!;
  await page.reload();
  await expect(
    panel.getByRole('button', { name: 'Изменить статус', exact: true }),
  ).toBeVisible();
  await expect(
    panel.getByText('signed-test-attempt-1.png', { exact: true }),
  ).toBeVisible();
  await expect(investorShortcut).toContainText('Квал');
  await expect(investorShortcut).not.toContainText('Не квал');
  await screenshot(sections, '11-qualified-shortcut.png');
  await screenshot(panel, '05-qualified-status-and-evidence.png');
  const downloadPromise = page.waitForEvent('download');
  await panel
    .getByRole('button', { name: 'Скачать скан', exact: true })
    .click();
  const download = await downloadPromise;
  const downloadedPath = await download.path();
  expect(downloadedPath).not.toBeNull();
  expect(await readFile(downloadedPath!)).toEqual(png);
  expect(download.suggestedFilename()).toBe('signed-test-attempt-1.png');
  await panel
    .getByRole('button', { name: 'Новая попытка', exact: true })
    .click();
  await expect(
    panel.getByRole('heading', { name: 'Попытка № 2', exact: true }),
  ).toBeVisible();
  expect(
    (
      await api<InvestorSummaryDto>(
        page,
        'GET',
        `/customers/${customer.customerId}/investor`,
      )
    ).isQualified,
  ).toBe(true);
  await expect(
    panel.getByRole('checkbox', {
      name: 'Квалифицированный инвестор',
      exact: true,
    }),
  ).toBeChecked();
  await panel.getByLabel('Подписанный скан', { exact: true }).setInputFiles({
    name: 'signed-test-attempt-2.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await panel
    .getByRole('button', { name: 'Загрузить скан', exact: true })
    .click();
  await expect(
    panel.getByText('signed-test-attempt-2.png', { exact: true }),
  ).toBeVisible();
  await panel
    .getByRole('checkbox', { name: 'Квалифицированный инвестор', exact: true })
    .uncheck();
  await panel
    .getByRole('button', { name: 'Сохранить решение', exact: true })
    .click();
  await expect(
    panel.getByRole('status').filter({ hasText: 'Решение сохранено' }),
  ).toBeVisible();
  summary = await api<InvestorSummaryDto>(
    page,
    'GET',
    `/customers/${customer.customerId}/investor`,
  );
  expect(summary.isQualified).toBe(false);
  expect(summary.qualifiedOn).toBeNull();
  expect(
    (
      await api<InvestorTestDetailDto>(
        page,
        'GET',
        `/customers/${customer.customerId}/investor/tests/${firstAttemptId}`,
      )
    ).decisionIsQualified,
  ).toBe(true);
  await expect(investorShortcut).toContainText('Не квал');
  await screenshot(panel, '06-unqualified-and-attempt-history.png');
  await panel
    .getByRole('button', { name: 'Изменить статус', exact: true })
    .click();
  await panel
    .getByRole('checkbox', { name: 'Квалифицированный инвестор', exact: true })
    .check();
  await panel.getByLabel('Дата присвоения статуса').fill('02.12.2026');
  await panel
    .getByRole('button', { name: 'Сохранить статус', exact: true })
    .click();
  await expect(
    panel.getByRole('status').filter({ hasText: 'Решение сохранено' }),
  ).toBeVisible();
  summary = await api<InvestorSummaryDto>(
    page,
    'GET',
    `/customers/${customer.customerId}/investor`,
  );
  expect(summary.isQualified).toBe(true);
  expect(
    (
      await api<InvestorTestDetailDto>(
        page,
        'GET',
        `/customers/${customer.customerId}/investor/tests/${summary.sourceAttemptId}`,
      )
    ).decisionIsQualified,
  ).toBe(false);
  await expect(investorShortcut).toContainText('Квал');
  await expect(investorShortcut).not.toContainText('Не квал');
  await screenshot(panel, '07-manual-status-correction.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await screenshot(panel, '08-mobile-status-and-history.png');
  for (const label of forms) {
    expect(
      await panel
        .getByText(label, { exact: true })
        .evaluate((element) => element.scrollWidth <= element.clientWidth),
      label,
    ).toBe(true);
  }

  expect(
    await panel.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByText('История изменений', { exact: true }).click();
  const history = page.getByRole('region', {
    name: 'История изменений',
    exact: true,
  });
  await expect(
    history.getByText('Изменён статус инвестора', { exact: true }).first(),
  ).toBeVisible();
  await screenshot(history, '09-audit-history.png');
  if (capture && process.env.E2E_HEADLESS === '1') {
    const tests = await api<{ items: InvestorTestDetailDto[] }>(
      page,
      'GET',
      `/customers/${customer.customerId}/investor/tests`,
    );
    const first = tests.items.find((item) => item.attemptNumber === 1)!;
    const detail = await api<InvestorTestDetailDto>(
      page,
      'GET',
      `/customers/${customer.customerId}/investor/tests/${first.attemptId}`,
    );
    expect(detail.documents).toHaveLength(forms.length);
    const printContext = await browser.newContext();
    try {
      const printPage = await printContext.newPage();
      for (const form of detail.documents) {
        const { html } = await api<{ html: string }>(
          page,
          'POST',
          `/customers/${customer.customerId}/investor/documents/${form.documentId}/preview`,
        );
        await printPage.setContent(html);
        const bytes = await printPage.pdf({
          path: testInfo.outputPath(`printed-${form.kind}.pdf`),
          format: 'A4',
          preferCSSPageSize: true,
          printBackground: true,
        });
        expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
        expect(bytes.length).toBeGreaterThan(1000);
      }
    } finally {
      await printContext.close();
    }
  }
});
