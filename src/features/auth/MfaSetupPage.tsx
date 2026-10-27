import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  KeyRound,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/shared/api/client';
import { AuthLayout } from '@/shared/ui/AuthLayout';
import { AuthFeedback } from './AuthFeedback';
import {
  beginMfaEnrollment,
  confirmMfaEnrollment,
  getCurrentUser,
} from './auth-api';
import { useAuth } from './AuthProvider';
import { authErrorMessage } from './messages';

interface SetupKey {
  secret: string;
  qrDataUrl: string | null;
}

export function MfaSetupPage() {
  const { state, leave, forgetSession } = useAuth();
  const navigate = useNavigate();
  const [setupKey, setSetupKey] = useState<SetupKey | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [enrolling, setEnrolling] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const autoStarted = useRef(false);

  async function enrollmentExpired(cause: unknown, checkAccess: boolean) {
    if (!(cause instanceof ApiError) || cause.status !== 401) return false;
    if (checkAccess) {
      try {
        await getCurrentUser();
        return false;
      } catch (probeError) {
        if (!(probeError instanceof ApiError) || probeError.status !== 401)
          throw probeError;
      }
    }
    setSetupKey(null);
    forgetSession('enrollmentExpired');
    navigate('/sign-in', { replace: true });
    return true;
  }

  async function begin() {
    setEnrolling(true);
    setError(null);
    setSetupKey(null);
    setCode('');
    setCopied(false);
    setShowSecret(false);
    try {
      const enrollment = await beginMfaEnrollment();
      let qrDataUrl: string | null = null;
      try {
        const { default: QRCode } = await import('qrcode');
        qrDataUrl = await QRCode.toDataURL(enrollment.uri, {
          width: 240,
          margin: 2,
          errorCorrectionLevel: 'M',
        });
      } catch {
        // The manual secret remains usable if this browser cannot render a QR.
      }
      setSetupKey({ secret: enrollment.secret, qrDataUrl });
    } catch (cause) {
      if (!(await enrollmentExpired(cause, false)))
        setError(authErrorMessage(cause, 'session'));
    } finally {
      setEnrolling(false);
    }
  }

  useEffect(() => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    void begin();
  });

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError('Введите шесть цифр из приложения-аутентификатора.');
      return;
    }
    setConfirming(true);
    setError(null);
    try {
      await confirmMfaEnrollment({ code });
      setSetupKey(null);
      setCode('');
      forgetSession('mfaConfigured');
      navigate('/sign-in', { replace: true });
    } catch (cause) {
      try {
        if (await enrollmentExpired(cause, true)) return;
      } catch (probeError) {
        setError(authErrorMessage(probeError, 'session'));
        return;
      }
      setError(
        cause instanceof ApiError && cause.status === 401
          ? 'Неверный код. Проверьте время на устройстве и попробуйте снова.'
          : authErrorMessage(cause, 'session'),
      );
    } finally {
      setConfirming(false);
    }
  }

  async function copySecret() {
    if (!setupKey) return;
    try {
      await navigator.clipboard.writeText(setupKey.secret);
      setCopied(true);
    } catch {
      setError('Не удалось скопировать ключ. Введите его вручную.');
    }
  }

  async function signOut() {
    setSigningOut(true);
    setError(null);
    try {
      await leave();
      setSetupKey(null);
      navigate('/sign-in', { replace: true });
    } catch (cause) {
      setError(authErrorMessage(cause, 'sign-out'));
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-card__eyebrow">Безопасность аккаунта</div>
      <div className="mt-3 flex items-start gap-3">
        <h1 className="flex-1 text-3xl font-medium tracking-[-0.025em] sm:text-[2.25rem]">
          Настройте двухфакторную защиту
        </h1>
        <ShieldCheck
          className="mt-1 size-7 shrink-0 text-primary"
          aria-hidden="true"
        />
      </div>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Отсканируйте QR-код приложением-аутентификатором, затем введите код из
        него. Это обязательный шаг для входа в кабинет.
      </p>
      <p className="mt-5 rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm break-all">
        {state.user?.email}
      </p>
      {error && <AuthFeedback tone="error">{error}</AuthFeedback>}

      {enrolling ? (
        <div
          role="status"
          className="mt-7 grid min-h-64 place-items-center rounded-2xl border border-border bg-muted/40 text-sm text-muted-foreground"
        >
          Создаём QR-код…
        </div>
      ) : !setupKey ? (
        <Button
          type="button"
          onClick={() => void begin()}
          className="mt-7 h-12 w-full gap-2 rounded-xl px-5 font-bold"
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Повторить загрузку QR-кода
        </Button>
      ) : (
        <div className="mt-7 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold">QR-код для приложения</span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={confirming}
              onClick={() => void begin()}
              aria-label="Обновить QR-код"
              title="Обновить QR-код"
              className="size-9 rounded-xl"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
            </Button>
          </div>
          {setupKey.qrDataUrl && (
            <div className="mx-auto w-fit rounded-2xl border border-border bg-white p-3 shadow-sm">
              <img
                src={setupKey.qrDataUrl}
                alt="QR-код для добавления аккаунта в приложение-аутентификатор"
                width="240"
                height="240"
              />
            </div>
          )}
          {!setupKey.qrDataUrl && (
            <p className="text-sm text-muted-foreground">
              Не удалось показать QR-код. Добавьте аккаунт по ключу вручную.
            </p>
          )}
          <div className="rounded-xl border border-border bg-muted/40 p-3">
            <Button
              type="button"
              variant="ghost"
              aria-expanded={showSecret}
              aria-controls="manual-setup-key"
              onClick={() => setShowSecret((visible) => !visible)}
              className="w-full justify-start text-sm font-semibold"
            >
              <KeyRound className="size-4 text-primary" aria-hidden="true" />
              {showSecret ? 'Скрыть ключ' : 'Показать ключ для ручного ввода'}
            </Button>
            {showSecret && (
              <div id="manual-setup-key" className="px-2 pb-1">
                <code className="mt-2 block break-all rounded-lg bg-card px-3 py-2.5 text-sm tracking-wider select-all">
                  {setupKey.secret}
                </code>
                <Button
                  type="button"
                  variant="ghost"
                  className="mt-2"
                  onClick={() => void copySecret()}
                >
                  <Copy className="size-4" aria-hidden="true" />
                  {copied ? 'Скопировано' : 'Скопировать ключ'}
                </Button>
              </div>
            )}
          </div>
          <form
            className="space-y-4"
            onSubmit={(event) => void confirm(event)}
            noValidate
          >
            <div className="space-y-2.5">
              <Label htmlFor="setup-code" className="text-sm font-semibold">
                Код из приложения
              </Label>
              <Input
                id="setup-code"
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                }
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className="h-12 rounded-xl bg-card px-4 tracking-[0.3em]"
              />
            </div>
            <Button
              type="submit"
              disabled={confirming}
              className="h-12 w-full justify-between rounded-xl px-5 font-bold"
            >
              {confirming ? 'Проверяем код…' : 'Подтвердить код'}
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </form>
          <p className="text-xs leading-5 text-muted-foreground">
            Если обновить страницу или QR-код, предыдущий ключ перестанет
            работать.
          </p>
        </div>
      )}

      <div className="mt-8 border-t border-border pt-5">
        <Button
          type="button"
          variant="ghost"
          disabled={signingOut}
          onClick={() => void signOut()}
          className="text-muted-foreground"
        >
          <LogOut className="size-4" aria-hidden="true" />
          {signingOut ? 'Выходим…' : 'Выйти из аккаунта'}
        </Button>
      </div>
    </AuthLayout>
  );
}
