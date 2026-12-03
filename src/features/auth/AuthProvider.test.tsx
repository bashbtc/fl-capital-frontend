// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, act, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { restoreSession } from './auth-api';
import { AuthProvider, useAuth } from './AuthProvider';

vi.mock('./auth-api', () => ({
  restoreSession: vi.fn().mockResolvedValue(null),
  signOut: vi.fn().mockResolvedValue(undefined),
}));
afterEach(cleanup);

function Probe() {
  const auth = useAuth();
  return (
    <>
      <span>{auth.state.status}</span>
      <button
        onClick={() =>
          auth.acceptUser({
            userId: 2,
            email: 'new@example.com',
            role: { roleId: 1, code: 'administrator', name: 'Administrator' },
            sessionUuid: 'test-session',
            mfaEnrollmentRequired: false,
          })
        }
      >
        Accept account
      </button>
      <button onClick={() => void auth.leave()}>Sign out</button>
    </>
  );
}

describe('AuthProvider protected cache lifecycle', () => {
  it.each(['expired', 'revoked'] as const)(
    'clears protected customer data when access is %s',
    async (change) => {
      const client = new QueryClient();
      vi.mocked(restoreSession).mockResolvedValueOnce(null);
      render(
        <QueryClientProvider client={client}>
          <AuthProvider>
            <Probe />
          </AuthProvider>
        </QueryClientProvider>,
      );
      await screen.findByText('unauthenticated');
      await userEvent.click(
        screen.getByRole('button', { name: 'Accept account' }),
      );
      client.setQueryData(['customers', 123], { restricted: true });
      vi.mocked(restoreSession).mockResolvedValueOnce(
        change === 'expired'
          ? null
          : {
              userId: 2,
              email: 'new@example.com',
              role: { roleId: 2, code: 'user', name: 'User' },
              sessionUuid: 'test-session',
              mfaEnrollmentRequired: false,
              capabilities: [],
            },
      );
      act(() => window.dispatchEvent(new Event('focus')));
      await waitFor(() => expect(client.getQueryCache().getAll()).toEqual([]));
      if (change === 'expired')
        expect(screen.getByText('unauthenticated')).toBeInTheDocument();
    },
  );

  it('clears the previous account cache when accepting a new account', async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </QueryClientProvider>,
    );
    await screen.findByText('unauthenticated');
    client.setQueryData(['users', 'detail', 123], { restricted: true });
    await userEvent.click(
      screen.getByRole('button', { name: 'Accept account' }),
    );
    expect(client.getQueryData(['users', 'detail', 123])).toBeUndefined();
    expect(screen.getByText('authenticated')).toBeInTheDocument();
  });
  it('clears user detail, session, and activity caches after sign-out', async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <AuthProvider>
          <Probe />
        </AuthProvider>
      </QueryClientProvider>,
    );
    await screen.findByText('unauthenticated');
    await userEvent.click(
      screen.getByRole('button', { name: 'Accept account' }),
    );
    for (const resource of ['detail', 'sessions', 'activity'])
      client.setQueryData(['users', resource, 123], { restricted: true });
    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('unauthenticated')).toBeInTheDocument();
    expect(client.getQueryCache().getAll()).toEqual([]);
  });
});
