// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
  fireEvent,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { CustomerBeorg } from './CustomerBeorg';
import { customersApi, type Customer } from './customer-api';
import type { KycCheckDto } from '@/shared/api/generated';

const customer = {
  customerId: 12,
  version: 1,
  customerType: 'individual',
  documents: [
    {
      customerPersonId: 3,
      documentFileId: 'file-a',
      kind: 'identity',
      state: 'available',
      originalName: 'passport-a.jpg',
    },
  ],
  identityDocuments: [
    { customerPersonId: 3, customerIdentityDocumentId: 4, isCurrent: true },
  ],
} as Customer;
const attempt = (
  id: string,
  state: KycCheckDto['state'] = 'completed',
): KycCheckDto => ({
  checkId: id,
  customerId: 12,
  personId: 3,
  identityDocumentId: 4,
  fileId: 'file-a',
  fileName: 'passport-a.jpg',
  state,
  stale: false,
  createdBy: 1,
  createdAt: '2026-12-01T10:00:00.000Z',
  completedAt: state === 'completed' ? '2026-12-01T10:01:00.000Z' : null,
  errorCode: null,
  checks: [{ code: 'gosuslugi', status: 'unavailable' }],
  comparisons: [],
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function view() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <CustomerBeorg customer={customer} personId={3} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return client;
}

describe('CustomerBeorg', () => {
  it('shows one selected attempt while preserving the complete history', async () => {
    vi.spyOn(customersApi, 'kyc').mockResolvedValue({
      enabled: true,
      items: [attempt('first'), attempt('older'), attempt('failed', 'failed')],
      nextCursor: null,
    });
    view();
    expect(await screen.findByText('История отправок')).toBeVisible();
    expect(
      screen.getAllByRole('article', { name: 'Выбранная попытка Beorg' }),
    ).toHaveLength(1);
    expect(
      within(screen.getByRole('article')).getByText('Источник недоступен'),
    ).toBeVisible();
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Открыть' })[0]!,
    );
    expect(
      screen.getAllByRole('article', { name: 'Выбранная попытка Beorg' }),
    ).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Отправить на проверку ещё раз' }),
    ).toBeEnabled();
  });
  it('creates a new attempt and blocks another send while it is processing', async () => {
    const list = vi.spyOn(customersApi, 'kyc').mockResolvedValue({
      enabled: true,
      items: [attempt('first')],
      nextCursor: null,
    });
    const start = vi
      .spyOn(customersApi, 'startKyc')
      .mockImplementation(async () => {
        const next = attempt('new', 'queued');
        list.mockResolvedValue({
          enabled: true,
          items: [next, attempt('first')],
          nextCursor: null,
        });
        return next;
      });
    view();
    const button = await screen.findByRole('button', {
      name: 'Отправить на проверку ещё раз',
    });
    await userEvent.click(button);
    await waitFor(() =>
      expect(start).toHaveBeenCalledWith(12, {
        version: 1,
        personId: 3,
        identityDocumentId: 4,
        fileId: 'file-a',
      }),
    );
    await waitFor(() => expect(button).toBeDisabled());
    expect(
      screen.getAllByRole('article', { name: 'Выбранная попытка Beorg' }),
    ).toHaveLength(1);
  });
  it('keeps disclosed report values out of query caches and clears them when the page is hidden', async () => {
    vi.spyOn(customersApi, 'kyc').mockResolvedValue({
      enabled: true,
      items: [attempt('first')],
      nextCursor: null,
    });
    vi.spyOn(customersApi, 'revealKyc').mockResolvedValue({
      fraudDescription: null,
      checks: [],
      comparisons: [
        {
          field: 'number',
          status: 'matches',
          entered: 'PRIVATE-PASSPORT',
          recognized: 'PRIVATE-PASSPORT',
        },
      ],
    });
    const client = view();
    await userEvent.click(
      await screen.findByRole('button', { name: /Раскрыть/ }),
    );
    expect(await screen.findAllByText('PRIVATE-PASSPORT')).toHaveLength(2);
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.state),
      ),
    ).not.toContain('PRIVATE-PASSPORT');
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    await waitFor(() =>
      expect(screen.queryByText('PRIVATE-PASSPORT')).not.toBeInTheDocument(),
    );
  });
  it('loads response metadata separately and reveals the original body only on demand', async () => {
    vi.spyOn(customersApi, 'kyc').mockResolvedValue({
      enabled: true,
      items: [attempt('failed', 'failed')],
      nextCursor: null,
    });
    const metadata = {
      exchangeId: 'exchange',
      operation: 'submit' as const,
      responseStatus: 402,
      errorCode: 'kyc_provider_configuration',
      truncated: false,
      receivedAt: '2026-12-01T10:00:01.000Z',
    };
    const responses = vi
      .spyOn(customersApi, 'kycResponses')
      .mockResolvedValue({ items: [metadata], nextCursor: null });
    const reveal = vi
      .spyOn(customersApi, 'revealKycResponse')
      .mockResolvedValue({
        ...metadata,
        responseBody: '{"private":"RESPONSE-PRIVATE"}',
      });
    const client = view();
    await screen.findByRole('article');
    expect(responses).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText('Все ответы Beorg по этой попытке'));
    await screen.findByText('402');
    expect(reveal).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getByRole('button', { name: 'Раскрыть ответ' }),
    );
    await screen.findByText(/RESPONSE-PRIVATE/);
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.state),
      ),
    ).not.toContain('RESPONSE-PRIVATE');
    await userEvent.click(screen.getByRole('button', { name: 'Скрыть ответ' }));
    expect(screen.queryByText(/RESPONSE-PRIVATE/)).not.toBeInTheDocument();
  });
  it('disables provider submissions when integration is not configured', async () => {
    vi.spyOn(customersApi, 'kyc').mockResolvedValue({
      enabled: false,
      items: [],
      nextCursor: null,
    });
    view();
    expect(
      await screen.findByRole('button', { name: 'Проверить через Beorg' }),
    ).toBeDisabled();
  });
});
