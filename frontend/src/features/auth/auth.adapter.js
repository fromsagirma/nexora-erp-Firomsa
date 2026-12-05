import { api } from "@/lib/api";

function normalizeUser(rawUser) {
  if (!rawUser || typeof rawUser !== "object") {
    return null;
  }

  return {
    id: rawUser.id,
    fullName: rawUser.fullName,
    email: rawUser.email,
    role: rawUser.role,
    permissions: Array.isArray(rawUser.permissions) ? rawUser.permissions : [],
    isActive: typeof rawUser.isActive === "boolean" ? rawUser.isActive : true,
  };
}

export function mapAuthError(error, context = "login") {
  const status = error?.status ?? 0;

  if (error?.isNetworkError || status === 0) {
    return "We can't connect to the Nexora server. Check your connection and try again.";
  }
  if (status === 400 || status === 422) {
    return error?.message || "Please check your input and try again.";
  }
  if (status === 401) {
    return context === "login"
      ? "The email or password is incorrect."
      : "Your session has expired. Please sign in again.";
  }
  if (status === 403) {
    return "You don't have permission to access this area.";
  }
  if (status === 404) {
    return context === "login"
      ? "Sign-in is temporarily unavailable because the authentication service is not configured."
      : "The requested authentication service is unavailable.";
  }
  if (status === 429) {
    return "Too many requests. Please wait a moment and try again.";
  }
  if (status >= 500) {
    return "Something went wrong on the server. Please try again later.";
  }

  return error?.message || "An unexpected error occurred.";
}

export const authAdapter = {
  /**
   * POST /api/auth/login
   * Returns { user, accessToken } on success.
   */
  login: async ({ email, password }) => {
    const response = await api.post("/auth/login", { email, password });
    const accessToken = response?.data?.accessToken;
    const refreshToken = response?.data?.refreshToken ?? null;
    const user = normalizeUser(response?.data?.user);

    if (!accessToken || !user) {
      throw {
        status: 500,
        message: "Unexpected authentication response from server.",
        isNetworkError: false,
      };
    }

    return { user, accessToken, refreshToken };
  },

  /**
   * POST /api/auth/refresh
   * Exchanges a valid refresh token for a rotated { user, accessToken, refreshToken }.
   */
  refresh: async (refreshToken) => {
    const response = await api.post("/auth/refresh", { refreshToken });
    const accessToken = response?.data?.accessToken;
    const nextRefreshToken = response?.data?.refreshToken ?? null;
    const user = normalizeUser(response?.data?.user);

    if (!accessToken || !user) {
      throw {
        status: 401,
        message: "Unexpected refresh response from server.",
        isNetworkError: false,
      };
    }

    return { user, accessToken, refreshToken: nextRefreshToken };
  },

  /**
   * GET /api/auth/me
   * Validates the current in-memory Bearer token and returns normalized user.
   */
  getCurrentUser: async () => {
    const response = await api.get("/auth/me");
    const user = normalizeUser(response?.data?.user);

    if (!user) {
      throw {
        status: 500,
        message: "Unexpected user profile response from server.",
        isNetworkError: false,
      };
    }

    return user;
  },

  /**
   * POST /api/auth/logout
   * Records server-side logout audit event; returns { serverRevoked: true } on success.
   */
  logout: async (refreshToken = null) => {
    try {
      await api.post(
        "/auth/logout",
        refreshToken ? { refreshToken } : {}
      );
      return { serverRevoked: true };
    } catch {
      return { serverRevoked: false };
    }
  },
};
