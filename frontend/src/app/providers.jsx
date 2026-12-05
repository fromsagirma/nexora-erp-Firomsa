import { useEffect, useRef } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/app/queryClient";
import {
  setAccessTokenProvider,
  setAuthErrorHandlers,
  setTokenRefreshHandler,
} from "@/lib/api";
import { authAdapter } from "@/features/auth/auth.adapter";
import { AUTH_STATUS } from "@/features/auth/auth.constants";
import { useAuthStore } from "@/features/auth/auth.store";
import { applyThemeToDocument, useUiStore } from "@/store/ui.store";

// Register in-memory Bearer token, refresh handler, and 401/403 handlers once at startup.
setAccessTokenProvider(() => useAuthStore.getState().accessToken);

setTokenRefreshHandler(async () => {
  const { refreshToken, setAuthenticated } = useAuthStore.getState();
  if (!refreshToken) return null;
  const session = await authAdapter.refresh(refreshToken);
  setAuthenticated(session);
  return session.accessToken;
});

setAuthErrorHandlers({
  unauthorized: () => {
    const state = useAuthStore.getState();
    if (state.status === AUTH_STATUS.AUTHENTICATED || state.accessToken) {
      queryClient.clear();
      state.setUnauthenticated("Your session has expired. Please sign in again.");
    }
  },
  forbidden: () => {
    useAuthStore
      .getState()
      .setForbiddenNotice("You don't have permission to access this area.");
  },
});

function ThemeSynchronizer() {
  const theme = useUiStore((state) => state.theme);

  useEffect(() => {
    applyThemeToDocument(theme);

    if (theme !== "system" || typeof window === "undefined") {
      return undefined;
    }

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handleChange = () => applyThemeToDocument("system");

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme]);

  return null;
}

function SessionInitializer() {
  const initializedRef = useRef(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    useAuthStore.getState().initializeSession();
  }, []);

  return null;
}

function AppProviders({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeSynchronizer />
      <SessionInitializer />
      {children}
    </QueryClientProvider>
  );
}

export { AppProviders };
