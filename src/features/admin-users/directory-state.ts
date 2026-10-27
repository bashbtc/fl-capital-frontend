import type { UserListQuery } from './mock-users';

const sorts = ['name', 'role', 'status', 'mfa', 'lastSignIn'] as const;

export function readDirectoryQuery(params: URLSearchParams): UserListQuery {
  const role = params.get('role');
  const status = params.get('status');
  const sort = params.get('sort');
  const direction = params.get('dir');
  const page = Number(params.get('page'));

  return {
    search: params.get('q') ?? '',
    role: role === 'administrator' || role === 'user' ? role : 'all',
    status: status === 'active' || status === 'locked' ? status : 'all',
    sort: sorts.find((item) => item === sort) ?? 'name',
    direction: direction === 'desc' ? 'desc' : 'asc',
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    pageSize: 8,
  };
}

export function writeDirectoryQuery(query: UserListQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search) params.set('q', query.search);
  if (query.role !== 'all') params.set('role', query.role);
  if (query.status !== 'all') params.set('status', query.status);
  if (query.sort !== 'name') params.set('sort', query.sort);
  if (query.direction !== 'asc') params.set('dir', query.direction);
  if (query.page > 1) params.set('page', String(query.page));
  return params;
}

export type PaginationItem = number | 'ellipsis';

export function getPaginationItems(
  page: number,
  pages: number,
  windowSize: number,
): PaginationItem[] {
  const total = Math.max(1, Math.floor(pages));
  const current = Math.min(total, Math.max(1, Math.floor(page)));
  const size = Math.max(1, Math.floor(windowSize));
  if (total <= size)
    return Array.from({ length: total }, (_, index) => index + 1);

  const start = Math.min(
    Math.max(1, current - Math.floor(size / 2)),
    total - size + 1,
  );
  const end = start + size - 1;
  const items: PaginationItem[] = [];
  if (start > 1) items.push(1);
  if (start === 3) items.push(2);
  else if (start > 3) items.push('ellipsis');
  for (let number = start; number <= end; number += 1) items.push(number);
  if (end === total - 2) items.push(total - 1);
  else if (end < total - 2) items.push('ellipsis');
  if (end < total) items.push(total);
  return items;
}
