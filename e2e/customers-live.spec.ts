import { test, expect, type Page, type Locator } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { apiOrigin as api, freshTotp } from './authentication';
import type {
  CustomerDetailResponseDto,
  CustomerConsentResponseDto,
  DocumentFileResponseDto,
} from '../src/shared/api/generated';

const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);
const screenshotDirectory = resolve('../docs/assets/frontend-customers-live');
async function chooseSelect(page: Page, trigger: Locator, label: string) {
  await trigger.click();
  await page.getByRole('option', { name: label, exact: true }).click();
}

function customerField(page: Page, label: string) {
  return label === 'Телефон'
    ? page.getByRole('textbox', { name: /^Телефон/u })
    : page.getByLabel(label, { exact: false });
}

async function screenshot(page: Page, name: string, fullPage = false) {
  if (process.env.CAPTURE_CUSTOMERS_STORIES === '1') {
    await mkdir(screenshotDirectory, { recursive: true });
    await page.screenshot({
      path: resolve(screenshotDirectory, name),
      fullPage,
    });
  }
}
async function login(page: Page) {
  const admin = JSON.parse(
    await readFile('.e2e-live/credentials.json', 'utf8'),
  ) as { email: string; password: string; secret: string };
  // Wait for the shared administrator's next unused code before interacting
  // with the form, rather than parking a partially completed login for 30s.
  const code = await freshTotp(admin.secret);
  await page.goto('/sign-in');
  await page.getByLabel('Электронная почта').fill(admin.email);
  await page.getByLabel('Пароль', { exact: true }).fill(admin.password);
  const challenge = page.waitForResponse(
    (response) =>
      response.url() === `${api}/auth/sign-in` &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  const response = await challenge;
  expect(response.status()).toBe(401);
  expect((await response.json()).errorCode).toBe('mfa_required');
  await page.getByLabel('Код подтверждения').fill(code);
  await page.getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Добро пожаловать' }),
  ).toBeVisible();
}
function zipOriginal(
  filename = 'company-original.txt',
  content = Buffer.from('Synthetic company charter original'),
): Buffer {
  const name = Buffer.from(filename),
    crc = crc32(content),
    local = Buffer.alloc(30),
    central = Buffer.alloc(46),
    end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(content.length, 18);
  local.writeUInt32LE(content.length, 22);
  local.writeUInt16LE(name.length, 26);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(content.length, 20);
  central.writeUInt32LE(content.length, 24);
  central.writeUInt16LE(name.length, 28);
  const payload = Buffer.concat([local, name, content]),
    directory = Buffer.concat([central, name]);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(payload.length, 16);
  return Buffer.concat([payload, directory, end]);
}

test('real customer lifecycle persists identity, reviews, wallets, notes, stored consent and immutable snapshots', async ({
  page,
}) => {
  test.setTimeout(240000);
  await login(page);
  await page.goto('/clients');
  await expect(
    page.getByRole('heading', { name: 'Клиенты', exact: true }),
  ).toBeVisible();
  const typeFilter = page.getByRole('combobox', { name: 'Тип клиента' });
  await chooseSelect(page, typeFilter, 'Организация');
  await expect(page).toHaveURL(/type=company/);
  await expect(typeFilter).toHaveText('Организация');
  await expect(page.getByRole('listbox')).toBeHidden();
  await typeFilter.press('Space');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Home');
  await expect(
    page.getByRole('option', { name: 'Все типы', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).not.toHaveURL(/type=company/);
  await page.getByRole('link', { name: 'Создать клиента' }).click();
  await expect(page).toHaveURL(/\/clients\/new$/);
  await expect(
    page.getByRole('heading', { name: 'Создать клиента', exact: true }),
  ).toBeVisible();
  const customerType = page.getByRole('combobox', { name: 'Тип клиента' });
  await chooseSelect(page, customerType, 'ИП');
  await expect(page.getByLabel('ОГРНИП', { exact: false })).toBeVisible();
  await chooseSelect(page, customerType, 'Самозанятый');
  await expect(page.getByLabel('Отчество', { exact: false })).toBeVisible();
  await customerType.focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('listbox')).toBeVisible();
  await expect(
    page.getByRole('option', { name: 'Самозанятый', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('End');
  await expect(
    page.getByRole('option', { name: 'Организация', exact: true }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(customerType).toContainText('Организация');
  await expect(
    page.getByLabel('Полное наименование', { exact: false }),
  ).toBeVisible();
  await customerType.click();
  await expect(page.getByRole('listbox')).toBeVisible();
  await screenshot(page, '09-customer-type-dropdown.png');
  await page
    .getByRole('option', { name: 'Физическое лицо', exact: true })
    .click();
  await expect(customerType).toHaveAttribute('data-slot', 'select-trigger');
  // Radix keeps a hidden native control for browser form integration.
  await expect(page.locator('select')).toHaveAttribute('aria-hidden', 'true');

  let mutations = 0;
  page.on('request', (request) => {
    if (request.url() === `${api}/customers` && request.method() === 'POST')
      mutations++;
  });
  await page
    .getByRole('button', { name: 'Сохранить клиента', exact: true })
    .click();
  await expect(
    page.getByLabel('Фамилия', { exact: false }),
  ).toHaveAccessibleDescription('Заполните поле «Фамилия».');
  for (const [label, value] of [
    ['Фамилия', 'Проверяемый'],
    ['Имя', 'Иван'],
    ['Отчество', 'Иванович'],
    ['Telegram', '@customer_browser'],
    ['ИНН', '123abc'],
    ['Телефон', '-------'],
    ['Электронная почта', 'not-an-email'],
  ])
    await customerField(page, label!).fill(value!);
  await page
    .getByRole('button', { name: 'Сохранить клиента', exact: true })
    .click();
  for (const label of ['ИНН', 'Телефон', 'Электронная почта'])
    await expect(customerField(page, label)).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  await expect(page.getByLabel('ИНН', { exact: false })).toBeFocused();
  await expect(
    page.getByRole('textbox', { name: /^Телефон/u }),
  ).toHaveAccessibleDescription(/номер телефона.*кодом страны/);
  await expect(
    page.getByLabel('Электронная почта', { exact: false }),
  ).toHaveAccessibleDescription(/Введите корректный адрес/);
  expect(mutations).toBe(0);
  await screenshot(page, '10-customer-validation.png', true);
  const invalid = await page.request.post(`${api}/customers`, {
    headers: { Origin: 'http://localhost:5174' },
    data: {
      customerType: 'individual',
      firstName: 'Иван',
      middleName: 'Иванович',
      lastName: 'Тестовый',
      email: 'not-an-email',
      phone: '-------',
      telegram: '@test_customer',
      inn: '123abc',
    },
  });
  expect(invalid.status()).toBe(400);
  expect(await invalid.json()).toMatchObject({
    errorCode: 'validation_failed',
    issues: expect.arrayContaining([
      { field: 'email', code: 'invalid_email' },
      { field: 'phone', code: 'invalid_format' },
      { field: 'inn', code: 'invalid_format' },
    ]),
  });

  const email = `customer-browser-${randomBytes(5).toString('hex')}@example.com`;
  for (const [label, value] of [
    ['Фамилия', 'Проверяемый'],
    ['Имя', 'Иван'],
    ['Отчество', 'Иванович'],
    ['ИНН', '123456789012'],
    ['Телефон', '+79001234567'],
    ['Электронная почта', email],
    ['Telegram', '@customer_browser'],
  ])
    await customerField(page, label).fill(value);
  const reservedEmail = `reserved-${randomBytes(5).toString('hex')}@example.com`;
  const reserved = await page.request.post(`${api}/customers`, {
    headers: { Origin: 'http://localhost:5174' },
    data: {
      customerType: 'individual',
      firstName: 'Иван',
      middleName: 'Иванович',
      lastName: 'Резервный',
      email: reservedEmail,
      phone: '+79001234567',
      telegram: '@reserved_customer',
      inn: '123456789012',
    },
  });
  expect(reserved.status()).toBe(201);
  const emailInput = page.getByLabel('Электронная почта', { exact: false });
  await emailInput.fill(reservedEmail);
  await page
    .getByRole('button', { name: 'Сохранить клиента', exact: true })
    .click();
  await expect(emailInput).toHaveAttribute('aria-invalid', 'true');
  await expect(emailInput).toHaveAccessibleDescription(/уже используется/);
  await expect(emailInput).toBeFocused();
  await expect(emailInput).toHaveValue(reservedEmail);
  await emailInput.fill(email);

  const createdResponse = page.waitForResponse(
    (response) =>
      response.url() === `${api}/customers` &&
      response.request().method() === 'POST',
  );
  await page
    .getByRole('button', { name: 'Сохранить клиента', exact: true })
    .click();
  const created = (await (
    await createdResponse
  ).json()) as CustomerDetailResponseDto;
  await expect(
    page.getByRole('heading', {
      name: 'Проверяемый Иван Иванович',
      exact: true,
    }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText(email, { exact: true })).toBeVisible();
  await screenshot(page, '02-customer-detail.png');
  const id = created.customerId,
    personId = created.persons[0].customerPersonId;
  await page
    .getByRole('button', { name: 'Внести документ', exact: true })
    .click();
  const identity = page.getByRole('region', {
    name: 'Удостоверяющий документ',
  });
  for (const [label, value] of [
    ['Дата рождения', '29.02.1992'],
    ['Адрес', 'Синтетический адрес'],
    ['Номер документа', 'TEST-PASSPORT-123'],
    ['Дата выдачи', '01.01.2020'],
    ['Кем выдан', 'Проверочный орган'],
  ])
    await identity.getByLabel(label, { exact: false }).fill(value);
  const citizenship = identity.getByRole('combobox', {
    name: 'Гражданство',
    exact: true,
  });
  await citizenship.click();
  await expect(page.getByRole('option').first()).toHaveText('Россия');
  await expect(page.getByRole('option').first()).toHaveAttribute(
    'aria-selected',
    'false',
  );
  await page.getByRole('option', { name: 'Казахстан', exact: true }).click();
  await chooseSelect(
    page,
    identity.getByRole('combobox', { name: 'Страна выдачи', exact: true }),
    'Казахстан',
  );
  await identity
    .getByRole('button', { name: 'Сохранить документ', exact: true })
    .click();
  await expect(identity.getByText(/Номер: •••• 23/)).toBeVisible();
  const cardResponse = await page.request.get(`${api}/customers/${id}`);
  const raw = await cardResponse.text();
  expect(raw).not.toContain('TEST-PASSPORT-123');
  expect(raw).not.toContain('encryptedDetails');
  await identity.getByRole('button', { name: 'Показать реквизиты' }).click();
  await expect(
    identity.getByText('TEST-PASSPORT-123', { exact: true }),
  ).toBeVisible();
  await identity.scrollIntoViewIfNeeded();
  await screenshot(page, '03-identity-audited-reveal.png');
  await identity.getByRole('button', { name: 'Скрыть реквизиты' }).click();
  await expect(
    page.getByText('TEST-PASSPORT-123', { exact: true }),
  ).not.toBeVisible();
  await expect(page.locator('#customer-beorg')).toHaveCount(1);
  await expect(page.locator('#customer-checks')).toHaveCount(1);
  const reviews = page.getByRole('region', {
    name: 'Итоговый KYC и ручные решения',
  });
  const expiry = `15.12.${new Date().getUTCFullYear() + 1}`;
  for (const kind of ['identity_document', 'kyc']) {
    await chooseSelect(
      page,
      reviews.getByRole('combobox', { name: 'Вид проверки' }),
      kind === 'kyc' ? 'KYC' : 'Удостоверяющий документ',
    );
    await chooseSelect(
      page,
      reviews.getByRole('combobox', { name: 'Решение' }),
      'Пройдена',
    );
    await reviews
      .getByLabel('Основание и подтверждение проверки')
      .fill(`Оригинал проверен администратором: ${kind}`);
    if (kind === 'kyc')
      await reviews.getByLabel('Решение действует до').fill(expiry);
    const response = page.waitForResponse(
      (item) =>
        item.url() === `${api}/customers/${id}/reviews` &&
        item.request().method() === 'POST',
    );
    await reviews
      .getByRole('button', {
        name:
          kind === 'kyc'
            ? 'Сохранить итоговый KYC'
            : 'Сохранить решение проверки',
      })
      .click();
    expect((await response).ok()).toBe(true);
    await expect(
      reviews.getByLabel('Основание и подтверждение проверки'),
    ).toHaveValue('');
  }
  await page.reload();
  const expiryText = `Решение действует до ${expiry}`;
  await expect(
    reviews.getByText(expiryText, { exact: true }).filter({ visible: true }),
  ).toHaveCount(1);
  const reviewHistory = reviews.locator('details');
  await reviewHistory
    .getByText('История ручных решений (2)', { exact: true })
    .click();
  await expect(
    reviewHistory.getByText(expiryText, { exact: true }),
  ).toBeVisible();
  await expect(
    reviewHistory.getByText('Срок действия решения не указан.'),
  ).toBeVisible();
  const wallets = page.getByRole('region', { name: 'Кошельки клиента' });
  await chooseSelect(
    page,
    wallets.getByRole('combobox', { name: 'Сеть кошелька' }),
    'ERC20',
  );
  await wallets
    .getByLabel('Адрес кошелька')
    .fill('0xAb00000000000000000000000000000000000001');
  await wallets.getByLabel('Название кошелька').fill('Основной кошелёк');
  await wallets
    .getByRole('button', { name: 'Добавить кошелёк', exact: true })
    .click();
  await expect(
    wallets.getByRole('button', { name: 'Удалить кошелёк' }),
  ).toBeVisible();
  await wallets.scrollIntoViewIfNeeded();
  await screenshot(page, '14-wallets-add-delete.png');
  const notes = page.getByRole('region', { name: 'Комментарии сотрудников' });
  await notes.getByLabel('Новый комментарий').fill('Предпочитает визиты утром');
  await notes
    .getByRole('button', { name: 'Добавить комментарий', exact: true })
    .click();
  await expect(
    notes.getByText('Предпочитает визиты утром', { exact: true }),
  ).toBeVisible();
  const questionnaire = page.getByRole('region', { name: 'Анкета клиента' });
  await questionnaire
    .getByLabel('Деятельность клиента')
    .fill('Тестовая деятельность');
  await questionnaire.getByRole('button', { name: 'Сохранить анкету' }).click();
  await expect(questionnaire.getByRole('status')).toHaveText(
    'Анкета сохранена',
  );
  await questionnaire.getByLabel('Цель покупки').fill('Сбережения');
  await expect(questionnaire.getByRole('status')).toHaveCount(0);
  await questionnaire.getByRole('button', { name: 'Сохранить анкету' }).click();
  await expect(questionnaire.getByRole('status')).toHaveText(
    'Анкета сохранена',
  );
  await questionnaire.scrollIntoViewIfNeeded();
  await screenshot(page, '11-questionnaire-saved.png');
  const noteAuthor = notes.getByRole('link', {
    name: 'Administrator Browser Test',
  });
  await expect(noteAuthor).toHaveAttribute('href', /\/users\/\d+$/);
  await expect(notes.getByText(/Сотрудник ID/)).toHaveCount(0);
  await notes.scrollIntoViewIfNeeded();
  await screenshot(page, '12-comment-author-profile-link.png');
  await expect(
    page.getByRole('region', { name: 'История изменений' }),
  ).toHaveCount(0);
  await page
    .locator('summary')
    .filter({ hasText: 'История изменений' })
    .click();
  const history = page.getByRole('region', { name: 'История изменений' });
  await expect(
    history.getByText(/Изменённые поля:.*Деятельность клиента/),
  ).toBeVisible();
  const questionnaireEvent = history
    .locator('article')
    .filter({ hasText: 'Изменённые поля: Деятельность клиента' })
    .first();
  await questionnaireEvent
    .getByRole('button', { name: 'Раскрыть изменения' })
    .click();
  await expect(
    questionnaireEvent.getByText('Тестовая деятельность', { exact: true }),
  ).toBeVisible();
  await questionnaireEvent.scrollIntoViewIfNeeded();
  await screenshot(page, '13-protected-history-revealed.png');
  await questionnaireEvent
    .getByRole('button', { name: 'Скрыть изменения' })
    .click();
  await expect(
    questionnaireEvent.getByText('Тестовая деятельность', { exact: true }),
  ).toHaveCount(0);
  const consents = page.getByRole('region', {
    name: 'Согласие на обработку данных',
    exact: true,
  });
  await consents
    .getByRole('button', { name: 'Сформировать согласие', exact: true })
    .click();
  await consents
    .getByRole('button', { name: 'Предпросмотр согласия' })
    .first()
    .click();
  const preview = page.frameLocator('iframe[title="Печатная форма согласия"]');
  await expect(
    preview.getByText('TEST-PASSPORT-123', { exact: false }),
  ).toBeVisible();
  await expect(
    preview.getByText('6. Заверения:', { exact: false }),
  ).toBeVisible();
  await expect(
    preview.getByText('ИНН клиента: 123456789012', { exact: true }),
  ).toBeVisible();
  await expect(preview.locator('body')).not.toContainText('ВРЕМЕННЫЙ');
  await consents.scrollIntoViewIfNeeded();
  await screenshot(page, '04-consent-contract-preview.png');
  await consents.getByRole('button', { name: 'Закрыть предпросмотр' }).click();
  const documents = consents.getByRole('article', {
    name: 'Подписанное согласие',
  });
  await documents.locator('input[type=file]').setInputFiles({
    name: 'signed-consent.png',
    mimeType: 'image/png',
    buffer: png,
  });
  const uploadedResponse = page.waitForResponse(
    (response) =>
      response.url() === `${api}/customers/${id}/documents` &&
      response.request().method() === 'POST',
  );
  await documents
    .getByRole('button', { name: 'Загрузить подписанное согласие' })
    .click();
  const uploaded = (await (
    await uploadedResponse
  ).json()) as DocumentFileResponseDto;
  expect(uploaded.state).toBe('available');
  await expect(documents.getByText('Доступен', { exact: true })).toBeVisible();
  await consents
    .getByRole('button', { name: 'Прикрепить подписанный экземпляр' })
    .click();
  await expect(
    consents
      .locator('strong')
      .filter({ hasText: /^Подписанный файл прикреплён$/u }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'Комментарии сотрудников' })
      .getByText('Предпочитает визиты утром', { exact: true }),
  ).toBeVisible();
  const body = (await (
    await page.request.get(`${api}/customers/${id}`)
  ).json()) as CustomerDetailResponseDto;
  expect(body.wallets).toHaveLength(1);
  expect(body.consents[0].placeholder).toBe(false);
  expect(body.consents[0].signedFileId).toBe(uploaded.documentFileId);
  const readiness = await (
    await page.request.get(
      `${api}/customers/${id}/readiness?representativeId=${personId}`,
    )
  ).json();
  expect(readiness.ready).toBe(true);
  expect(readiness.missingSteps).toEqual([]);
  const deletedWallet = page.waitForResponse(
    (response) =>
      response.request().method() === 'DELETE' &&
      response.url() ===
        `${api}/customers/${id}/wallets/${body.wallets[0].customerWalletId}`,
  );
  await wallets.getByRole('button', { name: 'Удалить кошелёк' }).click();
  expect((await deletedWallet).status()).toBe(204);
  await expect(
    wallets.getByRole('button', { name: 'Удалить кошелёк' }),
  ).toHaveCount(0);
  const withoutWallet = await (
    await page.request.get(
      `${api}/customers/${id}/readiness?representativeId=${personId}`,
    )
  ).json();
  expect(withoutWallet.missingSteps).toEqual(['wallet']);

  const audit = await (
    await page.request.get(`${api}/customers/${id}/activity?limit=100`)
  ).json();
  expect(
    audit.items.some(
      (event: { action: string }) => event.action === 'customer.pii_viewed',
    ),
  ).toBe(true);
  expect(JSON.stringify(audit)).not.toContain('TEST-PASSPORT-123');
  const originals = await page.request.post(
    `${api}/customers/${id}/documents/${uploaded.documentFileId}/download`,
    { headers: { Origin: 'http://localhost:5174' } },
  );
  expect(originals.ok()).toBe(true);
  expect(await originals.body()).toEqual(png);
  const consent = body.consents[0] as CustomerConsentResponseDto;
  const before = await (
    await page.request.post(
      `${api}/customers/${id}/consents/${consent.customerConsentId}/preview`,
      { headers: { Origin: 'http://localhost:5174' } },
    )
  ).text();
  expect(before).toContain('<strong>ИНН клиента:</strong> 123456789012');
  const updated = await page.request.patch(`${api}/customers/${id}`, {
    headers: { Origin: 'http://localhost:5174' },
    data: {
      version: body.version,
      middleName: 'Петрович',
      inn: '123456789013',
    },
  });
  expect(updated.ok()).toBe(true);
  const after = await (
    await page.request.post(
      `${api}/customers/${id}/consents/${consent.customerConsentId}/preview`,
      { headers: { Origin: 'http://localhost:5174' } },
    )
  ).text();
  expect(after).toBe(before);
  await page.goto('/clients');
  const search = page.getByRole('textbox', { name: 'Поиск клиентов' });
  await search.fill(email);
  await expect(
    page.getByRole('link', { name: 'Проверяемый Иван Петрович', exact: true }),
  ).toBeVisible();
  await expect(search).toBeFocused();
  await screenshot(page, '01-customers-list.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await screenshot(page, '07-customers-mobile.png');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test('real phone input distinguishes Russia and Kazakhstan and validates their numbering plans', async ({
  page,
}) => {
  test.setTimeout(180000);
  await login(page);
  await page.goto('/clients/new');
  await expect(
    page.getByRole('heading', { name: 'Новый клиент', exact: true }),
  ).toBeVisible();
  const phoneCountry = page.getByRole('combobox', {
    name: 'Страна телефонного номера',
    exact: true,
  });
  await expect(phoneCountry).toHaveText('Россия +7');
  await phoneCountry.click();
  await page
    .getByRole('combobox', { name: 'Поиск: Страна телефонного номера' })
    .fill('+7');
  await expect(
    page.getByRole('option', { name: 'Россия +7', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('option', { name: 'Казахстан +7', exact: true }),
  ).toBeVisible();
  await screenshot(page, '17-phone-countries-dropdown.png');
  await page.getByRole('option', { name: 'Казахстан +7', exact: true }).click();
  const email = `phone-browser-${randomBytes(5).toString('hex')}@example.com`;
  for (const [label, value] of [
    ['Фамилия', 'Проверяемый'],
    ['Имя', 'Иван'],
    ['Отчество', 'Иванович'],
    ['ИНН', '123456789012'],
    ['Электронная почта', email],
    ['Telegram', '@phone_browser'],
  ])
    await customerField(page, label).fill(value);
  const phone = page.getByRole('textbox', { name: /^Телефон/u });
  await phone.fill('9991234567');
  await page.getByRole('button', { name: 'Сохранить клиента' }).click();
  await expect(phone).toHaveAttribute('aria-invalid', 'true');
  await expect(phone).toHaveAccessibleDescription(
    /Номер относится к стране «Россия»/,
  );
  await expect(phone).toBeFocused();
  await screenshot(page, '16-phone-country-validation.png');
  await phone.fill('+711111111111111');
  await page.getByRole('button', { name: 'Сохранить клиента' }).click();
  await expect(phone).toHaveAttribute('aria-invalid', 'true');
  await phone.fill('771123456');
  await page.getByRole('button', { name: 'Сохранить клиента' }).click();
  await expect(phone).toHaveAccessibleDescription(/короткий|длину/);
  await phone.fill('7711234567');
  const saved = page.waitForResponse(
    (item) =>
      item.url() === `${api}/customers` && item.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Сохранить клиента' }).click();
  const creation = await saved;
  expect(creation.ok()).toBe(true);
  expect(creation.request().postDataJSON()).toMatchObject({
    phone: '+77711234567',
    phoneCountry: 'KZ',
  });
  const customer = (await creation.json()) as CustomerDetailResponseDto;
  expect(customer.phone).toBe('+77711234567');
  expect(customer).not.toHaveProperty('phoneCountry');
  await expect(page).toHaveURL(`/clients/${customer.customerId}`);
  const rejected = await page.request.patch(
    `${api}/customers/${customer.customerId}`,
    {
      headers: { Origin: 'http://localhost:5174' },
      data: {
        version: customer.version,
        phone: '+77711234567',
        phoneCountry: 'RU',
      },
    },
  );
  expect(rejected.status()).toBe(400);
  expect(await rejected.json()).toMatchObject({
    errorCode: 'validation_failed',
    issues: [{ field: 'phone', code: 'invalid_format' }],
  });
  await page.goto(`/clients/${customer.customerId}/edit`);
  await expect(
    page.getByRole('combobox', {
      name: 'Страна телефонного номера',
      exact: true,
    }),
  ).toHaveText('Казахстан +7');
  await page
    .getByLabel('Электронная почта', { exact: false })
    .fill(`updated-${email}`);
  const patched = page.waitForResponse(
    (item) =>
      item.url() === `${api}/customers/${customer.customerId}` &&
      item.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Сохранить клиента' }).click();
  const patch = await patched;
  expect(patch.ok()).toBe(true);
  expect(patch.request().postDataJSON()).not.toHaveProperty('phone');
  expect((await patch.json()).phone).toBe('+77711234567');
});

test('real country selectors, Russian dates and specimen validation persist through the API and file storage', async ({
  page,
}) => {
  test.setTimeout(180000);
  await login(page);
  const response = await page.request.post(`${api}/customers`, {
    headers: { Origin: 'http://localhost:5174' },
    data: {
      customerType: 'individual',
      email: `country-${randomBytes(6).toString('hex')}@example.com`,
      phone: '+375 (29) 123-45-67',
      telegram: '@country_browser',
      inn: '123456789012',
      firstName: 'Анна',
      middleName: 'Ивановна',
      lastName: 'Проверяемая',
    },
  });
  expect(response.ok()).toBe(true);
  const customer = (await response.json()) as CustomerDetailResponseDto;
  expect(customer.phone).toBe('+375291234567');
  await page.goto(`/clients/${customer.customerId}`);
  await expect(
    page.getByRole('region', { name: 'История изменений' }),
  ).toHaveCount(0);
  const identity = page.getByRole('region', {
    name: 'Удостоверяющий документ',
  });
  await identity.getByRole('button', { name: 'Внести документ' }).click();
  await chooseSelect(
    page,
    identity.getByRole('combobox', { name: 'Тип документа', exact: true }),
    'Удостоверение личности',
  );
  for (const [label, search, result] of [
    ['Гражданство', 'BY', 'Беларусь'],
    ['Страна выдачи', 'KZ', 'Казахстан'],
  ]) {
    await identity.getByRole('combobox', { name: label, exact: true }).click();
    await page.getByRole('combobox', { name: `Поиск: ${label}` }).fill(search);
    await page
      .getByRole('combobox', { name: `Поиск: ${label}` })
      .press('Enter');
    await expect(
      identity.getByRole('combobox', { name: label, exact: true }),
    ).toHaveText(result);
  }
  await chooseSelect(
    page,
    identity.getByRole('combobox', { name: 'Образец документа', exact: true }),
    'Казахстан — удостоверение личности',
  );
  for (const [label, value] of [
    ['Дата рождения', '29.02.1991'],
    ['Адрес', 'Синтетический адрес'],
    ['Номер документа', '1234'],
    ['Дата выдачи', '01.01.2020'],
    ['Кем выдан', 'Проверочный орган'],
    ['Срок действия до', '01.01.2099'],
  ])
    await identity.getByLabel(label, { exact: false }).fill(value);
  await identity.getByRole('button', { name: 'Сохранить документ' }).click();
  await expect(identity.getByRole('alert')).toContainText(
    'Такой даты не существует.',
  );
  await expect(identity.getByRole('alert')).toContainText(
    'Номер документа: 9 цифр. Не ИИН.',
  );
  await expect(
    identity.getByLabel('Дата рождения', { exact: false }),
  ).toBeFocused();
  await screenshot(page, '14-country-document-validation.png');
  await identity
    .getByLabel('Дата рождения', { exact: false })
    .fill('29.02.1992');
  await identity
    .getByLabel('Номер документа', { exact: false })
    .fill('012345678');
  await identity.getByRole('button', { name: 'Сохранить документ' }).click();
  await expect(identity.getByText(/Номер: •••• 78/)).toBeVisible();
  await page.reload();
  await identity.getByRole('button', { name: 'Изменить документ' }).click();
  await expect(
    identity.getByLabel('Дата рождения', { exact: false }),
  ).toHaveValue('29.02.1992');
  await expect(
    identity.getByLabel('Номер документа', { exact: false }),
  ).toHaveValue('012345678');
  await expect(
    identity.getByRole('combobox', { name: 'Гражданство', exact: true }),
  ).toHaveText('Беларусь');
  await expect(
    identity.getByRole('combobox', { name: 'Страна выдачи', exact: true }),
  ).toHaveText('Казахстан');
  await identity.getByRole('button', { name: 'Скрыть реквизиты' }).click();
  const files = page.getByRole('article', {
    name: 'Скан удостоверяющего документа',
  });
  await expect(files.getByText('Нет файла', { exact: true })).toBeVisible();
  await files.locator('input[type=file]').setInputFiles({
    name: 'identity-synthetic.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await files
    .getByRole('button', { name: 'Загрузить удостоверяющий документ' })
    .click();
  await expect(files.getByText('Файл загружен', { exact: true })).toBeVisible();
  const stored = (await (
    await page.request.get(`${api}/customers/${customer.customerId}`)
  ).json()) as CustomerDetailResponseDto;
  expect(stored.documents[0]).toMatchObject({
    kind: 'identity',
    customerPersonId: customer.persons[0].customerPersonId,
    state: 'available',
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await files.scrollIntoViewIfNeeded();
  await screenshot(page, '15-document-slot-mobile.png');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test('real company creation form persists legal entity fields without hidden personal names', async ({
  page,
}) => {
  test.setTimeout(120000);
  await login(page);
  await page.goto('/clients/new');
  await chooseSelect(
    page,
    page.getByRole('combobox', { name: 'Тип клиента', exact: true }),
    'Организация',
  );
  for (const [label, value] of [
    ['Полное наименование', 'ооо пупкин вася'],
    ['Краткое наименование', 'Пуп'],
    ['ИНН', '1234567891'],
    ['КПП', '111199934'],
    ['ОГРН', '1234567234324'],
    ['Место регистрации', 'Москва'],
    ['Юридический адрес', 'москва'],
    [
      'Электронная почта',
      `legal-form-${randomBytes(5).toString('hex')}@example.com`,
    ],
    ['Telegram', 'vasya'],
  ])
    await customerField(page, label).fill(value);
  await page.getByRole('textbox', { name: /^Телефон/u }).fill('9111111111');
  const created = page.waitForResponse(
    (response) =>
      response.url() === `${api}/customers` &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Сохранить клиента' }).click();
  const response = await created,
    body = await response.json();
  expect(
    response.status(),
    JSON.stringify({ errorCode: body.errorCode, issues: body.issues }),
  ).toBe(201);
  expect(response.request().postDataJSON()).not.toHaveProperty('firstName');
  expect(response.request().postDataJSON()).not.toHaveProperty('middleName');
  expect(body).toMatchObject({
    customerType: 'company',
    companyName: 'ооо пупкин вася',
    shortName: 'Пуп',
    inn: '1234567891',
    phone: '+79111111111',
    persons: [],
  });
  await expect(page).toHaveURL(`/clients/${body.customerId}`);
  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'ооо пупкин вася', exact: true }),
  ).toBeVisible();
});

test('real company records preserve representatives, bank zeros and stored ZIP originals without claiming signature verification', async ({
  page,
}) => {
  test.setTimeout(180000);
  await login(page);
  const email = `company-browser-${randomBytes(5).toString('hex')}@example.com`;
  const response = await page.request.post(`${api}/customers`, {
    headers: { Origin: 'http://localhost:5174' },
    data: {
      customerType: 'company',
      email,
      phone: '+79001234567',
      telegram: '@company_browser',
      inn: '1234567890',
      companyName: 'ООО Проверяемая компания',
      kpp: '012345678',
      ogrn: '0123456789012',
      registrationPlace: 'Москва',
      legalAddress: 'Москва',
    },
  });
  expect(response.ok()).toBe(true);
  const customer = (await response.json()) as CustomerDetailResponseDto;
  await page.goto(`/clients/${customer.customerId}`);
  await expect(page.locator('#customer-investor')).toHaveCount(0);
  const representatives = page.getByRole('region', {
    name: 'Представители организации',
    exact: true,
  });
  for (const middle of ['Иванович', 'Петрович']) {
    for (const [label, value] of [
      ['Фамилия', 'Представитель'],
      ['Имя', 'Иван'],
      ['Отчество', middle],
      ['Должность', 'Директор'],
      ['Основание полномочий', 'Устав'],
    ])
      await representatives.getByLabel(label, { exact: false }).fill(value);
    await representatives
      .getByRole('button', { name: 'Добавить представителя' })
      .click();
    await expect(representatives.getByLabel('Отчество')).toHaveValue('');
  }
  await expect(representatives.getByRole('radio')).toHaveCount(2);
  await representatives.getByRole('radio').nth(1).check();
  const personalFiles = page.getByRole('article', {
    name: 'Скан удостоверяющего документа',
  });
  await personalFiles.locator('input[type=file]').setInputFiles({
    name: 'second-representative.png',
    mimeType: 'image/png',
    buffer: png,
  });
  await personalFiles
    .getByRole('button', { name: 'Загрузить удостоверяющий документ' })
    .click();
  await expect(
    personalFiles.getByText('second-representative.png', { exact: true }),
  ).toBeVisible();
  await representatives.getByRole('radio').nth(0).check();
  await expect(
    personalFiles.getByText('second-representative.png', { exact: true }),
  ).toHaveCount(0);
  await expect(
    personalFiles.getByText('Нет файла', { exact: true }),
  ).toBeVisible();
  await representatives.getByRole('radio').nth(1).check();
  await expect(
    personalFiles.getByText('second-representative.png', { exact: true }),
  ).toBeVisible();

  await representatives.scrollIntoViewIfNeeded();
  await screenshot(page, '05-company-representatives.png');
  const bank = page.getByRole('region', {
    name: 'Банковские реквизиты',
    exact: true,
  });
  for (const [label, value] of [
    ['Банк', 'Проверочный банк'],
    ['БИК', '012345678'],
    ['Расчётный счёт', '00000000000000000001'],
    ['Корреспондентский счёт', '00000000000000000002'],
  ])
    await bank.getByLabel(label, { exact: false }).fill(value);
  await bank.getByRole('button', { name: 'Добавить реквизиты' }).click();
  await expect(
    bank.getByText('Счёт 00000000000000000001', { exact: true }),
  ).toBeVisible();
  const documents = page.getByRole('article', {
      name: 'Документы организации',
      exact: true,
    }),
    zip = zipOriginal();
  await documents.locator('input[type=file]').setInputFiles({
    name: 'company-original.zip',
    mimeType: 'application/zip',
    buffer: zip,
  });
  const upload = page.waitForResponse(
    (item) =>
      item.url() === `${api}/customers/${customer.customerId}/documents` &&
      item.request().method() === 'POST',
  );
  await documents
    .getByRole('button', { name: 'Загрузить документы организации' })
    .click();
  const file = (await (await upload).json()) as DocumentFileResponseDto;
  expect(file.state).toBe('available');
  await expect(
    documents.getByText('Файл загружен', { exact: true }),
  ).toBeVisible();
  await documents.scrollIntoViewIfNeeded();
  await screenshot(page, '06-corporate-original.png');
  const downloadEvent = page.waitForEvent('download');
  await documents.getByRole('button', { name: 'Скачать оригинал' }).click();
  const downloaded = await downloadEvent;
  expect(downloaded.suggestedFilename()).toBe('company-original.zip');
  expect(
    createHash('sha256')
      .update(await readFile((await downloaded.path())!))
      .digest('hex'),
  ).toBe(createHash('sha256').update(zip).digest('hex'));
  await page.reload();
  await expect(representatives.getByRole('radio')).toHaveCount(2);
  const stored = (await (
    await page.request.get(`${api}/customers/${customer.customerId}`)
  ).json()) as CustomerDetailResponseDto;
  expect(stored.bankAccounts[0].accountNumber).toBe('00000000000000000001');
  expect(
    stored.documents.find((row) => row.kind === 'charter')?.customerPersonId,
  ).toBeNull();
});

test('real consent ownership and representative selection stay isolated across tabs', async ({
  page,
}) => {
  test.setTimeout(180000);
  await login(page);
  const headers = { Origin: 'http://localhost:5174' };
  const result = await page.request.post(`${api}/customers`, {
    headers,
    data: {
      customerType: 'company',
      email: `consent-company-${randomBytes(5).toString('hex')}@example.com`,
      phone: '+79001234567',
      telegram: '@consent_test',
      inn: '1234567890',
      companyName: 'ООО Проверка согласий',
      kpp: '012345678',
      ogrn: '0123456789012',
      registrationPlace: 'Москва',
      legalAddress: 'Москва',
    },
  });
  expect(result.ok()).toBe(true);
  const customer = (await result.json()) as CustomerDetailResponseDto;
  const id = customer.customerId;
  const persons: CustomerDetailResponseDto['persons'] = [];
  for (const [lastName, number] of [
    ['Первый', 'FIRST-001'],
    ['Второй', 'SECOND-002'],
  ]) {
    const response = await page.request.post(
      `${api}/customers/${id}/representatives`,
      {
        headers,
        data: {
          firstName: 'Иван',
          middleName: 'Иванович',
          lastName,
          position: 'Директор',
          authority: 'Устав',
        },
      },
    );
    expect(response.ok()).toBe(true);
    const person =
      (await response.json()) as CustomerDetailResponseDto['persons'][number];
    persons.push(person);
    const identity = await page.request.put(
      `${api}/customers/${id}/persons/${person.customerPersonId}/identity-document`,
      {
        headers,
        data: {
          version: person.version,
          documentTypeId: 1,
          birthDate: '1990-01-01',
          citizenship: 'Казахстан',
          address: 'Синтетический адрес',
          number,
          issuedAt: '2020-01-01',
          issuedBy: 'Проверка',
          issuingCountry: 'Казахстан',
        },
      },
    );
    expect(identity.ok()).toBe(true);
  }
  const generated = await page.request.post(`${api}/customers/${id}/consents`, {
    headers,
    data: { representativeId: persons[0].customerPersonId },
  });
  expect(generated.ok()).toBe(true);
  const consent = (await generated.json()) as CustomerConsentResponseDto;
  async function signed(personId: number) {
    const response = await page.request.post(
      `${api}/customers/${id}/documents`,
      {
        headers,
        multipart: {
          kind: 'consent',
          representativeId: String(personId),
          file: { name: 'signed.png', mimeType: 'image/png', buffer: png },
        },
      },
    );
    expect(response.ok()).toBe(true);
    const file = (await response.json()) as DocumentFileResponseDto;
    expect(file.state).toBe('available');
    return file;
  }
  const wrong = await signed(persons[1].customerPersonId);
  const attach = `${api}/customers/${id}/consents/${consent.customerConsentId}/signed-file`;
  expect(
    (
      await page.request.post(attach, {
        headers,
        data: { fileId: wrong.documentFileId },
      })
    ).status(),
  ).toBe(400);
  const correct = await signed(persons[0].customerPersonId);
  for (let attempt = 0; attempt < 2; attempt++)
    expect(
      (
        await page.request.post(attach, {
          headers,
          data: { fileId: correct.documentFileId },
        })
      ).ok(),
    ).toBe(true);
  const preview = await page.request.post(
    `${api}/customers/${id}/consents/${consent.customerConsentId}/preview`,
    { headers },
  );
  expect(preview.status()).toBe(200);
  const html = await preview.text();
  expect(html).toContain('FIRST-001');
  expect(html).not.toContain('SECOND-002');
  const saved = (await (
    await page.request.get(`${api}/customers/${id}`)
  ).json()) as CustomerDetailResponseDto;
  expect(saved.consents).toHaveLength(1);
  expect(saved.consents[0].signedFileId).toBe(correct.documentFileId);
  await page.goto(`/clients/${id}`);
  const second = await page.context().newPage();
  try {
    await second.goto(`/clients/${id}`);
    const scope = (tab: Page) =>
      tab.getByRole('region', {
        name: 'Представители организации',
        exact: true,
      });
    await scope(page).getByRole('radio').first().check();
    await scope(second).getByRole('radio').nth(1).check();
    await expect(scope(page).getByRole('radio').first()).toBeChecked();
    await expect(scope(second).getByRole('radio').nth(1)).toBeChecked();
    expect(await page.content()).not.toContain('FIRST-001');
    await page.getByRole('button', { name: 'Включить тёмную тему' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      ),
    ).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe(
      'BODY',
    );
    await screenshot(page, '08-company-mobile-dark.png');
  } finally {
    await second.close();
  }
});

test('company ownership saves a shared participant and opens the immutable prior version', async ({
  page,
}) => {
  test.setTimeout(140_000);
  const renderingErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('same key'))
      renderingErrors.push(message.text());
  });
  page.on('pageerror', (error) => renderingErrors.push(error.message));
  const { email, password, secret } = JSON.parse(
    await readFile('.e2e-live/credentials.json', 'utf8'),
  ) as { email: string; password: string; secret: string };
  const session = await page.request.post(api + '/auth/sign-in', {
    headers: { Origin: 'http://localhost:5174' },
    data: { email, password, totpCode: await freshTotp(secret) },
  });
  expect(session.status()).toBe(200);
  const result = await page.request.post(api + '/customers', {
    headers: { Origin: 'http://localhost:5174' },
    data: {
      customerType: 'company',
      companyName: 'ООО Структура E2E',
      kpp: '012345678',
      ogrn: '0123456789012',
      registrationPlace: 'Москва',
      legalAddress: 'Москва',
      inn: '1234567890',
      email: 'ownership-' + randomBytes(4).toString('hex') + '@example.com',
      phone: '+79001234567',
      telegram: '@customer_test',
    },
  });
  expect(result.status()).toBe(201);
  const company = (await result.json()) as CustomerDetailResponseDto;
  await page.goto('/clients/' + company.customerId);
  const section = page.getByRole('region', { name: 'Структура владения' });
  await expect(section.getByText('Не заполнено')).toBeVisible();
  await section.getByRole('button', { name: 'Заполнить структуру' }).click();

  const add = () =>
    section
      .getByRole('button', { name: 'Добавить участника или связь' })
      .click();
  const apply = () =>
    section.getByRole('button', { name: 'Применить связь' }).click();
  const save = () =>
    section.getByRole('button', { name: 'Сохранить структуру' }).click();
  await add();
  await section.getByLabel('Тип участника').selectOption('company');
  await section.getByLabel('Наименование организации').fill('ООО Холдинг E2E');
  await section
    .getByLabel('Код страны регистрации', { exact: false })
    .fill('RU');
  await section.getByLabel('Доля, % (если известна)').fill('60');
  await apply();
  await add();
  await section
    .getByLabel('Компания, которой владеют или которую контролируют')
    .selectOption({ label: 'ООО Холдинг E2E' });
  await section.getByLabel('ФИО', { exact: true }).fill('Иван Синтетический');
  await apply();
  await add();
  await section.getByLabel('Как добавить участника').selectOption('reuse');
  await section
    .getByRole('combobox', { name: 'Участник', exact: true })
    .selectOption({ label: 'Иван Синтетический' });
  await section.getByLabel('Доля, % (если известна)').fill('40');
  await apply();
  await section
    .getByLabel('Физлицо из структуры')
    .selectOption({ label: 'Иван Синтетический' });
  await section.getByRole('button', { name: 'Указать бенефициара' }).click();
  await section
    .getByLabel('Основание указания бенефициара')
    .fill('По двум цепочкам владения');

  await section
    .getByLabel('Загрузить оригинал', { exact: false })
    .setInputFiles({
      name: 'ownership-original.png',
      mimeType: 'image/png',
      buffer: png,
    });
  await section
    .getByLabel('Доступный документ')
    .selectOption({ label: 'ownership-original.png' });
  await section.getByRole('button', { name: 'Прикрепить к версии' }).click();
  await save();
  await expect(
    section.getByText('Структура владения сохранена.'),
  ).toBeVisible();
  await expect(
    section.getByRole('button', { name: /Иван Синтетический/u }),
  ).toHaveCount(2);

  await section.getByRole('button', { name: 'Изменить структуру' }).click();
  await section
    .getByLabel('Примечание к структуре')
    .fill('Уточнение во второй версии');
  await save();
  await expect(section.getByText(/Версия 2 ·/u)).toBeVisible();
  await page.reload();
  await expect(section.getByText(/Версия 2 ·/u)).toBeVisible();
  await expect(
    section.getByText('Иван Синтетический', { exact: true }),
  ).toHaveCount(0);
  await section.getByRole('button', { name: 'История версий' }).click();
  await section.getByRole('button', { name: 'Открыть версию 1' }).click();
  await expect(
    section.getByText('Архивная версия 1 · только чтение'),
  ).toBeVisible();
  await expect(section.getByText('Уточнение во второй версии')).toHaveCount(0);
  await expect(
    section.getByRole('button', { name: /Иван Синтетический/u }),
  ).toHaveCount(2);
  await expect(section.getByText('ownership-original.png')).toBeVisible();
  await section.getByRole('button', { name: 'Скрыть сведения' }).click();
  await expect(section.getByText('ownership-original.png')).toHaveCount(0);
  expect(renderingErrors).toEqual([]);
});
