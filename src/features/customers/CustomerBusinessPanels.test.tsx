// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { useState } from 'react';
import { CustomerQuestionnaire, CustomerNotes } from './CustomerBusinessPanels';
import { customersApi, type Customer } from './customer-api';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function wrapper(children: React.ReactNode) {
  return render(
    <MemoryRouter>
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        {children}
      </QueryClientProvider>
    </MemoryRouter>,
  );
}
describe('CustomerQuestionnaire', () => {
  function Form() {
    const [version, setVersion] = useState(1);
    return (
      <CustomerQuestionnaire
        customer={{ customerId: 12, questionnaire: { version } } as Customer}
        afterSave={async () => {
          setVersion((value) => value + 1);
        }}
      />
    );
  }
  it('keeps the green confirmation after refetch remounts the form, and clears it when edited', async () => {
    vi.spyOn(customersApi, 'questionnaire').mockResolvedValue(undefined);
    wrapper(<Form />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Деятельность клиента'), 'Торговля');
    await user.click(screen.getByRole('button', { name: 'Сохранить анкету' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Анкета сохранена',
    );
    expect(screen.getByRole('status')).toHaveClass('text-emerald-700');
    await user.type(screen.getByLabelText('Цель покупки'), 'Сбережения');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
  it('shows an error without a success confirmation when saving fails', async () => {
    vi.spyOn(customersApi, 'questionnaire').mockRejectedValue(
      new Error('private failure'),
    );
    wrapper(<Form />);
    await userEvent.click(
      screen.getByRole('button', { name: 'Сохранить анкету' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не удалось сохранить данные',
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText('private failure')).not.toBeInTheDocument();
  });
});
describe('CustomerNotes', () => {
  it('links the full author name to the correct profile and handles a deleted author', async () => {
    vi.spyOn(customersApi, 'notes').mockResolvedValue({
      items: [
        {
          customerNoteId: 1,
          customerId: 12,
          text: 'Комментарий',
          createdBy: 8,
          authorDisplayName: 'Иванов Иван Иванович',
          createdAt: '2026-11-24T09:00:00Z',
          updatedAt: '2026-11-24T09:00:00Z',
        },
        {
          customerNoteId: 2,
          customerId: 12,
          text: 'Старый комментарий',
          createdBy: 9,
          authorDisplayName: null,
          createdAt: '2026-11-24T09:00:00Z',
          updatedAt: '2026-11-24T09:00:00Z',
        },
      ],
      nextCursor: null,
    });
    wrapper(<CustomerNotes id={12} afterSave={async () => {}} />);
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: 'Иванов Иван Иванович' }),
      ).toHaveAttribute('href', '/users/8'),
    );
    expect(screen.getByText(/Сотрудник удалён/)).toBeVisible();
    expect(screen.queryByText(/Сотрудник ID/)).not.toBeInTheDocument();
  });
});
