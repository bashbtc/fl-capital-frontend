export type UserRole = 'administrator' | 'user';
export type UserStatus = 'active' | 'locked';
export type MfaState = 'enrolled' | 'reset-required';

export interface AdminUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  mfaState: MfaState;
  lastSignInAt: string | null;
  mustChangePassword: boolean;
}

export type UserProfileInput = Pick<
  AdminUser,
  'firstName' | 'lastName' | 'email' | 'role'
>;

export interface PasswordResult {
  temporaryPassword: string;
}

export interface UserListQuery {
  search: string;
  role: UserRole | 'all';
  status: UserStatus | 'all';
  sort: 'name' | 'role' | 'status' | 'mfa' | 'lastSignIn';
  direction: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface UserListResult {
  users: AdminUser[];
  total: number;
  pages: number;
}

const seeds: Omit<AdminUser, 'id' | 'mustChangePassword'>[] = [
  {
    firstName: 'Анна',
    lastName: 'Миронова',
    email: 'anna.mironova@example.com',
    role: 'administrator',
    status: 'active',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-18T09:14:00Z',
  },
  {
    firstName: 'Алексей',
    lastName: 'Соколов',
    email: 'alexey.sokolov@example.com',
    role: 'user',
    status: 'active',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-17T14:25:00Z',
  },
  {
    firstName: 'Мария',
    lastName: 'Орлова',
    email: 'maria.orlova@example.com',
    role: 'user',
    status: 'active',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-16T11:06:00Z',
  },
  {
    firstName: 'Илья',
    lastName: 'Белов',
    email: 'ilya.belov@example.com',
    role: 'user',
    status: 'locked',
    mfaState: 'reset-required',
    lastSignInAt: '2026-09-28T16:40:00Z',
  },
  {
    firstName: 'Елена',
    lastName: 'Крылова',
    email: 'elena.krylova@example.com',
    role: 'user',
    status: 'active',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-19T08:47:00Z',
  },
  {
    firstName: 'Дмитрий',
    lastName: 'Павлов',
    email: 'dmitry.pavlov@example.com',
    role: 'user',
    status: 'locked',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-12T07:30:00Z',
  },
  {
    firstName: 'София',
    lastName: 'Волкова',
    email: 'sofia.volkova@example.com',
    role: 'user',
    status: 'active',
    mfaState: 'reset-required',
    lastSignInAt: null,
  },
  {
    firstName: 'Никита',
    lastName: 'Фёдоров',
    email: 'nikita.fedorov@example.com',
    role: 'user',
    status: 'active',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-15T18:02:00Z',
  },
  {
    firstName: 'Ольга',
    lastName: 'Романова',
    email: 'olga.romanova@example.com',
    role: 'administrator',
    status: 'active',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-20T10:20:00Z',
  },
  {
    firstName: 'Павел',
    lastName: 'Егоров',
    email: 'pavel.egorov@example.com',
    role: 'user',
    status: 'locked',
    mfaState: 'enrolled',
    lastSignInAt: '2026-08-09T12:05:00Z',
  },
  {
    firstName: 'Виктория',
    lastName: 'Лебедева',
    email: 'viktoria.lebedeva@example.com',
    role: 'user',
    status: 'active',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-18T13:15:00Z',
  },
  {
    firstName: 'Артём',
    lastName: 'Зайцев',
    email: 'artem.zaytsev@example.com',
    role: 'user',
    status: 'active',
    mfaState: 'enrolled',
    lastSignInAt: '2026-10-14T09:10:00Z',
  },
];

let users: AdminUser[] = seeds.map((seed, index) => ({
  ...seed,
  id: `demo-${String(index + 1).padStart(3, '0')}`,
  mustChangePassword: false,
}));
let failNextList = false;
let nextId = seeds.length + 1;

const wait = () => new Promise((resolve) => setTimeout(resolve, 180));

function validateProfile(input: UserProfileInput, excludeId?: string) {
  const profile = {
    ...input,
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email: input.email.trim().toLocaleLowerCase('ru-RU'),
  };
  if (!profile.firstName || !profile.lastName)
    throw new Error('Укажите имя и фамилию.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email))
    throw new Error('Укажите корректную электронную почту.');
  if (
    users.some((user) => user.id !== excludeId && user.email === profile.email)
  )
    throw new Error('Пользователь с такой почтой уже существует.');
  return profile;
}

function temporaryPassword(id: string) {
  // This is a stable, non-functional screenshot fixture, never an auth credential.
  return `Demo-${id}-not-a-real-password`;
}

function requiredUser(id: string) {
  const user = users.find((item) => item.id === id);
  if (!user) throw new Error('Пользователь не найден.');
  return user;
}

export const adminUserKeys = {
  all: ['admin-users'] as const,
  list: (query: UserListQuery) =>
    [...adminUserKeys.all, 'list', query] as const,
  detail: (id: string) => [...adminUserKeys.all, 'detail', id] as const,
  sessions: (id: string) => [...adminUserKeys.all, 'sessions', id] as const,
  activity: (id: string) => [...adminUserKeys.all, 'activity', id] as const,
};

export const mockUsers = {
  async list(query: UserListQuery): Promise<UserListResult> {
    await wait();
    if (failNextList) {
      failNextList = false;
      throw new Error('Не удалось загрузить список');
    }
    const search = query.search.trim().toLocaleLowerCase('ru-RU');
    const filtered = users.filter((user) => {
      const identity =
        `${user.firstName} ${user.lastName} ${user.lastName} ${user.firstName} ${user.email}`.toLocaleLowerCase(
          'ru-RU',
        );
      return (
        (!search || identity.includes(search)) &&
        (query.role === 'all' || user.role === query.role) &&
        (query.status === 'all' || user.status === query.status)
      );
    });
    filtered.sort((a, b) => {
      if (query.sort === 'lastSignIn') {
        // Unknown sign-in dates stay last in either direction.
        if (!a.lastSignInAt) return b.lastSignInAt ? 1 : 0;
        if (!b.lastSignInAt) return -1;
      }
      const value = (user: AdminUser) => {
        switch (query.sort) {
          case 'name':
            return `${user.lastName} ${user.firstName}`;
          case 'role':
            return user.role;
          case 'status':
            return user.status;
          case 'mfa':
            return user.mfaState;
          case 'lastSignIn':
            return user.lastSignInAt ?? '';
        }
      };
      const result = value(a).localeCompare(value(b), 'ru-RU');
      return (
        (query.direction === 'asc' ? result : -result) ||
        `${a.lastName} ${a.firstName}`.localeCompare(
          `${b.lastName} ${b.firstName}`,
          'ru-RU',
        )
      );
    });
    return {
      users: filtered.slice(
        (query.page - 1) * query.pageSize,
        query.page * query.pageSize,
      ),
      total: filtered.length,
      pages: Math.max(1, Math.ceil(filtered.length / query.pageSize)),
    };
  },
  async get(id: string): Promise<AdminUser | null> {
    await wait();
    return users.find((user) => user.id === id) ?? null;
  },
  async create(input: UserProfileInput): Promise<AdminUser & PasswordResult> {
    await wait();
    const profile = validateProfile(input);
    const user: AdminUser = {
      ...profile,
      id: `demo-${String(nextId++).padStart(3, '0')}`,
      status: 'active',
      mfaState: 'reset-required',
      lastSignInAt: null,
      mustChangePassword: true,
    };
    users = [...users, user];
    return { ...user, temporaryPassword: temporaryPassword(user.id) };
  },
  async update(id: string, input: UserProfileInput): Promise<AdminUser> {
    await wait();
    requiredUser(id);
    const profile = validateProfile(input, id);
    users = users.map((user) =>
      user.id === id ? { ...user, ...profile } : user,
    );
    return requiredUser(id);
  },
  async setStatus(id: string, status: UserStatus): Promise<AdminUser> {
    await wait();
    requiredUser(id);
    users = users.map((user) => (user.id === id ? { ...user, status } : user));
    return requiredUser(id);
  },
  async resetMfa(id: string): Promise<AdminUser> {
    await wait();
    requiredUser(id);
    users = users.map((user) =>
      user.id === id ? { ...user, mfaState: 'reset-required' } : user,
    );
    return requiredUser(id);
  },
  async resetPassword(id: string): Promise<PasswordResult> {
    await wait();
    requiredUser(id);
    users = users.map((user) =>
      user.id === id ? { ...user, mustChangePassword: true } : user,
    );
    return { temporaryPassword: temporaryPassword(id) };
  },
  reset() {
    failNextList = false;
    nextId = seeds.length + 1;
    users = seeds.map((seed, index) => ({
      ...seed,
      id: `demo-${String(index + 1).padStart(3, '0')}`,
      mustChangePassword: false,
    }));
  },
  failNextList() {
    failNextList = true;
  },
};
