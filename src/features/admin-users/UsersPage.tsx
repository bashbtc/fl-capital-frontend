import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  adminUserKeys,
  type AdminUser,
  type UserListQuery,
} from './mock-users';
import { StatusBadge } from './StatusBadge';
import { readDirectoryQuery, writeDirectoryQuery } from './directory-state';
import { UserPagination } from './UserPagination';
import { UserFormDialog } from './UserFormDialog';
import { mockAdministration } from './mock-administration';
import { roleLabel, signInLabel } from './user-format';

function UserIdentity({
  user,
  listSearch,
}: {
  user: AdminUser;
  listSearch: string;
}) {
  return (
    <div className="min-w-0">
      <Link
        to={`/users/${user.id}`}
        state={{ listSearch }}
        className="font-semibold text-foreground hover:text-primary hover:underline"
      >
        {user.firstName} {user.lastName}
      </Link>
      <p className="truncate text-xs text-muted-foreground" title={user.email}>
        {user.email}
      </p>
    </div>
  );
}

function SortableHeader({
  label,
  field,
  query,
  onSort,
}: {
  label: string;
  field: UserListQuery['sort'];
  query: UserListQuery;
  onSort: (field: UserListQuery['sort']) => void;
}) {
  const active = query.sort === field;
  const Icon = !active
    ? ArrowUpDown
    : query.direction === 'asc'
      ? ArrowUp
      : ArrowDown;
  return (
    <th
      scope="col"
      className="px-5 py-3"
      aria-sort={
        active
          ? query.direction === 'asc'
            ? 'ascending'
            : 'descending'
          : 'none'
      }
    >
      <button
        type="button"
        className={`inline-flex items-center gap-1.5 text-left hover:text-primary ${active ? 'text-foreground' : ''}`}
        onClick={() => onSort(field)}
        aria-label={`Сортировать: ${label}`}
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </th>
  );
}

const selectTriggerClass = 'h-10! w-full rounded-xl bg-background sm:w-40';

export function UsersPage() {
  const [createOpen, setCreateOpen] = useState(false);
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const query = readDirectoryQuery(searchParams);
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: adminUserKeys.list(query),
    queryFn: () => mockAdministration.list(query),
  });

  useEffect(() => {
    if (data && query.page > data.pages) {
      setSearchParams(
        (current) =>
          writeDirectoryQuery({
            ...readDirectoryQuery(current),
            page: data.pages,
          }),
        { replace: true },
      );
    }
  }, [data, query.page, setSearchParams]);

  function update(next: Partial<UserListQuery>, replace = false) {
    setSearchParams(
      (current) =>
        writeDirectoryQuery({
          ...readDirectoryQuery(current),
          ...next,
          page: 1,
        }),
      { replace },
    );
  }

  function goToPage(page: number) {
    setSearchParams((current) =>
      writeDirectoryQuery({ ...readDirectoryQuery(current), page }),
    );
  }

  function sortBy(field: UserListQuery['sort']) {
    setSearchParams((current) => {
      const active = readDirectoryQuery(current);
      return writeDirectoryQuery({
        ...active,
        sort: field,
        direction:
          active.sort === field
            ? active.direction === 'asc'
              ? 'desc'
              : 'asc'
            : field === 'lastSignIn'
              ? 'desc'
              : 'asc',
        page: 1,
      });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-extrabold tracking-[0.16em] text-primary uppercase">
            Управление доступом · Демо
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.025em] sm:text-4xl">
            Пользователи
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Вымышленные данные для согласования интерфейса.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            className="h-10 rounded-xl"
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="size-4" aria-hidden="true" /> Создать пользователя
          </Button>
          <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-sm">
            <span className="grid size-9 place-items-center rounded-xl bg-accent text-primary">
              <Users className="size-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs text-muted-foreground">Найдено</p>
              <p className="text-lg font-bold leading-tight" aria-live="polite">
                {data?.total ?? '—'}
              </p>
            </div>
          </div>
        </div>
      </div>

      <section
        className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm"
        aria-label="Список пользователей"
      >
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:flex-wrap sm:p-5">
          <label className="relative min-w-0 flex-1 sm:min-w-60">
            <Search
              className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="sr-only">Поиск по имени или почте</span>
            <Input
              value={query.search}
              onChange={(event) => update({ search: event.target.value }, true)}
              placeholder="Имя, фамилия или почта"
              className="h-10 rounded-xl pl-10"
            />
          </label>
          <div className="flex flex-col gap-1 text-xs text-muted-foreground">
            <span className="sm:sr-only">Роль</span>
            <Select
              value={query.role}
              onValueChange={(value) =>
                update({ role: value as UserListQuery['role'] })
              }
            >
              <SelectTrigger className={selectTriggerClass} aria-label="Роль">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все роли</SelectItem>
                <SelectItem value="administrator">Администраторы</SelectItem>
                <SelectItem value="user">Операторы</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1 text-xs text-muted-foreground">
            <span className="sm:sr-only">Статус</span>
            <Select
              value={query.status}
              onValueChange={(value) =>
                update({ status: value as UserListQuery['status'] })
              }
            >
              <SelectTrigger className={selectTriggerClass} aria-label="Статус">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Все статусы</SelectItem>
                <SelectItem value="active">Активные</SelectItem>
                <SelectItem value="locked">Заблокированные</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end gap-2 md:hidden">
            <div className="min-w-0 flex-1 text-xs text-muted-foreground">
              <span className="mb-1 block">Сортировка</span>
              <Select
                value={query.sort}
                onValueChange={(value) =>
                  update({
                    sort: value as UserListQuery['sort'],
                    direction: value === 'lastSignIn' ? 'desc' : 'asc',
                  })
                }
              >
                <SelectTrigger
                  className="h-10! w-full rounded-xl bg-background"
                  aria-label="Сортировка"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name">По фамилии</SelectItem>
                  <SelectItem value="role">По роли</SelectItem>
                  <SelectItem value="status">По статусу</SelectItem>
                  <SelectItem value="mfa">По 2FA</SelectItem>
                  <SelectItem value="lastSignIn">
                    По последнему входу
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              variant="outline"
              size="icon"
              className="size-10 shrink-0"
              aria-label={
                query.direction === 'asc'
                  ? 'Сортировать по убыванию'
                  : 'Сортировать по возрастанию'
              }
              onClick={() => sortBy(query.sort)}
            >
              {query.direction === 'asc' ? (
                <ArrowUp className="size-4" />
              ) : (
                <ArrowDown className="size-4" />
              )}
            </Button>
          </div>
        </div>

        {isPending || (data && query.page > data.pages) ? (
          <div
            className="space-y-3 p-5"
            role="status"
            aria-label="Загружаем пользователей"
          >
            {[0, 1, 2, 3].map((item) => (
              <div
                key={item}
                className="h-14 animate-pulse rounded-xl bg-muted"
              />
            ))}
          </div>
        ) : isError ? (
          <div className="p-10 text-center" role="alert">
            <h2 className="text-lg font-semibold">
              Не удалось загрузить пользователей
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Попробуйте ещё раз.
            </p>
            <Button className="mt-5" onClick={() => void refetch()}>
              Повторить
            </Button>
          </div>
        ) : data.total === 0 ? (
          <div className="p-10 text-center">
            <h2 className="text-lg font-semibold">Пользователи не найдены</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Измените поиск или фильтры.
            </p>
            <Button
              variant="outline"
              className="mt-5"
              onClick={() => update({ search: '', role: 'all', status: 'all' })}
            >
              Сбросить фильтры
            </Button>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground">
                  <tr>
                    <SortableHeader
                      label="Пользователь"
                      field="name"
                      query={query}
                      onSort={sortBy}
                    />
                    <SortableHeader
                      label="Роль"
                      field="role"
                      query={query}
                      onSort={sortBy}
                    />
                    <SortableHeader
                      label="Статус"
                      field="status"
                      query={query}
                      onSort={sortBy}
                    />
                    <SortableHeader
                      label="2FA"
                      field="mfa"
                      query={query}
                      onSort={sortBy}
                    />
                    <SortableHeader
                      label="Последний вход"
                      field="lastSignIn"
                      query={query}
                      onSort={sortBy}
                    />
                    <th scope="col" className="px-5 py-3">
                      <span className="sr-only">Открыть</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.users.map((user) => (
                    <tr
                      key={user.id}
                      className="border-t border-border transition-colors hover:bg-muted/30"
                    >
                      <td className="px-5 py-4">
                        <UserIdentity
                          user={user}
                          listSearch={location.search}
                        />
                      </td>
                      <td className="px-5 py-4">{roleLabel[user.role]}</td>
                      <td className="px-5 py-4">
                        <StatusBadge status={user.status} />
                      </td>
                      <td className="px-5 py-4 text-muted-foreground">
                        {user.mfaState === 'enrolled'
                          ? 'Настроена'
                          : 'Требуется настройка'}
                      </td>
                      <td className="px-5 py-4 text-muted-foreground">
                        {signInLabel(user.lastSignInAt)}
                      </td>
                      <td className="px-5 py-4">
                        <Link
                          to={`/users/${user.id}`}
                          state={{ listSearch: location.search }}
                          aria-label={`Открыть ${user.firstName} ${user.lastName}`}
                          className="text-primary"
                        >
                          <ArrowRight className="size-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="divide-y divide-border md:hidden">
              {data.users.map((user) => (
                <div key={user.id} className="space-y-3 p-4">
                  <UserIdentity user={user} listSearch={location.search} />
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <StatusBadge status={user.status} />
                    <span>{roleLabel[user.role]}</span>
                    <span>·</span>
                    <span>{signInLabel(user.lastSignInAt)}</span>
                  </div>
                </div>
              ))}
            </div>
            <UserPagination
              page={query.page}
              pages={data.pages}
              total={data.total}
              onPageChange={goToPage}
            />
          </>
        )}
      </section>
      <p className="text-xs text-muted-foreground">
        Демо: действия в этом разделе не изменяют реальные аккаунты.
      </p>
      {createOpen && (
        <UserFormDialog
          open
          onOpenChange={setCreateOpen}
          onSave={async (input) => {
            const created = await mockAdministration.create(input);
            await queryClient.invalidateQueries({
              queryKey: adminUserKeys.all,
            });
            return created;
          }}
        />
      )}
    </div>
  );
}
