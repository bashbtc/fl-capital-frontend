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
import { userKeys } from '@/features/users/user-model';
import { ThemeProvider } from '@/shared/lib/theme';
import { AppShell } from '@/shared/ui/AppShell';
import './App.css';
import {
  ImpersonationBanner,
  OwnSessions,
} from '@/features/impersonation/Impersonation';

const CustomersPage = lazy(async () => ({
  default: (await import('@/features/customers/CustomersPage')).CustomersPage,
}));
const CustomerFormPage = lazy(async () => ({
  default: (await import('@/features/customers/CustomerFormPage'))
    .CustomerFormPage,
}));
const CustomerDetailPage = lazy(async () => ({
  default: (await import('@/features/customers/CustomerDetailPage'))
    .CustomerDetailPage,
}));
const CustomerWorkingGuide = lazy(async () => ({
  default: (await import('@/features/customers/CustomerDetailPage'))
    .CustomerWorkingGuide,
}));
const UsersPage = lazy(async () => ({
  default: (await import('@/features/users/UsersPage')).UsersPage,
}));
const UserDetailPage = lazy(async () => ({
  default: (await import('@/features/users/UserDetailPage')).UserDetailPage,
}));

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
      queryClient.removeQueries({ queryKey: userKeys.all });
      navigate('/sign-in', { replace: true });
    } catch (cause) {
      setSignOutError(authErrorMessage(cause, 'sign-out'));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <AppShell
      key={`${user.userId}:${user.impersonation?.sessionUuid ?? 'own'}`}
      canManageCustomers={
        user.capabilities?.includes('customer.read') === true &&
        !user.impersonation
      }
      email={user.email}
      isAdministrator={
        user.role.code === 'administrator' && !user.impersonation
      }
      onSignOut={() => void handleSignOut()}
      signingOut={signingOut}
    >
      <ImpersonationBanner />
      {signOutError && (
        <Alert variant="destructive" className="mb-6">
          <AlertDescription>{signOutError}</AlertDescription>
        </Alert>
      )}
      <Suspense fallback={<LoadingScreen />}>
        <Routes>
          <Route
            path="/"
            element={
              <>
                <HomePage email={user.email} role={user.role.code} />
                <div className="mt-6">
                  <OwnSessions
                    key={`${user.userId}:${user.impersonation?.sessionUuid ?? 'own'}`}
                  />
                </div>
              </>
            }
          />
          <Route
            path="/users/*"
            element={
              user.role.code === 'administrator' && !user.impersonation ? (
                <Routes>
                  <Route index element={<UsersPage />} />
                  <Route path=":userId" element={<UserDetailPage />} />
                  <Route path="*" element={<Navigate to="/users" replace />} />
                </Routes>
              ) : (
                <div role="alert" className="space-y-3">
                  <h1 className="text-3xl font-medium">Нет доступа</h1>
                  <p className="text-muted-foreground">
                    Этот раздел доступен только администратору.
                  </p>
                </div>
              )
            }
          />
          <Route
            path="/clients/*"
            element={
              user.capabilities?.includes('customer.read') &&
              !user.impersonation ? (
                <Routes>
                  <Route index element={<CustomersPage />} />
                  <Route path="new" element={<CustomerFormPage />} />
                  <Route path=":customerId" element={<CustomerDetailPage />} />
                  <Route
                    path=":customerId/edit"
                    element={<CustomerFormPage />}
                  />
                </Routes>
              ) : (
                <p role="alert">Нет доступа к управлению клиентами.</p>
              )
            }
          />
          <Route
            path="/instructions"
            element={
              user.capabilities?.includes('customer.read') &&
              !user.impersonation ? (
                <CustomerWorkingGuide />
              ) : (
                <p role="alert">Нет доступа.</p>
              )
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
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
