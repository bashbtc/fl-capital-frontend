import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/shared/api/client';
import { AuthLayout } from '@/shared/ui/AuthLayout';
import { AuthFeedback } from './AuthFeedback';
import { signIn } from './auth-api';
import { useAuth } from './AuthProvider';
import { authErrorMessage } from './messages';

const schema = z.object({
  email: z.email('Введите корректный адрес почты.'),
  password: z.string().min(1, 'Введите пароль.'),
  totpCode: z.string().optional(),
});
type Values = z.infer<typeof schema>;

export function SignInPage() {
  const [step, setStep] = useState<'password' | 'totp'>('password');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { acceptUser, notice: authNotice, clearNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [notice] = useState(() => {
    const state = location.state as { passwordCompleted?: boolean } | null;
    if (state?.passwordCompleted)
      return 'Пароль изменён. Войдите с новым паролем.';
    if (authNotice === 'mfaConfigured')
      return 'Двухфакторная защита настроена. Войдите с паролем и кодом из приложения.';
    if (authNotice === 'enrollmentExpired')
      return 'Время настройки истекло. Войдите снова, чтобы продолжить.';
    return null;
  });

  useEffect(() => {
    clearNotice();
    if (location.state) {
      // Keep the notice on this render, but remove it from browser history.
      navigate(
        {
          pathname: location.pathname,
          search: location.search,
          hash: location.hash,
        },
        { replace: true, state: null },
      );
    }
  }, [
    clearNotice,
    location.pathname,
    location.search,
    location.hash,
    location.state,
    navigate,
  ]);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '', totpCode: '' },
  });

  async function submit(values: Values) {
    setError(null);
    if (step === 'totp' && !/^\d{6}$/.test(values.totpCode ?? '')) {
      form.setError('totpCode', {
        message: 'Введите шесть цифр из приложения.',
      });
      return;
    }
    try {
      const user = await signIn({
        email: values.email,
        password: values.password,
        ...(step === 'totp' ? { totpCode: values.totpCode } : {}),
      });
      form.reset();
      acceptUser(user);
      navigate(user.mfaEnrollmentRequired ? '/mfa/setup' : '/', {
        replace: true,
      });
    } catch (cause) {
      if (
        step === 'password' &&
        cause instanceof ApiError &&
        cause.errorCode === 'mfa_required'
      ) {
        setStep('totp');
        setError(null);
      } else if (
        cause instanceof ApiError &&
        cause.errorCode === 'password_change_required'
      ) {
        form.reset();
        navigate('/password/complete', {
          replace: true,
          state: { email: values.email },
        });
      } else {
        if (
          step === 'totp' &&
          cause instanceof ApiError &&
          cause.status === 401
        ) {
          form.setValue('totpCode', '');
          form.setFocus('totpCode');
        }
        setError(
          step === 'totp' && cause instanceof ApiError && cause.status === 401
            ? 'Не удалось подтвердить вход. Проверьте код и попробуйте снова.'
            : authErrorMessage(cause, 'sign-in'),
        );
      }
    }
  }

  function cancelTotp() {
    form.reset();
    setError(null);
    setShowPassword(false);
    setStep('password');
  }

  return (
    <AuthLayout>
      <div className="auth-card__eyebrow">Добро пожаловать</div>
      <h1 className="mt-3 text-3xl font-medium tracking-[-0.025em] sm:text-[2.25rem]">
        {step === 'totp' ? 'Подтвердите вход' : 'Войти в кабинет'}
      </h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        {step === 'totp'
          ? 'Введите код из приложения-аутентификатора.'
          : 'Введите данные аккаунта, чтобы продолжить работу.'}
      </p>
      {notice && step === 'password' && (
        <AuthFeedback tone="success">{notice}</AuthFeedback>
      )}
      {error && <AuthFeedback tone="error">{error}</AuthFeedback>}
      <form
        className="mt-9 space-y-5"
        onSubmit={form.handleSubmit(submit)}
        noValidate
      >
        {step === 'password' ? (
          <>
            <div className="space-y-2.5">
              <Label htmlFor="email" className="text-sm font-semibold">
                Электронная почта
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="name@company.ru"
                className="h-12 rounded-xl bg-card px-4"
                aria-invalid={!!form.formState.errors.email}
                aria-describedby={
                  form.formState.errors.email ? 'email-error' : undefined
                }
                {...form.register('email')}
              />
              {form.formState.errors.email && (
                <p id="email-error" className="text-xs text-destructive">
                  {form.formState.errors.email.message}
                </p>
              )}
            </div>
            <div className="space-y-2.5">
              <Label htmlFor="password" className="text-sm font-semibold">
                Пароль
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Введите пароль"
                  className="h-12 rounded-xl bg-card pl-4 pr-12"
                  aria-invalid={!!form.formState.errors.password}
                  aria-describedby={
                    form.formState.errors.password
                      ? 'password-error'
                      : undefined
                  }
                  {...form.register('password')}
                />
                <button
                  type="button"
                  className="absolute inset-y-1 right-1 flex w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={
                    showPassword ? 'Скрыть пароль' : 'Показать пароль'
                  }
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? (
                    <EyeOff className="size-5" aria-hidden="true" />
                  ) : (
                    <Eye className="size-5" aria-hidden="true" />
                  )}
                </button>
              </div>
              {form.formState.errors.password && (
                <p id="password-error" className="text-xs text-destructive">
                  {form.formState.errors.password.message}
                </p>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-2.5">
            <Label htmlFor="totpCode" className="text-sm font-semibold">
              Код подтверждения
            </Label>
            <Input
              id="totpCode"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="h-12 rounded-xl bg-card px-4 tracking-[0.3em]"
              aria-invalid={!!form.formState.errors.totpCode}
              aria-describedby={
                form.formState.errors.totpCode ? 'totp-error' : undefined
              }
              {...form.register('totpCode')}
            />
            {form.formState.errors.totpCode && (
              <p id="totp-error" className="text-xs text-destructive">
                {form.formState.errors.totpCode.message}
              </p>
            )}
          </div>
        )}
        <Button
          type="submit"
          disabled={form.formState.isSubmitting}
          className="mt-2 h-12 w-full justify-between rounded-xl px-5 text-sm font-bold shadow-md shadow-primary/15"
        >
          {form.formState.isSubmitting
            ? 'Проверяем…'
            : step === 'totp'
              ? 'Подтвердить'
              : 'Войти'}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
        {step === 'totp' && (
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={cancelTotp}
          >
            Начать заново
          </Button>
        )}
      </form>
      <p className="mt-8 border-t border-border pt-6 text-xs leading-5 text-muted-foreground">
        Доступ предоставляется администратором FL Capital.
      </p>
    </AuthLayout>
  );
}
