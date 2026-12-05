import { create } from "zustand";
import { queryClient } from "@/app/queryClient";
import { authAdapter, mapAuthError } from "@/features/auth/auth.adapter";
import { AUTH_STATUS } from "@/features/auth/auth.constants";

let activeInitPromise = null;

/**
 * In-memory authentication state store.
 *
 * Security rules:
 * - Access tokens are kept strictly in memory (never in localStorage/sessionStorage).
 * - Passwords are never stored.
 * - Unknown/network-error states are never treated as authenticated.
 */
export const useAuthStore = create((set, get) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  status: AUTH_STATUS.UNAUTHENTICATED,
  isInitializing: false,
  error: null,
  sessionError: null,
  forbiddenNotice: null,

  setUser: (user) =>
    set({
      user: user ?? null,
    }),

  setAuthenticated: ({ user, accessToken, refreshToken = null }) =>
    set({
      user: user ?? null,
      accessToken: accessToken ?? null,
      refreshToken: refreshToken ?? null,
      status:
        user && accessToken
          ? AUTH_STATUS.AUTHENTICATED
          : AUTH_STATUS.UNAUTHENTICATED,
      isInitializing: false,
      error: null,
      sessionError: null,
      forbiddenNotice: null,
    }),

  setUnauthenticated: (error = null) =>
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      status: AUTH_STATUS.UNAUTHENTICATED,
      isInitializing: false,
      error,
      sessionError: null,
    }),

  setInitializing: (isInitializing) =>
    set({
      isInitializing: Boolean(isInitializing),
      status: isInitializing
        ? AUTH_STATUS.INITIALIZING
        : get().user && get().accessToken
          ? AUTH_STATUS.AUTHENTICATED
          : AUTH_STATUS.UNAUTHENTICATED,
    }),

  setError: (error) =>
    set({
      error: error ?? null,
    }),

  clearError: () =>
    set({
      error: null,
    }),

  setForbiddenNotice: (message) =>
    set({
      forbiddenNotice: message ?? "You don't have permission to access this area.",
    }),

  clearForbiddenNotice: () =>
    set({
      forbiddenNotice: null,
    }),

  logoutLocal: () => {
    queryClient.clear();
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      status: AUTH_STATUS.UNAUTHENTICATED,
      isInitializing: false,
      error: null,
      sessionError: null,
      forbiddenNotice: null,
    });
  },

  initializeSession: async () => {
    if (activeInitPromise) {
      return activeInitPromise;
    }

    const token = get().accessToken;
    if (!token) {
      set({
        user: null,
        status: AUTH_STATUS.UNAUTHENTICATED,
        isInitializing: false,
        sessionError: null,
      });
      return null;
    }

    set({
      isInitializing: true,
      status: AUTH_STATUS.INITIALIZING,
      sessionError: null,
    });

    activeInitPromise = authAdapter
      .getCurrentUser()
      .then((user) => {
        set({
          user,
          status: AUTH_STATUS.AUTHENTICATED,
          isInitializing: false,
          error: null,
          sessionError: null,
        });
        return user;
      })
      .catch((error) => {
        if (error?.status === 401) {
          queryClient.clear();
          set({
            user: null,
            accessToken: null,
            status: AUTH_STATUS.UNAUTHENTICATED,
            isInitializing: false,
            error: mapAuthError(error, "session"),
            sessionError: null,
          });
          return null;
        }

        set({
          isInitializing: false,
          status: AUTH_STATUS.UNAUTHENTICATED,
          sessionError: mapAuthError(error, "session"),
        });
        return null;
      })
      .finally(() => {
        activeInitPromise = null;
      });

    return activeInitPromise;
  },
}));
