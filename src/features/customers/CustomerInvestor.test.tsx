// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  render,
  screen,
  waitFor,
  fireEvent,
  act,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import type {
  InvestorSummaryDto,
  InvestorTestDetailDto,
  InvestorPreviewDto,
} from '@/shared/api/generated';
import { ApiError } from '@/shared/api/client';
import type { Customer } from './customer-api';
import { CustomerInvestor } from './CustomerInvestor';
import { investorApi } from './investor-api';

vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    state: {
      user: { capabilities: ['customer.review', 'customer.document.write'] },
    },
  }),
}));
const customer = {
  customerId: 12,
  customerType: 'individual',
  version: 1,
  persons: [{ customerPersonId: 3, personRole: 'individual' }],
  documents: [],
} as unknown as Customer;
const author = { userId: 4, fullName: 'Администраторов Админ Админович' };
const summary: InvestorSummaryDto = {
  applicable: true,
  isQualified: false,
  qualifiedOn: null,
  assignedBy: null,
  assignedAt: null,
  sourceAttemptId: null,
  investorVersion: 1,
  turnover: {
    year: 2026,
    periodStart: '2026-01-01',
    periodEndExclusive: '2027-01-01',
    timeZone: 'Europe/Moscow',
    amount: '0',
    currency: 'RUB',
    calculated: false,
  },
};
const attempt: InvestorTestDetailDto = {
  attemptId: 'attempt-one',
  attemptNumber: 1,
  state: 'draft',
  version: 2,
  createdAt: '2026-12-03T10:20:30Z',
  createdBy: author,
  decisionIsQualified: null,
  qualifiedOn: null,
  decidedBy: null,
  decidedAt: null,
  documents: [],
  attachments: [
    {
      attachmentId: 'link-one',
      fileId: 'file-one',
      fileName: 'signed-test.png',
      role: 'package',
      documentId: null,
      createdAt: '2026-12-03T10:20:30Z',
    },
  ],
  customerDataChanged: false,
};
beforeEach(() => {
  vi.spyOn(investorApi, 'summary').mockResolvedValue({ ...summary });
  vi.spyOn(investorApi, 'tests').mockResolvedValue({
    items: [attempt],
    nextCursor: null,
  });
  vi.spyOn(investorApi, 'detail').mockResolvedValue({ ...attempt });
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
        <CustomerInvestor
          customer={customer}
          afterSave={() =>
            client.invalidateQueries({ queryKey: ['customers'] })
          }
        />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return client;
}
describe('CustomerInvestor', () => {
  it('ignores the second click in a physical double-click even when creation resolves quickly', async () => {
    const create = vi.spyOn(investorApi, 'create').mockResolvedValue(attempt);
    view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    await userEvent.dblClick(
      screen.getByRole('button', { name: 'Новая попытка' }),
    );
    expect(create).toHaveBeenCalledTimes(1);
  });
  it('clears private preview on backgrounding and after five minutes', async () => {
    vi.mocked(investorApi.detail).mockResolvedValue({
      ...attempt,
      documents: [
        {
          documentId: 'doc-test',
          kind: 'questionnaire',
          documentNumber: 'INV-1',
          templateVersion: 'v1',
          createdAt: attempt.createdAt,
        },
      ],
    });
    vi.spyOn(investorApi, 'preview').mockResolvedValue({
      html: '<p>private synthetic passport</p>',
    });
    const timeout = vi.spyOn(globalThis, 'setTimeout');
    view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    const open = () =>
      userEvent.click(screen.getByRole('button', { name: 'Открыть: Тест' }));
    await open();
    await screen.findByTitle('Печатная форма: Тест');
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    expect(screen.queryByTitle('Печатная форма: Тест')).not.toBeInTheDocument();
    hidden.mockRestore();
    await open();
    await screen.findByTitle('Печатная форма: Тест');
    const expiry = timeout.mock.calls
      .filter(([, delay]) => delay === 300000)
      .at(-1)?.[0];
    expect(typeof expiry).toBe('function');
    act(() => {
      if (typeof expiry === 'function') expiry();
    });
    expect(screen.queryByTitle('Печатная форма: Тест')).not.toBeInTheDocument();
  });
  it('links an incomplete identity error to the actual customer document section', async () => {
    vi.spyOn(investorApi, 'create').mockRejectedValue(
      new ApiError(422, 'investor_data_incomplete', [
        { field: 'identityDocument', code: 'required' },
      ]),
    );
    view();
    await screen.findByRole('button', { name: 'Новая попытка' });
    await userEvent.click(
      screen.getByRole('button', { name: 'Новая попытка' }),
    );
    const link = await screen.findByRole('link', {
      name: 'Перейти к реквизитам документа',
    });
    expect(link).toHaveAttribute('href', '#customer-identity');
  });

  it('requires a linked scan before offering to save a manual decision', async () => {
    const complete = vi
      .spyOn(investorApi, 'complete')
      .mockResolvedValue(attempt);
    vi.mocked(investorApi.detail).mockResolvedValue({
      ...attempt,
      attachments: [],
    });
    view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    expect(
      screen.getByRole('button', { name: 'Сохранить решение' }),
    ).toBeDisabled();
    expect(
      screen.getByText('Прикрепите подписанный скан, чтобы сохранить решение.'),
    ).toBeVisible();
    expect(complete).not.toHaveBeenCalled();
  });

  it('shows one status panel, annual zero and an immutable attempt without a score input', async () => {
    view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    expect(
      screen.getAllByRole('heading', { name: 'Статус инвестора' }),
    ).toHaveLength(1);
    expect(screen.getByText('Объём сделок за 2026 год')).toBeVisible();
    expect(screen.getByText('0 ₽')).toBeVisible();
    expect(
      screen.queryByLabelText(/правильных ответов/u),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: author.fullName })).toHaveAttribute(
      'href',
      '/users/4',
    );
  });
  it('hides annual notices even if an older attempt contains an already generated annual document', async () => {
    vi.mocked(investorApi.detail).mockResolvedValue({
      ...attempt,
      documents: [
        {
          documentId: 'old-annual',
          kind: 'annual_notice',
          documentNumber: 'INV-old-annual',
          templateVersion: 'v1',
          createdAt: attempt.createdAt,
        },
      ],
    });
    view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    expect(
      screen.queryByText('Ежегодное информационное сообщение'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', {
        name: /Ежегодное информационное сообщение/u,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole('button', { name: /^(Сформировать|Открыть):/u }),
    ).toHaveLength(6);
  });
  it('sends the manually selected checkbox and Russian date without inventing a score', async () => {
    const complete = vi
      .spyOn(investorApi, 'complete')
      .mockResolvedValue(attempt);
    view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    await userEvent.click(
      screen.getByRole('checkbox', {
        name: 'Квалифицированный инвестор',
      }),
    );
    fireEvent.change(screen.getByLabelText(/Дата присвоения статуса/u), {
      target: { value: '01.12.2026' },
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Сохранить решение' }),
    );
    await waitFor(() =>
      expect(complete).toHaveBeenCalledWith(
        12,
        'attempt-one',
        expect.objectContaining({
          isQualified: true,
          qualifiedOn: '2026-12-01',
          attemptVersion: 2,
          investorVersion: 1,
          requestId: expect.any(String),
        }),
      ),
    );
    expect(complete.mock.calls[0]![2]).not.toHaveProperty('score');
    await screen.findByText('Решение сохранено', { exact: true });
  });
  it('persists an unchecked manual decision as false with no qualification date', async () => {
    const complete = vi
      .spyOn(investorApi, 'complete')
      .mockResolvedValue(attempt);
    view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    await userEvent.click(
      screen.getByRole('button', { name: 'Сохранить решение' }),
    );
    await waitFor(() => expect(complete).toHaveBeenCalled());
    expect(complete.mock.calls[0]![2].isQualified).toBe(false);
    expect(complete.mock.calls[0]![2]).not.toHaveProperty('qualifiedOn');
  });
  it('shows a friendly missing-scan error instead of a generic validation message', async () => {
    vi.spyOn(investorApi, 'complete').mockRejectedValue(
      new ApiError(400, 'investor_scan_required', [
        { field: 'fileId', code: 'required' },
      ]),
    );
    view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    await userEvent.click(
      screen.getByRole('button', { name: 'Сохранить решение' }),
    );
    await screen.findByText(
      'Прикрепите сохранённый подписанный скан перед сохранением решения.',
      { exact: true },
    );
    expect(
      screen.queryByText('Проверьте введённые данные.'),
    ).not.toBeInTheDocument();
  });
  it('does not cache private HTML or reopen a late preview after it was closed', async () => {
    const docs = [
      {
        documentId: 'doc-test',
        kind: 'questionnaire' as const,
        documentNumber: 'INV-1',
        templateVersion: 'v1',
        createdAt: attempt.createdAt,
      },
      {
        documentId: 'doc-risk',
        kind: 'risk_notice' as const,
        documentNumber: 'INV-2',
        templateVersion: 'v1',
        createdAt: attempt.createdAt,
      },
    ];
    vi.mocked(investorApi.detail).mockResolvedValue({
      ...attempt,
      documents: docs,
    });
    let release!: (value: InvestorPreviewDto) => void;
    const preview = vi
      .spyOn(investorApi, 'preview')
      .mockResolvedValueOnce({ html: '<p>private synthetic passport</p>' })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      );
    const client = view();
    await screen.findByRole('heading', { name: 'Попытка № 1' });
    await userEvent.click(
      screen.getByRole('button', { name: 'Открыть: Тест' }),
    );
    await screen.findByTitle('Печатная форма: Тест');
    await userEvent.click(
      screen.getByRole('button', {
        name: 'Открыть: Уведомление о рисках',
      }),
    );
    await waitFor(() => expect(preview).toHaveBeenCalledTimes(2));
    await userEvent.click(
      screen.getByRole('button', { name: 'Закрыть предпросмотр' }),
    );
    release({ html: '<p>late private passport</p>' });
    await waitFor(() =>
      expect(screen.queryByTitle(/Печатная форма:/u)).not.toBeInTheDocument(),
    );
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((query) => query.state.data),
      ),
    ).not.toContain('private');
    expect(
      JSON.stringify(
        client
          .getMutationCache()
          .getAll()
          .map((mutation) => mutation.state.data),
      ),
    ).not.toContain('private');
  });
});
