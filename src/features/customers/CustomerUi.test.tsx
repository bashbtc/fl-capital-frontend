// @vitest-environment jsdom
import { ApiError } from '@/shared/api/client';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CustomerActionForm, CustomerTextInput } from './CustomerUi';
afterEach(cleanup);
function view(
  onSave: (data: FormData) => Promise<void>,
  defaultValue = '',
  required = true,
) {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { mutations: { retry: false } } })
      }
    >
      <CustomerActionForm onSave={onSave} afterSave={async () => {}}>
        <CustomerTextInput
          name="birthDate"
          label="Дата рождения"
          type="date"
          defaultValue={defaultValue}
          required={required}
        />
      </CustomerActionForm>
    </QueryClientProvider>,
  );
}
it('shows Russian dates and submits only the canonical date-only value', async () => {
  const save = vi
    .fn<(data: FormData) => Promise<void>>()
    .mockResolvedValue(undefined);
  view(save, '2024-02-29');
  expect(screen.getByLabelText('Дата рождения *')).toHaveValue('29.02.2024');
  expect(screen.getByPlaceholderText('ДД.ММ.ГГГГ')).toHaveAttribute(
    'type',
    'text',
  );
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0]![0].get('birthDate')).toBe('2024-02-29');
});
it('blocks impossible dates, highlights them and focuses the field without posting', async () => {
  const save = vi.fn(async () => {});
  view(save);
  const input = screen.getByLabelText('Дата рождения *');
  await userEvent.type(input, '29022025');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(save).not.toHaveBeenCalled();
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Такой даты не существует.',
  );
});
it('supports correcting a date and an optional empty date', async () => {
  const save = vi
    .fn<(data: FormData) => Promise<void>>()
    .mockResolvedValue(undefined);
  view(save, '', false);
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0]![0].get('birthDate')).toBe('');
});

it('highlights a server-reported date field and keeps the entered value for correction', async () => {
  const save = vi
    .fn<(data: FormData) => Promise<void>>()
    .mockRejectedValue(
      new ApiError(400, 'customer_document_dates_invalid', [
        { field: 'birthDate', code: 'invalid_date' },
      ]),
    );
  view(save, '2099-01-01');
  await userEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  await waitFor(() =>
    expect(screen.getByLabelText('Дата рождения *')).toHaveAttribute(
      'aria-invalid',
      'true',
    ),
  );
  expect(screen.getByLabelText('Дата рождения *')).toHaveValue('01.01.2099');
  expect(screen.getByLabelText('Дата рождения *')).toHaveFocus();
});
