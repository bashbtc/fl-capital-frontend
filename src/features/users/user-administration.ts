import { customerActionLabels } from '@/features/customers/customer-api';
import { apiRequest } from '@/shared/api/client';
import { protectedRequest } from '@/features/auth/auth-api';
import type {
  CreateUserDto,
  PasswordResetResponseDto,
  UpdateUserDto,
  UserActivityPageResponseDto,
  UserActivityResponseDto,
  UserAdministrationResponseDto,
  UserPageResponseDto,
  UserProvisioningResponseDto,
  UserSessionPageResponseDto,
  UserSessionResponseDto,
} from '@/shared/api/generated';
import type {
  UserActivity,
  UserSession,
  User,
  UserListQuery,
  UserListResult,
  UserProfileInput,
  UserStatus,
  UserSessionPage,
  UserActivityPage,
} from './user-model';

function userRequest<T>(
  path: string,
  options?: Parameters<typeof apiRequest>[1],
): Promise<T> {
  return protectedRequest(() => apiRequest<T>(path, options));
}

function mapUser(user: UserAdministrationResponseDto): User {
  return {
    id: String(user.userId),
    firstName: user.firstName,
    middleName: user.middleName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    status: user.status === 'blocked' ? 'locked' : 'active',
    mfaState: user.mfaState === 'enrolled' ? 'enrolled' : 'reset-required',
    mustChangePassword: user.mustChangePassword,
    lastSignInAt: user.lastSignedInAt,
    updatedAt: user.updatedAt,
  };
}

function profileBody(input: UserProfileInput): CreateUserDto {
  return {
    firstName: input.firstName,
    middleName: input.middleName,
    lastName: input.lastName,
    email: input.email,
    roleCode: input.role,
  };
}

function listPath(query: UserListQuery) {
  const params = new URLSearchParams({
    sort: query.sort,
    direction: query.direction,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.search.trim()) params.set('q', query.search.trim());
  if (query.role !== 'all') params.set('role', query.role);
  if (query.status !== 'all') {
    params.set('status', query.status === 'locked' ? 'blocked' : 'active');
  }
  return `/users?${params.toString()}`;
}

function mapSession(session: UserSessionResponseDto): UserSession {
  const client = [session.client.browser, session.client.os]
    .filter(Boolean)
    .join(' · ');
  return {
    id: session.id,
    device: client || 'Неизвестное устройство',
    ipAddress: session.ipAddress ?? '—',
    country: session.location.countryCode ?? '—',
    city: session.location.city ?? '—',
    signedInAt: session.signedInAt,
    lastActiveAt: session.lastSeenAt,
    state: session.state,
  };
}

const activityLabels: Record<string, string> = {
  ...customerActionLabels,
  sign_in: 'Вход в аккаунт',
  access: 'Активность в аккаунте',
  refresh: 'Продление сеанса',
  'user.created': 'Аккаунт создан',
  'user.profile_updated': 'Профиль обновлён',
  'user.role_changed': 'Роль изменена',
  'user.blocked': 'Сотрудник заблокирован',
  'user.unblocked': 'Сотрудник разблокирован',
  'user.password_reset': 'Пароль сброшен',
  'user.mfa_reset': '2FA сброшена',
  'user.session_revoked': 'Сеанс завершён',
  'impersonation.started': 'Администратор начал работу от имени пользователя',
  'impersonation.ended': 'Администратор завершил работу от имени пользователя',
  'impersonation.expired': 'Истёк срок работы от имени пользователя',
  'impersonation.revoked': 'Работа от имени пользователя отозвана',
  'session.listed': 'Просмотр сеансов пользователя',
};

function mapActivity(item: UserActivityResponseDto): UserActivity {
  const fieldLabels: Record<string, string> = {
    firstName: 'Имя',
    middleName: 'Отчество',
    lastName: 'Фамилия',
    email: 'Почта',
    role: 'Роль',
  };
  const detailLabels: Record<string, string> = {
    changedFields: 'Изменённые поля',
    role: 'Роль',
    previousRole: 'Прежняя роль',
    newRole: 'Новая роль',
    sessionUuid: 'Сеанс',
    ipAddress: 'IP-адрес',
    countryCode: 'Страна',
    city: 'Город',
    browserName: 'Браузер',
    osName: 'ОС',
    initiatingAdministratorId: 'Инициатор, администратор ID',
    endReason: 'Способ завершения',
  };
  const details = item.details
    ? Object.entries(item.details)
        .filter(
          ([key, value]) =>
            key in detailLabels &&
            value !== null &&
            value !== '' &&
            (key !== 'initiatingAdministratorId' || item.actorUserId === null),
        )
        .map(
          ([key, value]) =>
            `${detailLabels[key]}: ${Array.isArray(value) ? value.map((field) => fieldLabels[String(field)] ?? String(field)).join(', ') : key === 'endReason' ? ({ manual: 'Возврат в свой аккаунт', sign_out: 'Выход из системы' }[String(value)] ?? String(value)) : ['role', 'previousRole', 'newRole'].includes(key) ? ({ administrator: 'Администратор', user: 'Оператор' }[String(value)] ?? String(value)) : String(value)}`,
        )
        .join(' · ')
    : '';
  return {
    id: item.id,
    action: item.type,
    ...(typeof item.details?.initiatingAdministratorId === 'number'
      ? { initiatingAdministratorId: item.details.initiatingAdministratorId }
      : {}),
    ...(item.details?.endReason === 'manual' ||
    item.details?.endReason === 'sign_out'
      ? { endReason: item.details.endReason }
      : {}),
    at: item.occurredAt,
    event: activityLabels[item.type] ?? item.type,
    details,
    source: item.source,
    actorKind: item.actorKind,
    actorId: item.actorId,
    effectiveUserId: item.effectiveUserId,
    payloadVersion: item.payloadVersion,
    resourceType: item.resourceType,
    resourceId: item.resourceId,
    actorSessionUuid: item.actorSessionUuid,
    impersonationSessionUuid: item.impersonationSessionUuid,
    actorUserId: item.actorUserId,
    ...(item.actorDisplayName !== undefined
      ? { actorDisplayName: item.actorDisplayName }
      : {}),
    ...(item.effectiveDisplayName !== undefined
      ? { effectiveDisplayName: item.effectiveDisplayName }
      : {}),
    subjectUserId: item.subjectUserId,
    reason: item.reason,
  };
}

export const userAdministration = {
  async list(query: UserListQuery): Promise<UserListResult> {
    const page = await userRequest<UserPageResponseDto>(listPath(query));
    return {
      users: page.items.map(mapUser),
      total: page.total,
      pages: page.pages,
    };
  },

  async get(id: string): Promise<User> {
    return mapUser(
      await userRequest<UserAdministrationResponseDto>(`/users/${id}`),
    );
  },

  async sessions(
    id: string,
    pageNumber = 1,
    pageSize = 2,
    state = 'all',
  ): Promise<UserSessionPage> {
    const page = await userRequest<UserSessionPageResponseDto>(
      `/users/${id}/sessions?page=${pageNumber}&pageSize=${pageSize}&state=${state}`,
    );
    return { ...page, items: page.items.map(mapSession) };
  },

  async activity(id: string, cursor?: string): Promise<UserActivityPage> {
    const params = new URLSearchParams({ limit: '20' });
    if (cursor) params.set('cursor', cursor);
    const page = await userRequest<UserActivityPageResponseDto>(
      `/users/${id}/activity?${params}`,
    );
    return { ...page, items: page.items.map(mapActivity) };
  },

  async create(input: UserProfileInput) {
    const result = await userRequest<UserProvisioningResponseDto>('/users', {
      method: 'POST',
      body: profileBody(input),
    });
    return {
      ...mapUser(result.user),
      temporaryPassword: result.temporaryPassword,
    };
  },

  async update(id: string, input: UserProfileInput, expectedUpdatedAt: string) {
    const body: UpdateUserDto = {
      ...profileBody(input),
      expectedUpdatedAt,
    };
    return mapUser(
      await userRequest<UserAdministrationResponseDto>(`/users/${id}`, {
        method: 'PATCH',
        body,
      }),
    );
  },

  async setStatus(id: string, status: UserStatus, reason: string) {
    const action = status === 'locked' ? 'block' : 'unblock';
    return mapUser(
      await userRequest<UserAdministrationResponseDto>(
        `/users/${id}/${action}`,
        { method: 'POST', body: { reason } },
      ),
    );
  },

  async resetPassword(id: string, reason?: string) {
    return userRequest<PasswordResetResponseDto>(
      `/users/${id}/reset-password`,
      {
        method: 'POST',
        body: reason ? { reason } : {},
      },
    );
  },

  async resetMfa(id: string, reason: string) {
    await userRequest<void>(`/users/${id}/reset-mfa`, {
      method: 'POST',
      body: { reason },
    });
  },

  async revokeSession(userId: string, sessionId: string) {
    await userRequest<void>(`/users/${userId}/sessions/${sessionId}`, {
      method: 'DELETE',
    });
  },
};
