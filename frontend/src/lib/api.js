import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";

let getAccessToken = () => null;
let onUnauthorized = null;
let onForbidden = null;
let refreshHandler = null;
let activeRefreshPromise = null;

/**
 * Registers an in-memory access token provider (configured by the auth module).
 */
export function setAccessTokenProvider(provider) {
  getAccessToken = typeof provider === "function" ? provider : () => null;
}

/**
 * Registers a token refresh handler for transparent 401 session renewal.
 */
export function setTokenRefreshHandler(handler) {
  refreshHandler = typeof handler === "function" ? handler : null;
}

/**
 * Registers handlers for 401 (unauthenticated) and 403 (forbidden) responses.
 */
export function setAuthErrorHandlers({ unauthorized, forbidden } = {}) {
  onUnauthorized = typeof unauthorized === "function" ? unauthorized : null;
  onForbidden = typeof forbidden === "function" ? forbidden : null;
}

/**
 * Extracts a normalized error object from an Axios failure.
 */
export function normalizeApiError(error) {
  if (!error?.response) {
    return {
      status: 0,
      message: error?.message || "Network error. Please check your connection.",
      errors: [],
      isNetworkError: true,
    };
  }

  const { status, data } = error.response;

  return {
    status,
    message: data?.message || error.message || "An unexpected error occurred.",
    errors: Array.isArray(data?.errors) ? data.errors : [],
    isNetworkError: false,
  };
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers = config.headers ?? {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(normalizeApiError(error))
);

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalConfig = error?.config;
    const url = String(originalConfig?.url || "");
    const isAuthEndpoint =
      url.includes("/auth/login") ||
      url.includes("/auth/refresh") ||
      url.includes("/auth/logout");

    if (
      error?.response?.status === 401 &&
      refreshHandler &&
      originalConfig &&
      !originalConfig._retried &&
      !isAuthEndpoint
    ) {
      originalConfig._retried = true;
      try {
        if (!activeRefreshPromise) {
          activeRefreshPromise = Promise.resolve(refreshHandler()).finally(() => {
            activeRefreshPromise = null;
          });
        }
        const nextToken = await activeRefreshPromise;
        if (nextToken) {
          originalConfig.headers = originalConfig.headers ?? {};
          originalConfig.headers.Authorization = `Bearer ${nextToken}`;
          return api.request(originalConfig);
        }
      } catch {
        // Fall through to normalized 401 handling.
      }
    }

    const normalized = normalizeApiError(error);

    if (normalized.status === 401 && onUnauthorized) {
      onUnauthorized(normalized);
    } else if (normalized.status === 403 && onForbidden) {
      onForbidden(normalized);
    }

    return Promise.reject(normalized);
  }
);
