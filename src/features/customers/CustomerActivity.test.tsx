// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { customersApi } from './customer-api';
import userEvent from '@testing-library/user-event';
vi.mock('@/features/auth/AuthProvider', () => ({
  useAuth: () => ({
    state: { user: { capabilities: ['customer.history.reveal'] } },
  }),
}));
import { CustomerActivity } from './CustomerActivity';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('shows safe before/after values and changed field labels without rendering arbitrary payloads', async () => {
  vi.spyOn(customersApi, 'activity').mockResolvedValue({
    items: [
      {
        id: 'event',
        occurredAt: '2026-11-24T09:00:01Z',
        action: 'customer.updated',
        actorUserId: 8,
        effectiveUserId: 8,
        actorDisplayName: 'Иванов Иван Иванович',
        impersonationSessionUuid: null,
        details: {
          changedFields: ['companyName', 'email'],
          changes: [
            { field: 'companyName', from: 'ООО До', to: 'ООО После' },
            {
              field: 'email',
              from: 'private-old@example.com',
              to: 'private-new@example.com',
            },
          ],
          passportNumber: 'private-passport',
          unexpected: 'private-extra',
        },
      },
    ],
    nextCursor: null,
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <CustomerActivity id={12} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  expect(await screen.findByText('ООО До')).toBeVisible();
  expect(screen.getByText('ООО После')).toBeVisible();
  expect(screen.getByText('Изменённые поля: Электронная почта')).toBeVisible();
  expect(
    screen.getByRole('link', { name: 'Иванов Иван Иванович' }),
  ).toHaveAttribute('href', '/users/8');
  for (const text of [
    'private-old@example.com',
    'private-new@example.com',
    'private-passport',
    'private-extra',
  ])
    expect(screen.queryByText(text)).not.toBeInTheDocument();
});

it('reveals protected historical values only on request and hides them again', async () => {
  vi.spyOn(customersApi, 'activity').mockResolvedValue({
    items: [
      {
        id: 'event',
        occurredAt: '2026-11-24T09:00:00Z',
        action: 'customer.updated',
        actorUserId: 8,
        effectiveUserId: 8,
        actorDisplayName: 'Автор',
        impersonationSessionUuid: null,
        details: { changedFields: ['email'], snapshotId: 'snapshot' },
      },
    ],
    nextCursor: null,
  });
  const reveal = vi.spyOn(customersApi, 'revealHistory').mockResolvedValue({
    changes: [
      { field: 'email', from: 'old@example.com', to: 'new@example.com' },
    ],
  });
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <CustomerActivity id={12} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  const button = await screen.findByRole('button', {
    name: 'Раскрыть изменения',
  });
  expect(reveal).not.toHaveBeenCalled();
  expect(screen.queryByText('old@example.com')).not.toBeInTheDocument();
  await userEvent.click(button);
  expect(await screen.findByText('old@example.com')).toBeVisible();
  expect(screen.getByText('new@example.com')).toBeVisible();
  expect(reveal).toHaveBeenCalledWith(12, 'event');
  await userEvent.click(
    screen.getByRole('button', { name: 'Скрыть изменения' }),
  );
  expect(screen.queryByText('old@example.com')).not.toBeInTheDocument();
});

it('does not reveal a late response after the tab has been hidden', async () => {
  vi.spyOn(customersApi, 'activity').mockResolvedValue({
    items: [
      {
        id: 'event',
        occurredAt: '2026-11-24T09:00:00Z',
        action: 'customer.updated',
        actorUserId: 8,
        effectiveUserId: 8,
        actorDisplayName: 'Автор',
        impersonationSessionUuid: null,
        details: { changedFields: ['email'], snapshotId: 'snapshot' },
      },
    ],
    nextCursor: null,
  });
  let finish!: (result: {
    changes: { field: string; from: string; to: string }[];
  }) => void;
  const pending = new Promise<{
    changes: { field: string; from: string; to: string }[];
  }>((resolve) => {
    finish = resolve;
  });
  vi.spyOn(customersApi, 'revealHistory').mockReturnValue(pending);
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <CustomerActivity id={12} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  await userEvent.click(
    await screen.findByRole('button', { name: 'Раскрыть изменения' }),
  );
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
    finish({
      changes: [
        {
          field: 'email',
          from: 'private-old@example.com',
          to: 'private-new@example.com',
        },
      ],
    });
    await pending;
  });
  expect(screen.queryByText('private-old@example.com')).not.toBeInTheDocument();
  expect(screen.queryByText('private-new@example.com')).not.toBeInTheDocument();
});
