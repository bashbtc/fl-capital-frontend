// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CustomerIdentity } from './CustomerIdentity';
import { customersApi, type Customer, type Identity } from './customer-api';

const person = {
  customerPersonId: 3,
  customerId: 12,
  version: 2,
  firstName: 'Иван',
  middleName: 'Иванович',
  lastName: 'Проверяемый',
  personRole: 'individual',
} as Customer['persons'][number];
const customer = {
  customerId: 12,
  identityDocuments: [
    {
      customerIdentityDocumentId: 4,
      customerPersonId: 3,
      numberMask: '•••• 45',
      revision: 1,
      documentTypeId: 1,
    },
  ],
} as Customer;
const privateDetails: Identity = {
  documentTypeId: 1,
  birthDate: '1990-01-01',
  citizenship: 'Казахстан',
  address: 'Private address',
  number: 'AB-12345',
  issuedAt: '2020-01-01',
  issuedBy: 'Authority',
  issuingCountry: 'Казахстан',
};
beforeEach(() => {
  vi.spyOn(customersApi, 'configuration').mockResolvedValue({
    countries: [],
    documentFormats: [],
    identityDocumentTypes: [],
    consentTemplateVersion: 'placeholder',
    consentTemplatePlaceholder: true,
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe('CustomerIdentity', () => {
  function view() {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const result = render(
      <QueryClientProvider client={client}>
        <CustomerIdentity
          customer={customer}
          person={person}
          afterSave={async () => {}}
        />
      </QueryClientProvider>,
    );
    return { ...result, client };
  }
  it('keeps full details out of the initial DOM and fetches them again after hiding', async () => {
    const reveal = vi
      .spyOn(customersApi, 'reveal')
      .mockResolvedValue(privateDetails);
    const { client } = view();
    const user = userEvent.setup();
    expect(screen.getByText(/•••• 45/)).toBeInTheDocument();
    expect(screen.queryByText('AB-12345')).not.toBeInTheDocument();
    expect(reveal).not.toHaveBeenCalled();
    await user.click(
      screen.getByRole('button', { name: 'Показать реквизиты' }),
    );
    expect(await screen.findByText('AB-12345')).toBeVisible();
    expect(
      JSON.stringify(
        client
          .getMutationCache()
          .getAll()
          .map((row) => row.state),
      ),
    ).not.toContain('AB-12345');
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((row) => row.state),
      ),
    ).not.toContain('AB-12345');
    await user.click(screen.getByRole('button', { name: 'Скрыть реквизиты' }));
    expect(screen.queryByText('AB-12345')).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Показать реквизиты' }),
    );
    await screen.findByText('AB-12345');
    expect(reveal).toHaveBeenCalledTimes(2);
  });
  it('uses the audited endpoint before populating the existing identity edit form', async () => {
    const reveal = vi
      .spyOn(customersApi, 'reveal')
      .mockResolvedValue(privateDetails);
    view();
    await userEvent.click(
      screen.getByRole('button', { name: 'Изменить документ' }),
    );
    expect(await screen.findByLabelText(/Номер документа/)).toHaveValue(
      'AB-12345',
    );
    expect(reveal).toHaveBeenCalledWith(12, 3);
  });
  it('renders a sanitized disclosure failure without showing private data', async () => {
    vi.spyOn(customersApi, 'reveal').mockRejectedValue(
      new Error('internal failure'),
    );
    view();
    await userEvent.click(
      screen.getByRole('button', { name: 'Показать реквизиты' }),
    );
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(screen.queryByText('AB-12345')).not.toBeInTheDocument();
    expect(screen.queryByText('internal failure')).not.toBeInTheDocument();
  });
  it('submits the custom document type and identity without retaining plaintext in mutation state', async () => {
    vi.mocked(customersApi.configuration).mockResolvedValue({
      countries: [],
      documentFormats: [],
      identityDocumentTypes: [
        {
          identityDocumentTypeId: 1,
          code: 'passport',
          name: 'Паспорт',
          enabled: true,
          rulesVersion: 1,
          createdAt: '2026-11-23T00:00:00Z',
          updatedAt: '2026-11-23T00:00:00Z',
        },
      ],
      consentTemplateVersion: 'placeholder',
      consentTemplatePlaceholder: true,
    });
    vi.spyOn(customersApi, 'reveal').mockResolvedValue(privateDetails);
    const identity = vi
      .spyOn(customersApi, 'identity')
      .mockResolvedValue({} as never);
    const { client } = view();
    await userEvent.click(
      screen.getByRole('button', { name: 'Изменить документ' }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('combobox', { name: 'Тип документа' }),
      ).toHaveTextContent('Паспорт'),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Сохранить документ' }),
    );
    await waitFor(() =>
      expect(identity).toHaveBeenCalledWith(
        12,
        3,
        expect.objectContaining({
          documentTypeId: 1,
          number: 'AB-12345',
          version: 2,
        }),
      ),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Сохранить документ' }),
      ).not.toBeInTheDocument(),
    );
    for (const mutation of client.getMutationCache().getAll()) {
      expect(mutation.state.data).toBeUndefined();
      expect(mutation.state.variables).not.toBeInstanceOf(FormData);
    }
  });
});

it('validates a selected country specimen in Russian and keeps its version and date-only values on save', async () => {
  vi.mocked(customersApi.configuration).mockResolvedValue({
    countries: [
      { countryId: 1, code: 'KZ', name: 'Казахстан', callingCode: '7' },
    ],
    identityDocumentTypes: [
      {
        identityDocumentTypeId: 2,
        code: 'identity_card',
        name: 'Удостоверение личности',
        enabled: true,
        rulesVersion: 1,
        createdAt: '2026-11-25T00:00:00Z',
        updatedAt: '2026-11-25T00:00:00Z',
      },
    ],
    documentFormats: [
      {
        code: 'kz-id-v1',
        countryCode: 'KZ',
        documentTypeCode: 'identity_card',
        name: 'Казахстан — удостоверение личности',
        seriesPattern: '',
        numberPattern: '[0-9]{9}',
        seriesHint: 'Серия не указывается.',
        numberHint: 'Номер документа: 9 цифр. Не ИИН.',
        departmentCodeRequired: false,
        expiresAtRequired: true,
      },
    ],
    consentTemplateVersion: 'current',
    consentTemplatePlaceholder: false,
  });
  vi.spyOn(customersApi, 'reveal').mockResolvedValue({
    ...privateDetails,
    formatCode: 'kz-id-v1',
    documentTypeId: 2,
    birthDate: '1992-02-29',
    number: '012345678',
    expiresAt: '2099-01-01',
  });
  const save = vi
    .spyOn(customersApi, 'identity')
    .mockResolvedValue({} as never);
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CustomerIdentity
        customer={customer}
        person={person}
        afterSave={async () => {}}
      />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Изменить документ' }));
  const number = await screen.findByLabelText('Номер документа *');
  expect(screen.getByLabelText('Дата рождения *')).toHaveValue('29.02.1992');
  expect(
    screen.getByRole('combobox', { name: 'Образец документа' }),
  ).toHaveTextContent('Казахстан — удостоверение личности');
  await user.clear(number);
  await user.type(number, '1234');
  await user.click(screen.getByRole('button', { name: 'Сохранить документ' }));
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Номер документа: 9 цифр. Не ИИН.',
  );
  expect(number).toHaveFocus();
  await user.clear(number);
  await user.type(number, '012345678');
  await user.click(screen.getByRole('button', { name: 'Сохранить документ' }));
  await waitFor(() =>
    expect(save).toHaveBeenCalledWith(
      12,
      3,
      expect.objectContaining({
        formatCode: 'kz-id-v1',
        number: '012345678',
        birthDate: '1992-02-29',
        documentTypeId: 2,
      }),
    ),
  );
});

it('discards a late identity disclosure when the tab was hidden while the request was pending', async () => {
  let complete!: (value: Identity) => void;
  vi.spyOn(customersApi, 'reveal').mockImplementation(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CustomerIdentity
        customer={customer}
        person={person}
        afterSave={async () => {}}
      />
    </QueryClientProvider>,
  );
  await userEvent.click(
    screen.getByRole('button', { name: 'Показать реквизиты' }),
  );
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
    complete(privateDetails);
  });
  expect(screen.queryByText('AB-12345')).not.toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Скрыть реквизиты' }),
  ).not.toBeInTheDocument();
});
