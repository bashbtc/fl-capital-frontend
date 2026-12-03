import { apiErrorMessage } from '@/shared/api/error-messages';
import { useState, type FormEvent } from 'react';
import { Dialog } from 'radix-ui';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { User, UserProfileInput } from './user-model';
import { ApiError } from '@/shared/api/client';

type SaveResult = User & { temporaryPassword?: string };

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  onSave,
  onReload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user?: User;
  onSave: (
    input: UserProfileInput,
    expectedUpdatedAt?: string,
  ) => Promise<SaveResult>;
  onReload?: () => Promise<void>;
}) {
  const [firstName, setFirstName] = useState(user?.firstName ?? '');
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [middleName, setMiddleName] = useState(user?.middleName ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [role, setRole] = useState<UserProfileInput['role']>(
    user?.role ?? 'user',
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<SaveResult | null>(null);
  const [expectedUpdatedAt] = useState(user?.updatedAt);
  const [stale, setStale] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const saved = await onSave(
        {
          firstName,
          lastName,
          middleName,
          email,
          role,
        },
        expectedUpdatedAt,
      );
      if (saved.temporaryPassword) setCreated(saved);
      else onOpenChange(false);
    } catch (cause) {
      const code = cause instanceof ApiError ? cause.errorCode : undefined;
      setStale(code === 'user_profile_stale');
      setError(apiErrorMessage(cause, 'Не удалось сохранить сотрудника.'));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!pending) onOpenChange(nextOpen);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/50 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-border bg-card p-6 shadow-2xl sm:p-8">
          {created ? (
            <div className="space-y-5">
              <p className="text-xs font-extrabold tracking-[0.16em] text-primary uppercase">
                Сотрудник создан
              </p>
              <Dialog.Title className="text-2xl font-semibold">
                Временный пароль
              </Dialog.Title>
              <Dialog.Description className="text-sm leading-6 text-muted-foreground">
                Пароль для {created.lastName} {created.firstName}{' '}
                {created.middleName} показывается только сейчас. Передайте его
                сотруднику по защищённому каналу.
              </Dialog.Description>
              <div
                className="break-all rounded-xl border border-border bg-muted p-4 font-mono text-sm"
                role="status"
              >
                {created.temporaryPassword}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Закрыть
                </Button>
                <Button asChild onClick={() => onOpenChange(false)}>
                  <Link to={`/users/${created.id}`}>Открыть профиль</Link>
                </Button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(event) => void submit(event)}
              className="space-y-5"
            >
              <div>
                <p className="text-xs font-extrabold tracking-[0.16em] text-primary uppercase">
                  Управление сотрудником
                </p>
                <Dialog.Title className="mt-2 text-2xl font-semibold">
                  {user ? 'Редактировать профиль' : 'Создать сотрудника'}
                </Dialog.Title>
                <Dialog.Description className="mt-2 text-sm text-muted-foreground">
                  Все поля обязательны. Изменения сохраняются в учётной записи.
                </Dialog.Description>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="admin-last-name">Фамилия</Label>
                  <Input
                    id="admin-last-name"
                    value={lastName}
                    onChange={(event) => setLastName(event.target.value)}
                    required
                    maxLength={80}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-first-name">Имя</Label>
                  <Input
                    id="admin-first-name"
                    value={firstName}
                    onChange={(event) => setFirstName(event.target.value)}
                    required
                    maxLength={80}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-middle-name">Отчество</Label>
                <Input
                  id="admin-middle-name"
                  value={middleName}
                  onChange={(event) => setMiddleName(event.target.value)}
                  required
                  maxLength={80}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-email">Электронная почта</Label>
                <Input
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label id="admin-role-label">Роль</Label>
                <Select
                  value={role}
                  onValueChange={(value) =>
                    setRole(value as UserProfileInput['role'])
                  }
                >
                  <SelectTrigger
                    className="h-10! w-full rounded-xl"
                    aria-labelledby="admin-role-label"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">Оператор</SelectItem>
                    <SelectItem value="administrator">Администратор</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              {stale && onReload && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={pending}
                  onClick={async () => {
                    setPending(true);
                    try {
                      await onReload();
                    } catch (cause) {
                      setError(
                        apiErrorMessage(cause, 'Не удалось обновить профиль.'),
                      );
                    } finally {
                      setPending(false);
                    }
                  }}
                >
                  Загрузить актуальные данные
                </Button>
              )}
              <div className="flex justify-end gap-2">
                <Dialog.Close asChild>
                  <Button type="button" variant="outline" disabled={pending}>
                    Отмена
                  </Button>
                </Dialog.Close>
                <Button type="submit" disabled={pending || stale}>
                  {pending ? 'Сохраняем…' : user ? 'Сохранить' : 'Создать'}
                </Button>
              </div>
            </form>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
