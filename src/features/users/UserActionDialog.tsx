import { apiErrorMessage } from '@/shared/api/error-messages';
import { useState, type FormEvent } from 'react';
import { Dialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

export type UserAction =
  | { kind: 'block' | 'unblock' | 'password' | 'mfa' }
  | { kind: 'revoke'; sessionId: string; device: string };

function actionCopy(action: UserAction, name: string) {
  switch (action.kind) {
    case 'block':
      return {
        title: 'Заблокировать сотрудника?',
        description: `${name} не сможет входить в аккаунт. Текущие сеансы будут завершены.`,
        confirm: 'Заблокировать',
      };
    case 'unblock':
      return {
        title: 'Разблокировать сотрудника?',
        description: `${name} снова сможет входить в аккаунт.`,
        confirm: 'Разблокировать',
      };
    case 'password':
      return {
        title: 'Сбросить пароль?',
        description: `${name} получит новый временный пароль и должен будет заменить его при следующем входе. Все текущие сеансы завершатся.`,
        confirm: 'Сбросить пароль',
      };
    case 'mfa':
      return {
        title: 'Сбросить 2FA?',
        description: `Все сеансы сотрудника ${name} завершатся. При следующем входе потребуется заново настроить приложение-аутентификатор.`,
        confirm: 'Сбросить 2FA',
      };
    case 'revoke':
      return {
        title: 'Завершить сеанс?',
        description: `Сеанс «${action.device}» сотрудника ${name} будет завершён.`,
        confirm: 'Завершить сеанс',
      };
  }
}

export function UserActionDialog({
  action,
  name,
  onClose,
  onConfirm,
  onSuccess,
}: {
  action: UserAction;
  name: string;
  onClose: () => void;
  onConfirm: (
    action: UserAction,
    reason: string,
  ) => Promise<{ temporaryPassword?: string } | void>;
  onSuccess: (action: UserAction) => void;
}) {
  const [reason, setReason] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [temporaryPassword, setTemporaryPassword] = useState<string | null>(
    null,
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      (action.kind === 'mfa' ||
        action.kind === 'block' ||
        action.kind === 'unblock') &&
      reason.trim().length < 8
    ) {
      setError('Укажите причину — не менее 8 символов.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await onConfirm(action, reason.trim());
      onSuccess(action);
      if (result?.temporaryPassword)
        setTemporaryPassword(result.temporaryPassword);
      else onClose();
    } catch (cause) {
      setError(apiErrorMessage(cause));
    } finally {
      setPending(false);
    }
  }

  const copy = actionCopy(action, name);
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl sm:p-8">
          <p className="text-xs font-extrabold tracking-[0.16em] text-primary uppercase">
            Управление доступом
          </p>
          <Dialog.Title className="mt-2 text-2xl font-semibold">
            {temporaryPassword ? 'Новый временный пароль' : copy?.title}
          </Dialog.Title>
          <Dialog.Description className="mt-3 text-sm leading-6 text-muted-foreground">
            {temporaryPassword
              ? `Новый временный пароль для ${name} показывается только сейчас. Передайте его сотруднику по защищённому каналу.`
              : copy?.description}
          </Dialog.Description>
          {temporaryPassword ? (
            <div className="mt-5 space-y-5">
              <div
                className="break-all rounded-xl border border-border bg-muted p-4 font-mono text-sm"
                role="status"
              >
                {temporaryPassword}
              </div>
              <Button className="w-full" onClick={onClose}>
                Готово
              </Button>
            </div>
          ) : (
            <form
              onSubmit={(event) => void submit(event)}
              className="mt-5 space-y-5"
            >
              {(action?.kind === 'mfa' ||
                action?.kind === 'block' ||
                action?.kind === 'unblock') && (
                <div className="space-y-2">
                  <Label htmlFor="mfa-reset-reason">Причина действия</Label>
                  <textarea
                    id="mfa-reset-reason"
                    className="min-h-24 w-full resize-y rounded-xl border border-input bg-background p-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={500}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Причина будет сохранена в журнале действий.
                  </p>
                </div>
              )}
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={pending}
                >
                  Отмена
                </Button>
                <Button
                  type="submit"
                  variant={
                    action?.kind === 'block' || action?.kind === 'mfa'
                      ? 'destructive'
                      : 'default'
                  }
                  disabled={pending}
                >
                  {pending ? 'Выполняем…' : copy?.confirm}
                </Button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
