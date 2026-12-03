// @vitest-environment jsdom
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import App from '@/App';
import {
  ApiError,
  apiRequest,
  setImpersonationContext,
} from '@/shared/api/client';
import { protectedRequest, restoreSession } from './auth-api';

const api = 'http://localhost:3000';
const user = {
  userId: 1,
  email: 'test@example.ru',
  role: { roleId: 2, code: 'user', name: 'User' },
  sessionUuid: 'test-session',
  mfaEnrollmentRequired: false,
};
const unauthorized = () =>
  HttpResponse.json({ errorCode: 'invalid_credentials' }, { status: 401 });
const server = setupServer(
  http.get(`${api}/auth/me`, unauthorized),
  http.post(`${api}/auth/refresh`, unauthorized),
  http.post(`${api}/auth/mfa/enroll`, () =>
    HttpResponse.json(
      { secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/test' },
      { status: 201 },
    ),
  ),
);

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  server.listen();
});
afterEach(() => {
  cleanup();
  setImpersonationContext(undefined);
  server.resetHandlers();
  window.history.replaceState(null, '', '/');
});
afterAll(() => server.close());

async function enterCredentials() {
  await userEvent.type(screen.getByLabelText('Электронная почта'), user.email);
  await userEvent.type(screen.getByLabelText('Пароль'), 'correct-password');
  await userEvent.click(screen.getByRole('button', { name: 'Войти' }));
}

describe('authentication screens', () => {
  it('redirects an unauthenticated visitor without showing private content', async () => {
    render(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Проверяем вход');
    expect(
      await screen.findByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in');
    expect(screen.queryByText(user.email)).not.toBeInTheDocument();
  });

  it('signs in and signs out, clearing the protected view', async () => {
    server.use(
      http.post(`${api}/auth/sign-in`, async ({ request }) => {
        expect(await request.json()).toEqual({
          email: user.email,
          password: 'correct-password',
        });
        return HttpResponse.json({ user });
      }),
      http.post(
        `${api}/auth/sign-out`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Войти в кабинет' });
    await enterCredentials();
    expect(
      await screen.findByRole('heading', { name: 'Добро пожаловать' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(user.email, { selector: 'dd' }),
    ).toBeInTheDocument();
    await userEvent.click(
      within(screen.getByRole('complementary')).getByRole('button', {
        name: 'Выйти',
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in');
  });

  it('routes a password-only sign-in to MFA setup without the application shell', async () => {
    const enrollmentUser = { ...user, mfaEnrollmentRequired: true };
    server.use(
      http.post(`${api}/auth/sign-in`, () =>
        HttpResponse.json({ user: enrollmentUser }),
      ),
      http.post(`${api}/auth/mfa/enroll`, () =>
        HttpResponse.json(
          {
            secret: 'JBSWY3DPEHPK3PXP',
            uri: 'otpauth://totp/FL%20Capital:test@example.ru?secret=JBSWY3DPEHPK3PXP',
          },
          { status: 201 },
        ),
      ),
      http.post(`${api}/auth/mfa/confirm`, async ({ request }) => {
        expect(await request.json()).toEqual({ code: '123456' });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Войти в кабинет' });
    await enterCredentials();
    expect(
      await screen.findByRole('heading', {
        name: 'Настройте двухфакторную защиту',
      }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/mfa/setup');
    expect(
      screen.queryByRole('heading', { name: 'Добро пожаловать' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Обновить QR-код' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('JBSWY3DPEHPK3PXP')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Код из приложения')).not.toHaveAttribute(
      'placeholder',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Показать ключ для ручного ввода' }),
    );
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Скрыть ключ' }));
    expect(screen.queryByText('JBSWY3DPEHPK3PXP')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Код из приложения'), '123456');
    await userEvent.click(
      screen.getByRole('button', { name: 'Подтвердить код' }),
    );
    expect(
      await screen.findByText(
        'Двухфакторная защита настроена. Войдите с паролем и кодом из приложения.',
      ),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in');
  });

  it('restores an enrollment-only session to setup after loading the page', async () => {
    server.use(
      http.get(`${api}/auth/me`, () =>
        HttpResponse.json({ user: { ...user, mfaEnrollmentRequired: true } }),
      ),
    );
    render(<App />);
    expect(
      await screen.findByRole('heading', {
        name: 'Настройте двухфакторную защиту',
      }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/mfa/setup');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('signs out from the enrollment-only screen', async () => {
    server.use(
      http.get(`${api}/auth/me`, () =>
        HttpResponse.json({ user: { ...user, mfaEnrollmentRequired: true } }),
      ),
      http.post(
        `${api}/auth/sign-out`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    render(<App />);
    await screen.findByRole('heading', {
      name: 'Настройте двухфакторную защиту',
    });
    await userEvent.click(
      screen.getByRole('button', { name: 'Выйти из аккаунта' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Войти в кабинет' }),
    ).toBeInTheDocument();
  });

  it('keeps an incorrect setup code on the setup screen', async () => {
    server.use(
      http.get(`${api}/auth/me`, () =>
        HttpResponse.json({ user: { ...user, mfaEnrollmentRequired: true } }),
      ),
      http.post(`${api}/auth/mfa/enroll`, () =>
        HttpResponse.json(
          { secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/test' },
          { status: 201 },
        ),
      ),
      http.post(`${api}/auth/mfa/confirm`, () =>
        HttpResponse.json({}, { status: 401 }),
      ),
    );
    render(<App />);
    await screen.findByRole('heading', {
      name: 'Настройте двухфакторную защиту',
    });
    await screen.findByRole('button', { name: 'Обновить QR-код' });
    await userEvent.type(screen.getByLabelText('Код из приложения'), '123456');
    await userEvent.click(
      screen.getByRole('button', { name: 'Подтвердить код' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Неверный код');
    expect(window.location.pathname).toBe('/mfa/setup');
  });

  it('returns to sign-in when the enrollment access session expires', async () => {
    server.use(
      http.get(`${api}/auth/me`, () =>
        HttpResponse.json({ user: { ...user, mfaEnrollmentRequired: true } }),
      ),
      http.post(`${api}/auth/mfa/enroll`, () =>
        HttpResponse.json({}, { status: 401 }),
      ),
    );
    render(<App />);
    expect(
      await screen.findByText(
        'Время настройки истекло. Войдите снова, чтобы продолжить.',
      ),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/sign-in');
  });

  it('shows a consistent, step-specific error for invalid credentials', async () => {
    server.use(http.post(`${api}/auth/sign-in`, unauthorized));
    render(<App />);
    await screen.findByRole('heading', { name: 'Войти в кабинет' });
    await enterCredentials();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не удалось войти. Проверьте почту и пароль.',
    );
    expect(screen.getByLabelText('Электронная почта')).toHaveValue(user.email);
  });

  it('keeps the dashboard visible when sign-out fails', async () => {
    server.use(
      http.get(`${api}/auth/me`, () => HttpResponse.json({ user })),
      http.post(`${api}/auth/sign-out`, () =>
        HttpResponse.json({}, { status: 503 }),
      ),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Добро пожаловать' });
    await userEvent.click(
      within(screen.getByRole('complementary')).getByRole('button', {
        name: 'Выйти',
      }),
    );
    expect(
      await screen.findByText(
        'Сервис временно недоступен. Попробуйте ещё раз позже.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Добро пожаловать' }),
    ).toBeInTheDocument();
  });

  it('resubmits credentials with a six-digit TOTP code', async () => {
    let requests = 0;
    server.use(
      http.post(`${api}/auth/sign-in`, async ({ request }) => {
        requests += 1;
        const body = await request.json();
        if (requests === 1)
          return HttpResponse.json(
            { errorCode: 'mfa_required' },
            { status: 401 },
          );
        expect(body).toEqual({
          email: user.email,
          password: 'correct-password',
          totpCode: '123456',
        });
        return HttpResponse.json({ user });
      }),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Войти в кабинет' });
    await enterCredentials();
    expect(
      await screen.findByRole('heading', { name: 'Подтвердите вход' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(user.email)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Код подтверждения')).not.toHaveAttribute(
      'placeholder',
    );
    await userEvent.type(screen.getByLabelText('Код подтверждения'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Подтвердить' }));
    expect(
      await screen.findByRole('heading', { name: 'Добро пожаловать' }),
    ).toBeInTheDocument();
    expect(requests).toBe(2);
  });

  it('keeps a failed authenticator code on the code step', async () => {
    server.use(
      http.post(`${api}/auth/sign-in`, async ({ request }) => {
        const body = (await request.json()) as { totpCode?: string };
        return body.totpCode === '654321'
          ? HttpResponse.json({ user })
          : HttpResponse.json({ errorCode: 'mfa_required' }, { status: 401 });
      }),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Войти в кабинет' });
    await enterCredentials();
    await screen.findByRole('heading', { name: 'Подтвердите вход' });
    await userEvent.type(screen.getByLabelText('Код подтверждения'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Подтвердить' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Не удалось подтвердить вход. Проверьте код и попробуйте снова.',
    );
    expect(screen.getByLabelText('Код подтверждения')).toHaveValue('');
    expect(screen.getByLabelText('Код подтверждения')).toHaveFocus();
    await userEvent.type(screen.getByLabelText('Код подтверждения'), '654321');
    await userEvent.click(screen.getByRole('button', { name: 'Подтвердить' }));
    expect(
      await screen.findByRole('heading', { name: 'Добро пожаловать' }),
    ).toBeInTheDocument();
  });

  it('completes a temporary password and returns to sign-in', async () => {
    server.use(
      http.post(`${api}/auth/sign-in`, () =>
        HttpResponse.json(
          { errorCode: 'password_change_required' },
          { status: 409 },
        ),
      ),
      http.post(`${api}/auth/password/complete`, async ({ request }) => {
        expect(await request.json()).toEqual({
          email: user.email,
          temporaryPassword: 'temporary-password',
          newPassword: 'new-password-123',
        });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    render(<App />);
    await screen.findByRole('heading', { name: 'Войти в кабинет' });
    await enterCredentials();
    expect(
      await screen.findByRole('heading', { name: 'Сменить временный пароль' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Электронная почта')).toHaveValue(user.email);
    await userEvent.type(
      screen.getByLabelText('Временный пароль'),
      'temporary-password',
    );
    await userEvent.type(
      screen.getByLabelText('Новый пароль'),
      'new-password-123',
    );
    await userEvent.type(
      screen.getByLabelText('Повторите новый пароль'),
      'new-password-123',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Сменить пароль' }),
    );
    expect(
      await screen.findByText('Пароль изменён. Войдите с новым паролем.'),
    ).toBeInTheDocument();
  });

  it('shows a retryable unavailable state instead of a sign-in error', async () => {
    server.use(
      http.get(`${api}/auth/me`, () => HttpResponse.json({}, { status: 503 })),
    );
    render(<App />);
    expect(
      await screen.findByRole('heading', { name: 'Сервис недоступен' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Повторить' }),
    ).toBeInTheDocument();
  });
});

describe('API session boundary', () => {
  it('restores an expired access cookie with one refresh', async () => {
    let refreshes = 0;
    server.use(
      http.post(`${api}/auth/refresh`, () => {
        refreshes += 1;
        return HttpResponse.json({ user });
      }),
    );
    expect(await restoreSession()).toEqual(user);
    expect(refreshes).toBe(1);
  });

  it('shares a single refresh across concurrent attempts', async () => {
    let refreshes = 0;
    let authenticated = false;
    server.use(
      http.get(`${api}/auth/me`, () =>
        authenticated ? HttpResponse.json({ user }) : unauthorized(),
      ),
      http.post(`${api}/auth/refresh`, () => {
        refreshes += 1;
        authenticated = true;
        return HttpResponse.json({ user });
      }),
    );
    const results = await Promise.all([restoreSession(), restoreSession()]);
    expect(results).toEqual([user, user]);
    expect(refreshes).toBe(1);
  });

  it('ends a session on refresh 401 but preserves a 503 as unavailable', async () => {
    expect(await restoreSession()).toBeNull();
    server.use(
      http.post(`${api}/auth/refresh`, () =>
        HttpResponse.json({}, { status: 503 }),
      ),
    );
    await expect(restoreSession()).rejects.toMatchObject({ status: 503 });
  });

  it('does not refresh when an operation-specific 401 occurs with valid access', async () => {
    const request = vi.fn().mockRejectedValue(new ApiError(401));
    server.use(http.get(`${api}/auth/me`, () => HttpResponse.json({ user })));
    await expect(protectedRequest(request)).rejects.toMatchObject({
      status: 401,
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('does not retry an expired request if the account context changes during refresh', async () => {
    setImpersonationContext('previous-mode');
    const request = vi.fn().mockRejectedValue(new ApiError(401));
    server.use(
      http.post(`${api}/auth/refresh`, () => {
        setImpersonationContext(undefined);
        return HttpResponse.json({ user });
      }),
    );
    await expect(protectedRequest(request)).rejects.toMatchObject({
      status: 409,
      errorCode: 'impersonation_context_changed',
    });
    expect(request).toHaveBeenCalledOnce();
  });

  it('treats 204 as empty', async () => {
    server.use(
      http.post(
        `${api}/auth/sign-out`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    await expect(
      apiRequest<void>('/auth/sign-out', { method: 'POST' }),
    ).resolves.toBeUndefined();
  });

  it('sends credentials with each request', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    try {
      await apiRequest<void>('/auth/sign-out', { method: 'POST' });
      expect(fetchSpy).toHaveBeenCalledWith(
        `${api}/auth/sign-out`,
        expect.objectContaining({ credentials: 'include' }),
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
