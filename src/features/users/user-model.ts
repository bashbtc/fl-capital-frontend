export type UserRole = 'administrator' | 'user';
export type UserStatus = 'active' | 'locked';
export type MfaState = 'enrolled' | 'reset-required';

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  middleName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  mfaState: MfaState;
  lastSignInAt: string | null;
  mustChangePassword: boolean;
  updatedAt?: string;
}

export type UserProfileInput = Pick<
  User,
  'firstName' | 'lastName' | 'middleName' | 'email' | 'role'
>;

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
  users: User[];
  total: number;
  pages: number;
}

export interface UserSession {
  id: string;
  device: string;
  ipAddress: string;
  country: string;
  city: string;
  signedInAt: string;
  lastActiveAt: string;
  state: 'active' | 'ended';
}

export interface UserActivity {
  action: string;
  endReason?: 'manual' | 'sign_out';
  initiatingAdministratorId?: number;
  id: string;
  at: string;
  event: string;
  details: string;
  source: 'audit' | 'session';
  actorKind: 'user' | 'system' | 'service' | null;
  actorId: string | null;
  effectiveUserId: number | null;
  payloadVersion: number | null;
  resourceType: string;
  resourceId: string;
  actorSessionUuid: string | null;
  impersonationSessionUuid: string | null;
  actorUserId: number | null;
  actorDisplayName?: string | null;
  effectiveDisplayName?: string | null;
  subjectUserId: number;
  reason: string | null;
}

export interface UserSessionPage {
  items: UserSession[];
  page: number;
  pageSize: number;
  pages: number;
  total: number;
}

export interface UserActivityPage {
  items: UserActivity[];
  nextCursor: string | null;
}

export const userKeys = {
  all: ['users'] as const,
  list: (query: UserListQuery) => [...userKeys.all, 'list', query] as const,
  detail: (id: string) => [...userKeys.all, 'detail', id] as const,
  sessions: (id: string, page = 1, pageSize = 2, state = 'all') =>
    [...userKeys.all, 'sessions', id, { page, pageSize, state }] as const,
  activity: (id: string) => [...userKeys.all, 'activity', id] as const,
};
