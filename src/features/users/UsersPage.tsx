import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Plus,
  Search,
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
import { userKeys, type User, type UserListQuery } from './user-model';
import { StatusBadge } from './StatusBadge';
import { readDirectoryQuery, writeDirectoryQuery } from './directory-state';
import { UserPagination } from './UserPagination';
import { UserFormDialog } from './UserFormDialog';
import { userAdministration } from './user-administration';
import { employeeName, roleLabel, signInLabel } from './user-format';

function UserIdentity({
  user,
  listSearch,
}: {
  user: User;
  listSearch: string;
}) {
  return (
    <div className="min-w-0">
      <Link
        to={`/users/${user.id}`}
        state={{ listSearch }}
        className="font-semibold text-foreground hover:text-primary hover:underline"
      >
        {employeeName(user)}
      </Link>
      <p className="truncate text-xs text-muted-foreground" title={user.email}>
        {user.email}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">ID: {user.id}</p>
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
  const searchTimeout = useRef<number | null>(null);
  const location = useLocation();
  const query = readDirectoryQuery(searchParams);
  const [searchDraft, setSearchDraft] = useState({
    committedSearch: query.search,
    value: query.search,
  });
  // Reset a stale draft before committing a render after URL navigation.
  if (searchDraft.committedSearch !== query.search) {
    setSearchDraft({ committedSearch: query.search, value: query.search });
  }
  const search = searchDraft.value;
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: userKeys.list(query),
    queryFn: () => userAdministration.list(query),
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

  useEffect(() => {
    if (search === query.search) return;
    const timeout = window.setTimeout(() => {
      searchTimeout.current = null;
      setSearchParams(
        (current) =>
          writeDirectoryQuery({
            ...readDirectoryQuery(current),
            search,
            page: 1,
          }),
        { replace: true },
      );
    }, 300);
    searchTimeout.current = timeout;
    return () => {
      window.clearTimeout(timeout);
      if (searchTimeout.current === timeout) searchTimeout.current = null;
    };
  }, [query.search, search, setSearchParams]);

  function cancelPendingSearch() {
    if (searchTimeout.current !== null)
      window.clearTimeout(searchTimeout.current);
    searchTimeout.current = null;
  }

  function update(next: Partial<UserListQuery>, replace = false) {
    // An explicit filter change commits the current draft. Cancel the old
    // debounce synchronously so its navigation cannot overwrite these filters.
    cancelPendingSearch();
    setSearchParams(
      (current) =>
        writeDirectoryQuery({
          ...readDirectoryQuery(current),
          search,
          ...next,
          page: 1,
        }),
      { replace },
    );
  }

  function goToPage(page: number) {
    cancelPendingSearch();
    setSearchParams((current) =>
      writeDirectoryQuery({
        ...readDirectoryQuery(current),
        search,
        page: search === query.search ? page : 1,
      }),
    );
  }

  function sortBy(field: UserListQuery['sort']) {
    cancelPendingSearch();
    setSearchParams((current) => {
      const active = readDirectoryQuery(current);
      return writeDirectoryQuery({
        ...active,
        search,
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
            Управление доступом
          </p>
          <h1 className="mt-3 text-3xl font-medium tracking-[-0.025em] sm:text-4xl">
            Сотрудники
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Учётные записи сотрудников и их доступ к системе.
          </p>
        </div>
        <Button className="h-10 rounded-xl" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" aria-hidden="true" /> Создать сотрудника
        </Button>
      </div>

      <section
        className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm"
        aria-label="Список сотрудников"
      >
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:flex-wrap sm:p-5">
          <label className="relative min-w-0 flex-1 sm:min-w-60">
            <Search
              className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <span className="sr-only">
              Поиск по имени, фамилии, отчеству или почте
            </span>
            <Input
              value={search}
              onChange={(event) =>
                setSearchDraft({
                  committedSearch: query.search,
                  value: event.target.value,
                })
              }
              placeholder="ФИО или почта"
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
            aria-label="Загружаем сотрудников"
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
              Не удалось загрузить сотрудников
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
            <h2 className="text-lg font-semibold">Сотрудники не найдены</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Измените поиск или фильтры.
            </p>
            <Button
              variant="outline"
              className="mt-5"
              onClick={() => {
                setSearchDraft({ committedSearch: query.search, value: '' });
                update({ search: '', role: 'all', status: 'all' });
              }}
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
                      label="Сотрудник"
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
                          aria-label={`Открыть ${employeeName(user)}`}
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
                    <span>
                      2FA:{' '}
                      {user.mfaState === 'enrolled'
                        ? 'Настроена'
                        : 'Требуется настройка'}
                    </span>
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
      {createOpen && (
        <UserFormDialog
          open
          onOpenChange={setCreateOpen}
          onSave={async (input) => {
            const created = await userAdministration.create(input);
            await queryClient.invalidateQueries({
              queryKey: userKeys.all,
            });
            return created;
          }}
        />
      )}
    </div>
  );
}
