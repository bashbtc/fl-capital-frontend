import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Dialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  endImpersonation,
  protectedRequest,
  startImpersonation,
} from '@/features/auth/auth-api';
import { apiRequest } from '@/shared/api/client';
import type { SessionResponseDto } from '@/shared/api/generated';
import { formatDateTime } from '@/shared/lib/date-time';

export function StartImpersonationButton({
  userId,
  name,
}: {
  userId: string;
  name: string;
}) {
  const { acceptUser } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  async function start() {
    setPending(true);
    setError(false);
    try {
      const user = await startImpersonation(Number(userId));
      acceptUser(user);
      navigate('/', { replace: true });
    } catch {
      setError(true);
      setPending(false);
    }
  }
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!pending) setOpen(next);
      }}
    >
      <Dialog.Trigger asChild>
        <Button variant="outline">Войти от имени пользователя</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl">
          <Dialog.Title className="text-2xl font-semibold">
            Войти как {name}?
          </Dialog.Title>
          <Dialog.Description className="mt-3 text-sm leading-6 text-muted-foreground">
            Вы будете работать с правами этого пользователя до 15 минут. Начало,
            выполненные действия и завершение появятся в истории обоих профилей.
            Изменение пароля, 2FA и управление доступом недоступны.
          </Dialog.Description>
          {error && (
            <p role="alert" className="mt-4 text-sm text-destructive">
              Не удалось начать работу от имени пользователя. Проверьте
              доступность аккаунта и попробуйте снова.
            </p>
          )}
          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => setOpen(false)}
            >
              Отмена
            </Button>
            <Button disabled={pending} onClick={() => void start()}>
              {pending ? 'Входим…' : 'Начать работу'}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ImpersonationBanner() {
  const { state, acceptUser } = useAuth();
  const mode = state.user?.impersonation;
  const navigate = useNavigate();
  const [now, setNow] = useState(Date.now);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!mode) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [mode]);
  if (!mode) return null;
  const seconds = Math.max(
    0,
    Math.ceil((Date.parse(mode.expiresAt) - now) / 1000),
  );
  const expired = mode.ended || seconds === 0;
  async function end() {
    setPending(true);
    setError(false);
    try {
      const user = await endImpersonation();
      acceptUser(user);
      navigate(`/users/${mode!.targetUserId}`, { replace: true });
    } catch {
      setError(true);
      setPending(false);
    }
  }
  return (
    <section
      role="status"
      aria-label="Работа от имени пользователя"
      className="sticky top-0 z-40 mb-6 rounded-2xl border border-amber-500/50 bg-amber-50 p-4 text-amber-950 shadow-sm dark:bg-amber-950 dark:text-amber-50"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">
            {expired
              ? 'Работа от имени пользователя завершена'
              : 'Вы работаете от имени пользователя'}
          </p>
          <p className="mt-1 break-all text-sm">
            {mode.targetEmail} · ID: {mode.targetUserId}
          </p>
          <p className="mt-1 break-all text-xs">
            Администратор: {mode.actorEmail} · ID: {mode.actorUserId}
          </p>
          <p className="mt-1 text-xs">
            {expired
              ? 'Дальнейшие действия недоступны. Вернитесь в свой аккаунт.'
              : `Осталось ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}. Действия сохраняются в истории обоих профилей.`}
          </p>
        </div>
        <Button disabled={pending} onClick={() => void end()}>
          {pending ? 'Возвращаемся…' : 'Вернуться в свой аккаунт'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm">
          Не удалось вернуться в свой аккаунт. Повторите попытку или выйдите из
          системы.
        </p>
      )}
    </section>
  );
}

export function OwnSessions() {
  const { state } = useAuth();
  const mode = state.user?.impersonation;
  const [sessions, setSessions] = useState<SessionResponseDto[] | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  async function load() {
    setPending(true);
    setError(false);
    try {
      setSessions(
        await protectedRequest(() =>
          apiRequest<SessionResponseDto[]>('/sessions'),
        ),
      );
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }
  return (
    <section
      aria-label="Мои сеансы"
      className="rounded-3xl border border-border bg-card p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Мои сеансы</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Активные входы в текущий аккаунт.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={pending || Boolean(mode?.ended)}
          onClick={() => void load()}
        >
          {pending ? 'Загружаем…' : 'Показать мои сеансы'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          Не удалось загрузить сеансы. Если режим завершился, вернитесь в свой
          аккаунт.
        </p>
      )}
      {sessions && (
        <div className="mt-4 text-sm">
          <p role="status">Активных сеансов: {sessions.length}</p>
          <ul className="mt-3 space-y-2">
            {sessions.map((session) => (
              <li
                className="break-words rounded-xl bg-muted p-3"
                key={session.id}
              >
                {session.client.browser || 'Неизвестный браузер'} ·{' '}
                {session.client.os || 'Неизвестная ОС'} ·{' '}
                {session.ipAddress || 'IP неизвестен'}
                <p className="mt-1 text-xs text-muted-foreground">
                  Вход: {formatDateTime(session.signedInAt)} · Последняя
                  активность: {formatDateTime(session.lastSeenAt)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
