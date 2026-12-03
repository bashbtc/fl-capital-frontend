// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CustomerDocuments } from './CustomerDocuments';
import { customersApi, type Customer } from './customer-api';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const file = (
  id: string,
  person: number | null,
  kind: 'identity' | 'charter',
) =>
  ({
    documentFileId: id,
    customerPersonId: person,
    kind,
    originalName: `${id}.pdf`,
    state: 'available',
    sizeBytes: 100,
    createdAt: '2026-11-25T00:00:00Z',
  }) as Customer['documents'][number];
function view(personId: number | undefined) {
  const customer = {
    customerId: 12,
    customerType: 'company',
    identityDocuments: [{ customerPersonId: 3, customerIdentityDocumentId: 1 }],
    consents: [],
    documents: [
      file('selected-passport', 3, 'identity'),
      file('other-passport', 4, 'identity'),
      file('charter', null, 'charter'),
    ],
  } as unknown as Customer;
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { mutations: { retry: false } } })
      }
    >
      <CustomerDocuments
        customer={customer}
        personId={personId}
        afterSave={async () => {}}
      />
    </QueryClientProvider>,
  );
}

it('separates identity files from consent and never shows another representative’s passport', () => {
  view(3);
  const slot = screen.getByRole('article', {
    name: 'Скан удостоверяющего документа',
  });
  expect(within(slot).getByText('selected-passport.pdf')).toBeVisible();
  expect(within(slot).getByText('Файл загружен')).toBeVisible();
  expect(screen.queryByText('other-passport.pdf')).not.toBeInTheDocument();
  expect(
    within(
      screen.getByRole('article', { name: 'Подписанное согласие' }),
    ).getByText('Нет файла'),
  ).toBeVisible();
  expect(screen.getByText('charter.pdf')).toBeVisible();
});

it('prevents an empty upload and points to the required file in Russian', async () => {
  const upload = vi
    .spyOn(customersApi, 'upload')
    .mockResolvedValue({} as never);
  view(3);
  const slot = screen.getByRole('article', { name: 'Подписанное согласие' });
  await userEvent.click(
    within(slot).getByRole('button', {
      name: 'Загрузить подписанное согласие',
    }),
  );
  expect(upload).not.toHaveBeenCalled();
  expect(within(slot).getByRole('alert')).toHaveTextContent(
    'Заполните обязательное поле.',
  );
  expect(
    within(slot).getByLabelText('Файл: Подписанное согласие *'),
  ).toHaveFocus();
});
it('disables personal uploads until a representative is selected but leaves company originals available', () => {
  view(undefined);
  expect(
    screen.getByRole('button', { name: 'Загрузить подписанное согласие' }),
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Загрузить удостоверяющий документ' }),
  ).toBeDisabled();
  expect(
    screen.getByRole('button', { name: 'Загрузить документы организации' }),
  ).toBeEnabled();
  expect(
    screen.getByLabelText('Файл: Документы организации *'),
  ).toHaveAttribute('accept', '.pdf,.jpg,.jpeg,.png,.zip');
});
