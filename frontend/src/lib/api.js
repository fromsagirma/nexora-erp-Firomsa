import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";

let getAccessToken = () => null;
let onUnauthorized = null;
let onForbidden = null;

/**
 * Registers an in-memory access token provider (configured by the auth module).
 */
export function setAccessTokenProvider(provider) {
  getAccessToken = typeof provider === "function" ? provider : () => null;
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
  (error) => {
    const normalized = normalizeApiError(error);

    if (normalized.status === 401 && onUnauthorized) {
      onUnauthorized(normalized);
    } else if (normalized.status === 403 && onForbidden) {
      onForbidden(normalized);
    }

    return Promise.reject(normalized);
  }
);
