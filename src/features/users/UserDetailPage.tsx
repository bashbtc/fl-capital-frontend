import { useState, type ReactNode } from 'react';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarDays,
  Fingerprint,
  History,
  ShieldCheck,
} from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { StatusBadge } from './StatusBadge';
import { userKeys } from './user-model';
import {
  employeeName,
  roleLabel,
  sessionTimeLabel,
  signInLabel,
} from './user-format';
import { UserActionDialog, type UserAction } from './UserActionDialog';
import { UserFormDialog } from './UserFormDialog';
import { UserPagination } from './UserPagination';
import { userAdministration } from './user-administration';
import { UserActivityTimeline } from './UserActivityTimeline';
import { StartImpersonationButton } from '@/features/impersonation/Impersonation';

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

export function UserDetailPage() {
  const { userId = '' } = useParams();
  return <UserDetailContent key={userId} userId={userId} />;
}

function UserDetailContent({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [action, setAction] = useState<UserAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sessionPage, setSessionPage] = useState(1);
  const [editVersion, setEditVersion] = useState(0);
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
    queryKey: userKeys.detail(userId),
    queryFn: () => userAdministration.get(userId),
  });
  const {
    data: sessions,
    isPending: sessionsPending,
    isError: sessionsError,
    refetch: retrySessions,
  } = useQuery({
    queryKey: userKeys.sessions(userId, sessionPage),
    queryFn: () => userAdministration.sessions(userId, sessionPage),
  });
  const activityQuery = useInfiniteQuery({
    queryKey: userKeys.activity(userId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => userAdministration.activity(userId, pageParam),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
  const activity = [
    ...new Map(
      activityQuery.data?.pages
        .flatMap((page) => page.items)
        .map((item) => [item.id, item]),
    ).values(),
  ];
  if (sessions && sessionPage > sessions.pages) setSessionPage(sessions.pages);

  async function refresh() {
    await queryClient.resetQueries({ queryKey: userKeys.activity(userId) });
    await queryClient.invalidateQueries({ queryKey: userKeys.all });
  }

  async function confirmAction(selected: UserAction, reason: string) {
    switch (selected.kind) {
      case 'block':
        await userAdministration.setStatus(userId, 'locked', reason);
        break;
      case 'unblock':
        await userAdministration.setStatus(userId, 'active', reason);
        break;
      case 'password': {
        const result = await userAdministration.resetPassword(userId, reason);
        await refresh();
        return result;
      }
      case 'mfa':
        await userAdministration.resetMfa(userId, reason);
        setSessionPage(1);
        break;
      case 'revoke':
        await userAdministration.revokeSession(userId, selected.sessionId);
        break;
    }
    await refresh();
  }

  function completedAction(selected: UserAction) {
    const message = {
      block: 'Сотрудник заблокирован; сеансы завершены.',
      unblock: 'Сотрудник разблокирован.',
      password: 'Пароль сброшен; сеансы завершены.',
      mfa: '2FA сброшена; сеансы завершены. При следующем входе потребуется настройка.',
      revoke: 'Сеанс завершён.',
    }[selected.kind];
    setNotice(message);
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
        <h1 className="text-2xl font-semibold">Сотрудник не найден</h1>
        <Link
          to={returnTo}
          className="mt-4 inline-block text-sm font-semibold text-primary underline"
        >
          Вернуться к списку
        </Link>
      </div>
    );

  const needsMfaSetup = user.mfaState === 'reset-required';
  const visibleSessions = sessions?.items;

  return (
    <div className="space-y-6">
      <Link
        to={returnTo}
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" aria-hidden="true" /> Все сотрудники
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold tracking-[0.16em] text-primary uppercase">
            Профиль сотрудника
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.025em] sm:text-4xl">
            {employeeName(user)}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">{user.email}</p>
          <p className="mt-1 text-xs text-muted-foreground">ID: {user.id}</p>
        </div>
        {user.role === 'user' &&
          user.status === 'active' &&
          !user.mustChangePassword && (
            <StartImpersonationButton
              userId={user.id}
              name={employeeName(user)}
            />
          )}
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
            <Field label="Фамилия" value={user.lastName} />
            <Field label="Имя" value={user.firstName} />
            <Field label="Отчество" value={user.middleName} />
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
                История входов этого сотрудника
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Местоположение по IP приблизительное ·{' '}
                <a
                  href="https://db-ip.com"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-primary hover:underline"
                >
                  IP Geolocation by DB-IP
                </a>
              </p>
            </div>
          </div>
          <span
            className="text-sm font-semibold text-muted-foreground"
            aria-label="Количество сеансов"
          >
            {sessions?.total ?? '—'}
          </span>
        </div>
        {sessionsPending ? (
          <div role="status" className="p-7 text-sm text-muted-foreground">
            Загружаем сеансы…
          </div>
        ) : sessionsError ? (
          <div role="alert" className="p-7">
            Не удалось загрузить сеансы.{' '}
            <Button onClick={() => void retrySessions()}>Повторить</Button>
          </div>
        ) : !sessions?.items.length ? (
          <div className="p-7 text-sm text-muted-foreground">
            У этого сотрудника пока нет сеансов.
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
            {sessions.pages > 1 && (
              <UserPagination
                page={sessions.page}
                pages={sessions.pages}
                total={sessions.total}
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
              {employeeName(user)} · ID: {user.id}. События аккаунта и работа от
              имени пользователей
            </p>
          </div>
        </div>
        {activityQuery.isPending ? (
          <div role="status" className="p-7 text-sm text-muted-foreground">
            Загружаем активность…
          </div>
        ) : activityQuery.isError && !activity.length ? (
          <div role="alert" className="p-7">
            Не удалось загрузить активность.{' '}
            <Button onClick={() => void activityQuery.refetch()}>
              Повторить
            </Button>
          </div>
        ) : !activity.length ? (
          <div className="p-7 text-sm text-muted-foreground">
            Событий пока нет.
          </div>
        ) : (
          <>
            <UserActivityTimeline items={activity} />
            {activityQuery.isFetchNextPageError && (
              <p role="alert" className="p-5">
                Не удалось загрузить следующую страницу.
              </p>
            )}
            {activityQuery.hasNextPage && (
              <div className="p-5">
                <Button
                  disabled={activityQuery.isFetchingNextPage}
                  onClick={() => void activityQuery.fetchNextPage()}
                >
                  {activityQuery.isFetchingNextPage
                    ? 'Загружаем…'
                    : activityQuery.isFetchNextPageError
                      ? 'Повторить загрузку активности'
                      : 'Загрузить ещё события'}
                </Button>
              </div>
            )}
          </>
        )}
      </section>
      {editOpen && (
        <UserFormDialog
          key={editVersion}
          open
          onOpenChange={setEditOpen}
          user={user}
          onReload={async () => {
            const result = await refetch();
            if (!result.data || result.isError)
              throw new Error('Не удалось обновить профиль. Попробуйте снова.');
            setEditVersion((version) => version + 1);
          }}
          onSave={async (input, expectedUpdatedAt) => {
            if (!expectedUpdatedAt)
              throw new Error('Версия профиля не определена.');
            const updated = await userAdministration.update(
              userId,
              input,
              expectedUpdatedAt,
            );
            await refresh();
            setNotice('Профиль сотрудника обновлён.');
            return updated;
          }}
        />
      )}
      {action && (
        <UserActionDialog
          action={action}
          name={employeeName(user)}
          onClose={() => setAction(null)}
          onConfirm={confirmAction}
          onSuccess={completedAction}
        />
      )}
    </div>
  );
}
