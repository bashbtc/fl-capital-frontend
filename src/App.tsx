import { lazy, Suspense, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { PasswordCompletionPage } from '@/features/auth/PasswordCompletionPage';
import { SignInPage } from '@/features/auth/SignInPage';
import { authErrorMessage } from '@/features/auth/messages';
import { HomePage } from '@/features/home/HomePage';
import { ThemeProvider } from '@/shared/lib/theme';
import { AppShell } from '@/shared/ui/AppShell';
import './App.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

const MfaSetupPage = lazy(async () => ({
  default: (await import('@/features/auth/MfaSetupPage')).MfaSetupPage,
}));

function LoadingScreen() {
  return (
    <div
      className="grid min-h-svh place-items-center p-6 text-sm text-muted-foreground"
      role="status"
    >
      Проверяем вход…
    </div>
  );
}

function AppRoutes() {
  const { state, retry, leave } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  if (state.status === 'loading') return <LoadingScreen />;
  if (state.status === 'unavailable')
    return (
      <div className="grid min-h-svh place-items-center p-6">
        <div className="max-w-sm space-y-4 text-center">
          <h1 className="text-2xl font-semibold">Сервис недоступен</h1>
          <p className="text-sm text-muted-foreground">
            Не удалось проверить сеанс. Попробуйте снова.
          </p>
          <Button onClick={() => void retry()}>Повторить</Button>
        </div>
      </div>
    );

  if (state.status === 'unauthenticated')
    return (
      <Routes>
        <Route path="/sign-in" element={<SignInPage />} />
        <Route path="/password/complete" element={<PasswordCompletionPage />} />
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
    );

  if (state.status === 'enrollment-required')
    return (
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route path="/mfa/setup" element={<MfaSetupPage />} />
          <Route path="*" element={<Navigate to="/mfa/setup" replace />} />
        </Routes>
      </Suspense>
    );

  const user = state.user;

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await leave();
      navigate('/sign-in', { replace: true });
    } catch (cause) {
      setSignOutError(authErrorMessage(cause, 'sign-out'));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <AppShell
      email={user.email}
      onSignOut={() => void handleSignOut()}
      signingOut={signingOut}
    >
      {signOutError && (
        <Alert variant="destructive" className="mb-6">
          <AlertDescription>{signOutError}</AlertDescription>
        </Alert>
      )}
      <Routes>
        <Route
          path="/"
          element={<HomePage email={user.email} role={user.role.code} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
