
import { prisma } from "../config/database.js";
import { comparePassword } from "../utils/password.js";
import { getPermissionsForRole } from "../config/permissions.js";
import {
  generateAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from "../utils/jwt.js";

/**
 * Authenticates an employee using email and password.
 */
export async function loginUser(email, password) {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: {
      email: normalizedEmail,
    },
    include: {
      role: true,
    },
  });

  if (!user || !user.isActive) {
    throw createAuthenticationError();
  }

  const passwordMatches = await comparePassword(
    password,
    user.passwordHash
  );

  if (!passwordMatches) {
    throw createAuthenticationError();
  }

  // Generate a JWT and opaque refresh token only after successful authentication.
  const accessToken = generateAccessToken(user.id);
  const refresh = generateRefreshToken();

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: refresh.tokenHash,
      expiresAt: refresh.expiresAt,
    },
  });

  // Never expose the password hash.
  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role.name,
      permissions: getPermissionsForRole(user.role.name),
      isActive: user.isActive,
    },
    accessToken,
    refreshToken: refresh.token,
  };
}

/**
 * Rotates a valid refresh token and issues a new access + refresh token pair.
 */
export async function refreshAuthSession(rawRefreshToken) {
  const tokenHash = hashRefreshToken(rawRefreshToken);

  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: { role: true },
      },
    },
  });

  if (
    !existing ||
    existing.revokedAt !== null ||
    existing.expiresAt <= new Date() ||
    !existing.user ||
    !existing.user.isActive
  ) {
    const error = new Error("Invalid or expired refresh token.");
    error.status = 401;
    throw error;
  }

  const nextRefresh = generateRefreshToken();
  const accessToken = generateAccessToken(existing.user.id);

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    }),
    prisma.refreshToken.create({
      data: {
        userId: existing.user.id,
        tokenHash: nextRefresh.tokenHash,
        expiresAt: nextRefresh.expiresAt,
      },
    }),
  ]);

  return {
    user: {
      id: existing.user.id,
      fullName: existing.user.fullName,
      email: existing.user.email,
      role: existing.user.role.name,
      permissions: getPermissionsForRole(existing.user.role.name),
      isActive: existing.user.isActive,
    },
    accessToken,
    refreshToken: nextRefresh.token,
  };
}

/**
 * Revokes an access token JTI and any provided refresh token on logout.
 */
export async function revokeSession({ jti, userId, exp, refreshToken } = {}) {
  if (jti && userId) {
    const expiresAt = exp ? new Date(exp * 1000) : new Date(Date.now() + 15 * 60 * 1000);
    await prisma.revokedToken.upsert({
      where: { jti },
      update: { expiresAt },
      create: {
        jti,
        userId,
        expiresAt,
      },
    });
  }

  if (refreshToken) {
    const tokenHash = hashRefreshToken(refreshToken);
    await prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

function createAuthenticationError() {
  const error = new Error("Invalid email or password.");
  error.status = 401;
  return error;
}
