
import { verifyAccessToken } from "../utils/jwt.js";
import { prisma } from "../config/database.js";
import { getPermissionsForRole } from "../config/permissions.js";

// Allow test override of Prisma client
let testPrismaClient = null;

/**
 * Set test Prisma client (for integration tests).
 * @param {PrismaClient} client - Prisma client instance
 */
export function setTestPrismaClient(client) {
  testPrismaClient = client;
}

/**
 * Get the Prisma client to use (test or production).
 * @returns {PrismaClient} Prisma client
 */
function getAuthPrisma() {
  return testPrismaClient || prisma;
}

/**
 * Protects routes by requiring a valid access token.
 */
export async function authenticate(req, res, next) {
  const authorization = req.headers.authorization;

  // 1. Check whether the Authorization header exists.
  if (!authorization) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please provide an access token.",
    });
  }

  // 2. Extract the Bearer token.
  const match = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({
      success: false,
      message: "Invalid authorization format. Use Bearer <token>.",
    });
  }

  const token = match[1];

  // 3. Verify the token.
  let decoded;

  try {
    decoded = verifyAccessToken(token);
  } catch (error) {
    return res.status(401).json({
      success: false,
      message:
        error.name === "TokenExpiredError"
          ? "Access token has expired. Please log in again."
          : "Invalid access token. Please log in again.",
    });
  }

  // 4. Ensure the token identifies an employee.
  if (typeof decoded.sub !== "string") {
    return res.status(401).json({
      success: false,
      message: "Invalid access token.",
    });
  }

  // 5. Retrieve the employee and check token revocation in PostgreSQL.
  try {
    const client = getAuthPrisma();

    if (typeof decoded.jti === "string" && client.revokedToken) {
      const revoked = await client.revokedToken.findUnique({
        where: { jti: decoded.jti },
        select: { id: true },
      });

      if (revoked) {
        return res.status(401).json({
          success: false,
          message: "Access token has been revoked. Please log in again.",
        });
      }
    }

    const user = await client.user.findUnique({
      where: {
        id: decoded.sub,
      },
      include: {
        role: true,
      },
    });
    console.log("DEBUG auth: found user:", user ? { id: user.id, role: user.role?.name } : null);

    // Reject deleted or disabled accounts.
    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "Your account is unavailable. Please contact an administrator.",
      });
    }

    // 6. Attach safe employee information and token metadata to the request.
    req.user = {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role.name,
      permissions: getPermissionsForRole(user.role.name),
    };
    req.auth = {
      jti: decoded.jti ?? null,
      exp: decoded.exp ?? null,
    };

    // 7. Allow the request to continue.
    return next();
  } catch (error) {
    return next(error);
  }
}
