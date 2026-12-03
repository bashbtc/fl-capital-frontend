import {
  apiRequest,
  ApiError,
  getImpersonationContext,
} from '@/shared/api/client';
import type {
  AuthenticationResponseDto,
  CompletePasswordDtoWritable,
  MfaEnrollmentResponseDto,
  SignInDtoWritable,
  TotpCodeDto,
} from '@/shared/api/generated';

export type AuthUser = AuthenticationResponseDto['user'];

export const getCurrentUser = () =>
  apiRequest<AuthenticationResponseDto>('/auth/me').then(
    (result) => result.user,
  );

export const signIn = (body: SignInDtoWritable) =>
  apiRequest<AuthenticationResponseDto>('/auth/sign-in', {
    method: 'POST',
    body,
  }).then((result) => result.user);

export const completePassword = (body: CompletePasswordDtoWritable) =>
  apiRequest<void>('/auth/password/complete', { method: 'POST', body });

export const signOut = () =>
  apiRequest<void>('/auth/sign-out', { method: 'POST' });

export const startImpersonation = (targetUserId: number) =>
  protectedRequest(() =>
    apiRequest<AuthenticationResponseDto>('/auth/impersonation', {
      method: 'POST',
      body: { targetUserId },
    }),
  ).then((result) => result.user);

export async function endImpersonation(): Promise<AuthUser> {
  await protectedRequest(() =>
    apiRequest<void>('/auth/impersonation', { method: 'DELETE' }),
  );
  return getCurrentUser();
}

export const beginMfaEnrollment = () =>
  apiRequest<MfaEnrollmentResponseDto>('/auth/mfa/enroll', { method: 'POST' });

export const confirmMfaEnrollment = (body: TotpCodeDto) =>
  apiRequest<void>('/auth/mfa/confirm', { method: 'POST', body });

let refreshPromise: Promise<AuthUser> | undefined;

async function rotateOnce(): Promise<AuthUser> {
  const rotate = async () => {
    try {
      return await getCurrentUser();
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
    }
    const response = await apiRequest<AuthenticationResponseDto>(
      '/auth/refresh',
      { method: 'POST' },
    );
    return response.user;
  };

  // A lock makes simultaneous tabs recheck /me before either rotates the cookie.
  if (navigator.locks)
    return navigator.locks.request('flcapital-auth-refresh', rotate);
  return rotate();
}

export function refreshSession(): Promise<AuthUser> {
  if (!refreshPromise)
    refreshPromise = rotateOnce().finally(() => {
      refreshPromise = undefined;
    });
  return refreshPromise;
}

export async function restoreSession(): Promise<AuthUser | null> {
  try {
    return await getCurrentUser();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
  }
  try {
    return await refreshSession();
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function protectedRequest<T>(
  request: () => Promise<T>,
): Promise<T> {
  const originalContext = getImpersonationContext();
  try {
    return await request();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    try {
      await getCurrentUser();
    } catch (probeError) {
      if (!(probeError instanceof ApiError) || probeError.status !== 401)
        throw probeError;
      await refreshSession();
      if (originalContext !== getImpersonationContext())
        throw new ApiError(409, 'impersonation_context_changed');
      return request();
    }
    throw error;
  }
}
