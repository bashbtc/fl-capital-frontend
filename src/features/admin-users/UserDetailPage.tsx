import { useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  Fingerprint,
  History,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { StatusBadge } from './StatusBadge';
import { adminUserKeys, type AdminUser } from './mock-users';
import { sessionTimeLabel } from './mock-sessions';
import { roleLabel, signInLabel } from './user-format';
import { UserActionDialog, type UserAction } from './UserActionDialog';
import { UserFormDialog } from './UserFormDialog';
import { UserPagination } from './UserPagination';
import { mockAdministration } from './mock-administration';

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="border-b border-border py-4 last:border-0">
      <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-1.5 break-words text-sm font-semibold">{value}</dd>
    </div>
  );
}

export function UserDetailPage({
  onPreview,
}: {
  onPreview?: (user: AdminUser) => void;
}) {
  const { userId = '' } = useParams();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [action, setAction] = useState<UserAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sessionPage, setSessionPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
  const location = useLocation();
  const listSearch = (location.state as { listSearch?: unknown } | null)
    ?.listSearch;
  const returnTo = `/users${typeof listSearch === 'string' && listSearch.startsWith('?') ? listSearch : ''}`;
  const {
    data: user,
    isPending,
    isError,
    refetch,
  } = useQuery({
    queryKey: adminUserKeys.detail(userId),
    queryFn: () => mockAdministration.get(userId),
  });
  const { data: sessions, isPending: sessionsPending } = useQuery({
    queryKey: adminUserKeys.sessions(userId),
    queryFn: () => mockAdministration.sessions(userId),
  });
  const { data: activity, isPending: activityPending } = useQuery({
    queryKey: adminUserKeys.activity(userId),
    queryFn: () => mockAdministration.activity(userId),
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: adminUserKeys.all });
  }

  async function confirmAction(selected: UserAction, reason: string) {
    switch (selected.kind) {
      case 'block':
        await mockAdministration.setStatus(userId, 'locked');
        break;
      case 'unblock':
        await mockAdministration.setStatus(userId, 'active');
        break;
      case 'password': {
        const result = await mockAdministration.resetPassword(userId);
        setActivityPage(1);
        await refresh();
        return result;
      }
      case 'mfa':
        await mockAdministration.resetMfa(userId, reason);
        setSessionPage(1);
        break;
      case 'revoke':
        await mockAdministration.revokeSession(
          userId,
          selected.sessionId,
          selected.device,
        );
        break;
    }
    setActivityPage(1);
    await refresh();
  }

  function completedAction(selected: UserAction) {
    const message = {
      block: 'Пользователь заблокирован; сеансы завершены.',
      unblock: 'Пользователь разблокирован.',
      password: 'Пароль сброшен; сеансы завершены.',
      mfa: '2FA сброшена; сеансы завершены. При следующем входе потребуется настройка.',
      revoke: 'Сеанс завершён.',
    }[selected.kind];
    setNotice(`Демо: ${message}`);
  }

  if (isPending)
    return (
      <div
        className="h-64 animate-pulse rounded-3xl bg-muted"
        role="status"
        aria-label="Загружаем профиль"
      />
    );
  if (isError)
    return (
      <div
        role="alert"
        className="rounded-3xl border border-border bg-card p-8"
      >
        <h1 className="text-2xl font-semibold">Не удалось загрузить профиль</h1>
        <button
          className="mt-4 text-sm font-semibold text-primary underline"
          onClick={() => void refetch()}
        >
          Повторить
        </button>
      </div>
    );
  if (!user)
    return (
      <div className="rounded-3xl border border-border bg-card p-8">
        <h1 className="text-2xl font-semibold">Пользователь не найден</h1>
        <Link
          to={returnTo}
          className="mt-4 inline-block text-sm font-semibold text-primary underline"
        >
          Вернуться к списку
        </Link>
      </div>
    );

  const needsMfaSetup = user.mfaState === 'reset-required';
  const sessionPages = Math.max(1, Math.ceil((sessions?.length ?? 0) / 2));
  const currentSessionPage = Math.min(sessionPage, sessionPages);
  const visibleSessions = sessions?.slice(
    (currentSessionPage - 1) * 2,
    currentSessionPage * 2,
  );
  const activityPages = Math.max(1, Math.ceil((activity?.length ?? 0) / 3));
  const currentActivityPage = Math.min(activityPage, activityPages);
  const visibleActivity = activity?.slice(
    (currentActivityPage - 1) * 3,
    currentActivityPage * 3,
  );

  return (
    <div className="space-y-6">
      <Link
        to={returnTo}
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Все пользователи
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold tracking-[0.16em] text-primary uppercase">
            Профиль пользователя · Демо
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.025em] sm:text-4xl">
            {user.firstName} {user.lastName}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{user.email}</p>
        </div>
      </div>
      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-primary/25 bg-accent/50 px-5 py-3 text-sm"
        >
          {notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(17rem,0.8fr)]">
        <section
          className="self-start rounded-3xl border border-border bg-card p-5 shadow-sm sm:p-7"
          aria-labelledby="profile-heading"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="profile-heading" className="text-lg font-semibold">
                Профиль
              </h2>
              <p className="text-xs text-muted-foreground">Данные аккаунта</p>
            </div>
            <Button variant="outline" onClick={() => setEditOpen(true)}>
              Редактировать
            </Button>
          </div>
          <dl className="mt-4 grid gap-x-8 sm:grid-cols-2">
            <Field label="Имя" value={user.firstName} />
            <Field label="Фамилия" value={user.lastName} />
            <Field label="Электронная почта" value={user.email} />
            <Field label="Роль" value={roleLabel[user.role]} />
            <Field
              label="Статус"
              value={<StatusBadge status={user.status} />}
            />
            <Field
              label="Последний вход"
              value={signInLabel(user.lastSignInAt)}
            />
          </dl>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-5">
            <Button
              variant={user.status === 'active' ? 'destructive' : 'outline'}
              onClick={() =>
                setAction({
                  kind: user.status === 'active' ? 'block' : 'unblock',
                })
              }
            >
              {user.status === 'active' ? 'Заблокировать' : 'Разблокировать'}
            </Button>
            {onPreview && (
              <Button variant="outline" onClick={() => onPreview(user)}>
                Войти как пользователь
              </Button>
            )}
          </div>
        </section>

        <div className="space-y-5">
          <section
            className={`rounded-3xl border bg-card p-5 shadow-sm sm:p-7 ${needsMfaSetup ? 'border-amber-500/40' : 'border-border'}`}
            aria-labelledby="security-heading"
          >
            <div className="flex items-center gap-3">
              <span
                className={`grid size-10 place-items-center rounded-xl ${needsMfaSetup ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200' : 'bg-accent text-primary'}`}
              >
                <ShieldCheck className="size-5" aria-hidden="true" />
              </span>
              <h2 id="security-heading" className="text-lg font-semibold">
                Безопасность
              </h2>
            </div>
            <div
              className={`mt-5 flex items-start gap-3 rounded-2xl p-4 ${needsMfaSetup ? 'bg-amber-500/10 text-amber-900 dark:text-amber-100' : 'bg-muted/70'}`}
            >
              <Fingerprint
                className={`mt-0.5 size-5 shrink-0 ${needsMfaSetup ? 'text-amber-700 dark:text-amber-300' : 'text-primary'}`}
                aria-hidden="true"
              />
              <div>
                <p className="text-sm font-semibold">Двухфакторная защита</p>
                <p
                  className={`mt-1 text-xs leading-5 ${needsMfaSetup ? 'text-amber-900/80 dark:text-amber-100/80' : 'text-muted-foreground'}`}
                >
                  {needsMfaSetup
                    ? 'Требуется повторная настройка при следующем входе'
                    : 'Настроена в приложении-аутентификаторе'}
                </p>
              </div>
            </div>
            {user.mustChangePassword && (
              <p className="mt-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
                При следующем входе потребуется смена пароля.
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() => setAction({ kind: 'password' })}
              >
                Сбросить пароль
              </Button>
              <Button
                variant="outline"
                onClick={() => setAction({ kind: 'mfa' })}
              >
                Сбросить 2FA
              </Button>
            </div>
          </section>
        </div>
      </div>
      <section
        className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm"
        aria-labelledby="sessions-heading"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border p-5 sm:p-7">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary">
              <CalendarDays className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="sessions-heading" className="text-lg font-semibold">
                Сеансы
              </h2>
              <p className="text-xs text-muted-foreground">
                История входов этого пользователя · Демо
              </p>
            </div>
          </div>
          <span
            className="text-sm font-semibold text-muted-foreground"
            aria-label="Количество сеансов"
          >
            {sessions?.length ?? '—'}
          </span>
        </div>
        {sessionsPending ? (
          <div role="status" className="p-7 text-sm text-muted-foreground">
            Загружаем сеансы…
          </div>
        ) : !sessions?.length ? (
          <div className="p-7 text-sm text-muted-foreground">
            У этого пользователя пока нет сеансов.
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-6 py-3">
                      Устройство
                    </th>
                    <th scope="col" className="px-6 py-3">
                      IP-адрес
                    </th>
                    <th scope="col" className="px-6 py-3">
                      Страна / город
                    </th>
                    <th scope="col" className="px-6 py-3">
                      Вход
                    </th>
                    <th scope="col" className="px-6 py-3">
                      Последняя активность
                    </th>
                    <th scope="col" className="px-6 py-3">
                      <span className="sr-only">Действие</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleSessions?.map((session) => (
                    <tr key={session.id} className="border-t border-border">
                      <td className="px-6 py-4">
                        <span className="font-semibold">{session.device}</span>
                        <span
                          className={`mt-1 block text-xs ${session.state === 'active' ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground'}`}
                        >
                          {session.state === 'active' ? 'Активен' : 'Завершён'}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs">
                        {session.ipAddress}
                      </td>
                      <td className="px-6 py-4">
                        {session.country}, {session.city}
                      </td>
                      <td className="px-6 py-4 text-muted-foreground">
                        {sessionTimeLabel(session.signedInAt)}
                      </td>
                      <td className="px-6 py-4 text-muted-foreground">
                        {sessionTimeLabel(session.lastActiveAt)}
                      </td>
                      <td className="px-6 py-4">
                        {session.state === 'active' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setAction({
                                kind: 'revoke',
                                sessionId: session.id,
                                device: session.device,
                              })
                            }
                          >
                            Завершить
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-border lg:hidden">
              {visibleSessions?.map((session) => (
                <div key={session.id} className="space-y-3 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-semibold">{session.device}</p>
                    <span
                      className={`text-xs font-semibold ${session.state === 'active' ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground'}`}
                    >
                      {session.state === 'active' ? 'Активен' : 'Завершён'}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <dt className="text-muted-foreground">IP-адрес</dt>
                      <dd className="mt-1 font-mono">{session.ipAddress}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Страна / город</dt>
                      <dd className="mt-1">
                        {session.country}, {session.city}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Вход</dt>
                      <dd className="mt-1">
                        {sessionTimeLabel(session.signedInAt)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">
                        Последняя активность
                      </dt>
                      <dd className="mt-1">
                        {sessionTimeLabel(session.lastActiveAt)}
                      </dd>
                    </div>
                  </dl>
                  {session.state === 'active' && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setAction({
                          kind: 'revoke',
                          sessionId: session.id,
                          device: session.device,
                        })
                      }
                    >
                      Завершить сеанс
                    </Button>
                  )}
                </div>
              ))}
            </div>
            {sessions.length > 2 && (
              <UserPagination
                page={currentSessionPage}
                pages={sessionPages}
                total={sessions.length}
                onPageChange={setSessionPage}
                label="Страницы сеансов"
              />
            )}
          </>
        )}
      </section>
      <section
        className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm"
        aria-labelledby="activity-heading"
      >
        <div className="flex items-center gap-3 border-b border-border p-5 sm:p-7">
          <span className="grid size-10 place-items-center rounded-xl bg-accent text-primary">
            <History className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="activity-heading" className="text-lg font-semibold">
              Активность
            </h2>
            <p className="text-xs text-muted-foreground">
              События этого пользователя · Демо
            </p>
          </div>
        </div>
        {activityPending ? (
          <div role="status" className="p-7 text-sm text-muted-foreground">
            Загружаем активность…
          </div>
        ) : !activity?.length ? (
          <div className="p-7 text-sm text-muted-foreground">
            Событий пока нет.
          </div>
        ) : (
          <>
            <ol className="divide-y divide-border">
              {visibleActivity?.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap justify-between gap-2 px-5 py-4 text-sm sm:px-7"
                >
                  <div>
                    <p className="font-semibold">{item.event}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.details}
                    </p>
                  </div>
                  <time
                    className="text-xs text-muted-foreground"
                    dateTime={item.at}
                  >
                    {sessionTimeLabel(item.at)}
                  </time>
                </li>
              ))}
            </ol>
            {activity.length > 3 && (
              <UserPagination
                page={currentActivityPage}
                pages={activityPages}
                total={activity.length}
                onPageChange={setActivityPage}
                label="Страницы активности"
              />
            )}
          </>
        )}
      </section>
      {editOpen && (
        <UserFormDialog
          open
          onOpenChange={setEditOpen}
          user={user}
          onSave={async (input) => {
            const updated = await mockAdministration.update(userId, input);
            setActivityPage(1);
            await refresh();
            setNotice('Демо: профиль пользователя обновлён.');
            return updated;
          }}
        />
      )}
      {action && (
        <UserActionDialog
          action={action}
          name={`${user.firstName} ${user.lastName}`}
          onClose={() => setAction(null)}
          onConfirm={confirmAction}
          onSuccess={completedAction}
        />
      )}
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Mail className="size-3.5" aria-hidden="true" /> Демо: данные вымышлены
        и не связаны с реальным аккаунтом.
      </p>
    </div>
  );
}
