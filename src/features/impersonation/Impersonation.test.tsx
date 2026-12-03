// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router';
import { ImpersonationBanner, StartImpersonationButton } from './Impersonation';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  acceptUser: vi.fn(),
  start: vi.fn(),
  end: vi.fn(),
}));
vi.mock('@/features/auth/AuthProvider', () => ({ useAuth: mocks.useAuth }));
vi.mock('@/features/auth/auth-api', () => ({
  startImpersonation: mocks.start,
  endImpersonation: mocks.end,
  protectedRequest: (run: () => Promise<unknown>) => run(),
}));

const mode = {
  sessionUuid: '019535d9-3df7-79fb-b466-fa907fa17f9e',
  actorUserId: 1,
  actorEmail: 'admin@example.com',
  targetUserId: 2,
  targetEmail: 'user@example.com',
  expiresAt: new Date(Date.now() + 600000).toISOString(),
  ended: false,
};
beforeEach(() => {
  vi.resetAllMocks();
  mocks.useAuth.mockReturnValue({
    state: {
      status: 'authenticated',
      user: { userId: 2, impersonation: mode },
    },
    acceptUser: mocks.acceptUser,
  });
});
afterEach(cleanup);

describe('administrator impersonation controls', () => {
  it('confirms entry without asking for a reason or extra authentication', async () => {
    mocks.start.mockResolvedValue({ userId: 2, impersonation: mode });
    render(
      <MemoryRouter>
        <StartImpersonationButton userId="2" name="Иван Иванов" />
      </MemoryRouter>,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Войти от имени пользователя' }),
    );
    expect(screen.getByRole('dialog')).toHaveTextContent('до 15 минут');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Начать работу' }),
    );
    expect(mocks.start).toHaveBeenCalledWith(2);
    expect(mocks.acceptUser).toHaveBeenCalledWith({
      userId: 2,
      impersonation: mode,
    });
  });
  it('keeps the dialog available when the server refuses entry', async () => {
    mocks.start.mockRejectedValue(new Error('denied'));
    render(
      <MemoryRouter>
        <StartImpersonationButton userId="2" name="Иван Иванов" />
      </MemoryRouter>,
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Войти от имени пользователя' }),
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Начать работу' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не удалось начать',
    );
    expect(mocks.acceptUser).not.toHaveBeenCalled();
  });
  it('shows both identities and restores only the identity returned by the backend', async () => {
    const original = { userId: 1 };
    mocks.end.mockResolvedValue(original);
    render(
      <MemoryRouter>
        <ImpersonationBanner />
      </MemoryRouter>,
    );
    const banner = screen.getByRole('status', {
      name: 'Работа от имени пользователя',
    });
    expect(banner).toHaveTextContent('admin@example.com');
    expect(banner).toHaveTextContent('user@example.com');
    await userEvent.click(
      screen.getByRole('button', { name: 'Вернуться в свой аккаунт' }),
    );
    expect(mocks.end).toHaveBeenCalledOnce();
    expect(mocks.acceptUser).toHaveBeenCalledWith(original);
  });
  it('keeps an explicit return available after expiry and after a failed exit', async () => {
    mocks.useAuth.mockReturnValue({
      state: { user: { userId: 2, impersonation: { ...mode, ended: true } } },
      acceptUser: mocks.acceptUser,
    });
    mocks.end.mockRejectedValue(new Error('unavailable'));
    render(
      <MemoryRouter>
        <ImpersonationBanner />
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Дальнейшие действия недоступны',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Вернуться в свой аккаунт' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не удалось вернуться',
    );
    expect(
      screen.getByRole('button', { name: 'Вернуться в свой аккаунт' }),
    ).toBeEnabled();
    expect(mocks.acceptUser).not.toHaveBeenCalled();
  });
});
