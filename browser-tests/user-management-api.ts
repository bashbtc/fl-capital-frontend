import type { Page, Route } from '@playwright/test';
import type {
  UserActivityResponseDto,
  UserAdministrationResponseDto,
} from '../src/shared/api/generated';

export const adminPrincipal = {
  userId: 1,
  email: 'reviewer@example.com',
  role: { roleId: 1, code: 'administrator', name: 'Administrator' },
  sessionUuid: '00000000-0000-4000-8000-000000000001',
  mfaEnrollmentRequired: false,
};

type ApiUser = UserAdministrationResponseDto;

const initialUsers: ApiUser[] = [
  {
    userId: 123,
    firstName: 'Анна',
    middleName: 'Сергеевна',
    lastName: 'Миронова',
    email: 'anna.mironova@example.com',
    role: 'administrator',
    status: 'active',
    mfaState: 'enrolled',
    mustChangePassword: false,
    lastSignedInAt: '2026-10-18T09:14:00Z',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-10-18T09:14:00Z',
  },
  {
    userId: 124,
    firstName: 'Алексей',
    middleName: 'Игоревич',
    lastName: 'Соколов',
    email: 'alexey.sokolov@example.com',
    role: 'user',
    status: 'active',
    mfaState: 'enrolled',
    mustChangePassword: false,
    lastSignedInAt: '2026-10-17T14:25:00Z',
    createdAt: '2026-02-01T00:00:00Z',
    updatedAt: '2026-10-17T14:25:00Z',
  },
  {
    userId: 126,
    firstName: 'Илья',
    middleName: 'Павлович',
    lastName: 'Белов',
    email: 'ilya.belov@example.com',
    role: 'user',
    status: 'blocked',
    mfaState: 'enrollment_required',
    mustChangePassword: false,
    lastSignedInAt: '2026-09-28T16:40:00Z',
    createdAt: '2026-03-01T00:00:00Z',
    updatedAt: '2026-09-28T16:40:00Z',
  },
];

interface UserApiState {
  users: ApiUser[];
  activities: Record<number, UserActivityResponseDto[]>;
}

function json(route: Route, body: unknown, status = 200) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

function event(
  state: UserApiState,
  userId: number,
  type: UserActivityResponseDto['type'],
  reason: string | null = null,
) {
  const items = state.activities[userId] ?? [];
  state.activities[userId] = [
    {
      id: `audit:019535d9-3df7-79fb-b466-${String(items.length + 1).padStart(12, '0')}`,
      occurredAt: new Date(
        Date.parse('2026-11-10T12:00:00Z') + items.length * 60_000,
      ).toISOString(),
      type,
      source: 'audit',
      subjectUserId: userId,
      reason,
      actorUserId: 1,
      actorDisplayName: null,
      effectiveDisplayName: null,
      actorKind: 'user',
      actorId: '1',
      effectiveUserId: 1,
      payloadVersion: 1,
      resourceType: 'user',
      resourceId: String(userId),
      actorSessionUuid: '8a56ff84-62c8-4075-bad7-201b022a6991',
      impersonationSessionUuid: null,
      sessionUuid: null,
      details: null,
    },
    ...items,
  ];
}

export async function installUserManagementApi(page: Page) {
  const state: UserApiState = {
    users: structuredClone(initialUsers),
    activities: {},
  };

  await page.route('http://localhost:3000/users**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const segments = url.pathname.split('/').filter(Boolean);
    const method = request.method();

    if (url.pathname === '/users' && method === 'GET') {
      const q = (url.searchParams.get('q') ?? '').toLocaleLowerCase('ru-RU');
      const role = url.searchParams.get('role');
      const status = url.searchParams.get('status');
      const pageNumber = Number(url.searchParams.get('page') ?? 1);
      const pageSize = Number(url.searchParams.get('pageSize') ?? 8);
      const filtered = state.users.filter((user) => {
        const identity =
          `${user.userId} ${user.firstName} ${user.middleName} ${user.lastName} ${user.email}`.toLocaleLowerCase(
            'ru-RU',
          );
        return (
          (!q || identity.includes(q)) &&
          (!role || user.role === role) &&
          (!status || user.status === status)
        );
      });
      const start = (pageNumber - 1) * pageSize;
      return json(route, {
        items: filtered.slice(start, start + pageSize),
        page: pageNumber,
        pageSize,
        total: filtered.length,
        pages: Math.max(1, Math.ceil(filtered.length / pageSize)),
      });
    }

    if (url.pathname === '/users' && method === 'POST') {
      const input = request.postDataJSON() as Record<string, string>;
      if (
        state.users.some(
          (user) => user.email === input.email?.trim().toLowerCase(),
        )
      )
        return json(route, { errorCode: 'user_email_reserved' }, 409);
      const now = new Date().toISOString();
      const user: ApiUser = {
        userId: Math.max(...state.users.map((item) => item.userId)) + 1,
        firstName: input.firstName ?? '',
        middleName: input.middleName ?? '',
        lastName: input.lastName ?? '',
        email: input.email ?? '',
        role: input.roleCode === 'administrator' ? 'administrator' : 'user',
        status: 'active',
        mfaState: 'enrollment_required',
        mustChangePassword: true,
        lastSignedInAt: null,
        createdAt: now,
        updatedAt: now,
      };
      state.users.push(user);
      return json(
        route,
        {
          user,
          temporaryPassword: 'Temporary-password-shown-once',
          temporaryPasswordExpiresAt: '2026-11-11T12:00:00Z',
        },
        201,
      );
    }

    const userId = Number(segments[1]);
    const user = state.users.find((item) => item.userId === userId);
    if (!user) return json(route, { message: 'Пользователь не найден.' }, 404);

    if (segments.length === 2 && method === 'GET') return json(route, user);
    if (segments.length === 2 && method === 'PATCH') {
      const input = request.postDataJSON() as Record<string, string>;
      if (input.expectedUpdatedAt !== user.updatedAt)
        return json(route, { errorCode: 'user_profile_stale' }, 409);
      if (
        state.users.some(
          (other) =>
            other.userId !== userId &&
            other.email === input.email?.trim().toLowerCase(),
        )
      )
        return json(route, { errorCode: 'user_email_reserved' }, 409);
      Object.assign(user, {
        firstName: input.firstName,
        middleName: input.middleName,
        lastName: input.lastName,
        email: input.email,
        role: input.roleCode,
        updatedAt: new Date(
          Math.max(Date.now(), new Date(user.updatedAt).getTime() + 1),
        ).toISOString(),
      });
      event(state, userId, 'user.profile_updated');
      return json(route, user);
    }
    if (
      segments[2] === 'sessions' &&
      segments.length === 3 &&
      method === 'GET'
    ) {
      return json(route, {
        items:
          user.lastSignedInAt === null
            ? []
            : [
                {
                  id: '00000000-0000-4000-8000-000000000124',
                  current: false,
                  signedInAt: user.lastSignedInAt,
                  lastSeenAt: user.lastSignedInAt,
                  expiresAt: '2027-01-01T00:00:00Z',
                  signIn: {
                    ipAddress: '192.0.2.11',
                    location: {
                      countryCode: 'RU',
                      region: null,
                      city: 'Москва',
                    },
                  },
                  ipAddress: '192.0.2.11',
                  lastIpChangedAt: null,
                  location: { countryCode: 'RU', region: null, city: 'Москва' },
                  client: {
                    browser: 'Chrome',
                    os: 'macOS',
                    deviceType: 'desktop',
                  },
                  authenticationMethods: ['pwd', 'mfa'],
                  state: user.status === 'active' ? 'active' : 'ended',
                  revokedAt:
                    user.status === 'active' ? null : '2026-11-10T12:00:00Z',
                  revokeReason:
                    user.status === 'active' ? null : 'account_disabled',
                },
              ],
        page: 1,
        pageSize: 100,
        total: user.lastSignedInAt === null ? 0 : 1,
        pages: 1,
      });
    }
    if (
      segments[2] === 'sessions' &&
      segments.length === 4 &&
      method === 'DELETE'
    ) {
      event(state, userId, 'user.session_revoked');
      return route.fulfill({ status: 204 });
    }
    if (segments[2] === 'activity' && method === 'GET') {
      return json(route, {
        items: state.activities[userId] ?? [],
        nextCursor: null,
      });
    }
    if (
      (segments[2] === 'block' || segments[2] === 'unblock') &&
      method === 'POST'
    ) {
      user.status = segments[2] === 'block' ? 'blocked' : 'active';
      event(
        state,
        userId,
        segments[2] === 'block' ? 'user.blocked' : 'user.unblocked',
        (request.postDataJSON() as { reason: string }).reason,
      );
      return json(route, user);
    }
    if (segments[2] === 'reset-password' && method === 'POST') {
      user.mustChangePassword = true;
      event(state, userId, 'user.password_reset');
      return json(
        route,
        {
          userId,
          temporaryPassword: 'Temporary-password-shown-once',
          temporaryPasswordExpiresAt: '2026-11-11T12:00:00Z',
        },
        201,
      );
    }
    if (segments[2] === 'reset-mfa' && method === 'POST') {
      user.mfaState = 'enrollment_required';
      event(
        state,
        userId,
        'user.mfa_reset',
        (request.postDataJSON() as { reason: string }).reason,
      );
      return route.fulfill({ status: 204 });
    }
    return json(route, { message: 'Маршрут не поддерживается тестом.' }, 404);
  });

  return state;
}
