import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { restoreSession, signOut } from './auth-api';
import type { AuthUser } from './auth-api';
import { setImpersonationContext } from '@/shared/api/client';

type AuthState =
  | { status: 'loading'; user: null }
  | { status: 'unavailable'; user: null }
  | { status: 'unauthenticated'; user: null }
  | { status: 'enrollment-required'; user: AuthUser }
  | { status: 'authenticated'; user: AuthUser };

export type AuthNotice = 'mfaConfigured' | 'enrollmentExpired';

function stateForUser(user: AuthUser): AuthState {
  return user.mfaEnrollmentRequired === false
    ? { status: 'authenticated', user }
    : { status: 'enrollment-required', user };
}

interface AuthContextValue {
  state: AuthState;
  notice: AuthNotice | null;
  clearNotice: () => void;
  retry: () => Promise<void>;
  acceptUser: (user: AuthUser) => void;
  forgetSession: (notice?: AuthNotice) => void;
  leave: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    status: 'loading',
    user: null,
  });
  const [notice, setNotice] = useState<AuthNotice | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);
  const queryClient = useQueryClient();
  const channel = useRef<BroadcastChannel | null>(null);
  const authEpoch = useRef(0);
  const impersonationId = state.user?.impersonation?.sessionUuid;
  const impersonationEnded = state.user?.impersonation?.ended;
  const currentUserId = state.user?.userId;
  const currentAccess = state.user
    ? JSON.stringify([state.user.role.code, state.user.capabilities ?? []])
    : '';

  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    const check = () => {
      const epoch = authEpoch.current;
      void restoreSession()
        .then((user) => {
          if (!active || epoch !== authEpoch.current) return;
          if (!user) {
            queryClient.clear();
            setImpersonationContext(undefined);
            setState({ status: 'unauthenticated', user: null });
            return;
          }
          if (
            currentUserId !== user.userId ||
            impersonationId !== user.impersonation?.sessionUuid ||
            impersonationEnded !== user.impersonation?.ended ||
            currentAccess !==
              JSON.stringify([user.role.code, user.capabilities ?? []])
          ) {
            queryClient.clear();
            setImpersonationContext(user.impersonation?.sessionUuid);
            setState(stateForUser(user));
          }
        })
        .catch(() => undefined);
    };
    const timer = setInterval(check, 10_000);
    window.addEventListener('focus', check);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', check);
    };
  }, [
    impersonationId,
    impersonationEnded,
    currentUserId,
    currentAccess,
    queryClient,
  ]);

  async function retry() {
    const epoch = ++authEpoch.current;
    setState((current) =>
      current.status === 'authenticated'
        ? current
        : { status: 'loading', user: null },
    );
    try {
      const user = await restoreSession();
      if (epoch !== authEpoch.current) return;
      setImpersonationContext(user?.impersonation?.sessionUuid);
      setState(
        user ? stateForUser(user) : { status: 'unauthenticated', user: null },
      );
    } catch {
      if (epoch !== authEpoch.current) return;
      setState((current) =>
        current.status === 'authenticated'
          ? current
          : { status: 'unavailable', user: null },
      );
    }
  }

  useEffect(() => {
    let active = true;
    const epoch = authEpoch.current;
    restoreSession().then(
      (user) => {
        if (active && epoch === authEpoch.current) {
          setImpersonationContext(user?.impersonation?.sessionUuid);
          setState(
            user
              ? stateForUser(user)
              : { status: 'unauthenticated', user: null },
          );
        }
      },
      () => {
        if (active && epoch === authEpoch.current)
          setState({ status: 'unavailable', user: null });
      },
    );
    if (typeof BroadcastChannel !== 'undefined') {
      const currentChannel = new BroadcastChannel('flcapital-auth');
      channel.current = currentChannel;
      currentChannel.onmessage = (event: MessageEvent) => {
        if (event.data === 'signed-out') {
          authEpoch.current += 1;
          queryClient.clear();
          setNotice(null);
          setState({ status: 'unauthenticated', user: null });
          setImpersonationContext(undefined);
        } else if (event.data === 'signed-in') {
          queryClient.clear();
          const nextEpoch = ++authEpoch.current;
          void restoreSession()
            .then((user) => {
              if (user && nextEpoch === authEpoch.current) {
                setImpersonationContext(user.impersonation?.sessionUuid);
                setState(stateForUser(user));
              }
            })
            .catch(() => undefined);
        }
      };
      return () => {
        active = false;
        currentChannel.close();
        channel.current = null;
      };
    }
    return () => {
      active = false;
    };
  }, [queryClient]);

  function acceptUser(user: AuthUser) {
    setImpersonationContext(user.impersonation?.sessionUuid);
    authEpoch.current += 1;
    queryClient.clear();
    setNotice(null);
    setState(stateForUser(user));
    channel.current?.postMessage('signed-in');
  }

  function forgetSession(nextNotice?: AuthNotice) {
    setImpersonationContext(undefined);
    authEpoch.current += 1;
    queryClient.clear();
    setNotice(nextNotice ?? null);
    setState({ status: 'unauthenticated', user: null });
    channel.current?.postMessage('signed-out');
  }

  async function leave() {
    await signOut();
    forgetSession();
  }

  return (
    <AuthContext.Provider
      value={{
        state,
        notice,
        clearNotice,
        retry,
        acceptUser,
        forgetSession,
        leave,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is missing');
  return context;
}
