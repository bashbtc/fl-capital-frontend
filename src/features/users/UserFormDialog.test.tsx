// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router';
import { UserFormDialog } from './UserFormDialog';
import { ApiError } from '@/shared/api/client';

afterEach(cleanup);
describe('UserFormDialog', () => {
  it.each(['Фамилия', 'Имя', 'Отчество'])(
    'does not submit with missing %s',
    async (missing) => {
      const save = vi.fn();
      render(
        <MemoryRouter>
          <UserFormDialog open onOpenChange={vi.fn()} onSave={save} />
        </MemoryRouter>,
      );
      for (const field of ['Фамилия', 'Имя', 'Отчество'])
        if (field !== missing)
          await userEvent.type(screen.getByLabelText(field), 'Test');
      await userEvent.type(
        screen.getByLabelText('Электронная почта'),
        'test@example.com',
      );
      await userEvent.click(screen.getByRole('button', { name: 'Создать' }));
      expect(save).not.toHaveBeenCalled();
    },
  );

  it('retains duplicate-email input without closing the form', async () => {
    const close = vi.fn();
    render(
      <MemoryRouter>
        <UserFormDialog
          open
          onOpenChange={close}
          onSave={vi
            .fn()
            .mockRejectedValue(new ApiError(409, 'user_email_reserved'))}
        />
      </MemoryRouter>,
    );
    for (const field of ['Фамилия', 'Имя', 'Отчество'])
      await userEvent.type(screen.getByLabelText(field), 'Test');
    await userEvent.type(
      screen.getByLabelText('Электронная почта'),
      'test@example.com',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Создать' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Эта электронная почта уже используется',
    );
    expect(screen.getByLabelText('Электронная почта')).toHaveValue(
      'test@example.com',
    );
    expect(close).not.toHaveBeenCalled();
  });
});
