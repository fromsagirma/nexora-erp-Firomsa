
import { prisma } from "../config/database.js";
import { hashPassword } from "../utils/password.js";
import { recordAuditLog } from "./audit.service.js";

/**
 * Creates a new employee.
 *
 * Only authorized administrators should be able to
 * reach the controller that calls this service.
 */
export async function createEmployee(data) {
  const fullName = data.fullName.trim();
  const email = data.email.trim().toLowerCase();

  // 1. Check whether the email is already registered.
  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    const error = new Error("An employee with this email already exists.");
    error.status = 409;
    throw error;
  }

  // 2. Verify that the requested role exists.
  const role = await prisma.role.findUnique({
    where: { name: data.role },
    select: { id: true, name: true },
  });

  if (!role) {
    const error = new Error("The requested role does not exist.");
    error.status = 400;
    throw error;
  }

  // 3. Hash the password before storing it.
  const passwordHash = await hashPassword(data.password);

  // 4. Create the employee.
  try {
    const employee = await prisma.user.create({
      data: {
        fullName,
        email,
        passwordHash,
        roleId: role.id,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        createdAt: true,
        role: {
          select: {
            name: true,
          },
        },
      },
    });

    // 5. Return only safe employee information.
    return {
      id: employee.id,
      fullName: employee.fullName,
      email: employee.email,
      isActive: employee.isActive,
      role: employee.role.name,
      createdAt: employee.createdAt,
    };
  } catch (error) {
    // Handle a duplicate email created by a concurrent request.
    if (error.code === "P2002") {
      const conflictError = new Error(
        "An employee with this email already exists."
      );
      conflictError.status = 409;
      throw conflictError;
    }

    throw error;
  }
}

export async function listEmployees({
  page = 1,
  limit = 10,
  search,
  role,
  isActive,
} = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const where = {
    ...(typeof isActive === "boolean" ? { isActive } : {}),
    ...(role ? { role: { name: role } } : {}),
    ...(search && search.trim()
      ? {
          OR: [
            { fullName: { contains: search.trim(), mode: "insensitive" } },
            { email: { contains: search.trim(), mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, rawItems] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        role: { select: { name: true } },
      },
    }),
  ]);

  const items = rawItems.map((u) => ({
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    isActive: u.isActive,
    role: u.role.name,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  }));

  return {
    items,
    total,
    page: pageNum,
    pages: Math.max(1, Math.ceil(total / limitNum)),
    limit: limitNum,
  };
}

export async function updateEmployee(id, { fullName, role, isActive }, actorId = null) {
  const existing = await prisma.user.findUnique({
    where: { id },
    include: { role: { select: { name: true } } },
  });
  if (!existing) {
    const err = new Error("Employee not found.");
    err.status = 404;
    throw err;
  }
  if (actorId && id === actorId && isActive === false) {
    const err = new Error("You cannot deactivate your own account.");
    err.status = 400;
    throw err;
  }

  let nextRoleId = existing.roleId;
  if (role && role !== existing.role.name) {
    const roleRecord = await prisma.role.findUnique({
      where: { name: role },
      select: { id: true },
    });
    if (!roleRecord) {
      const err = new Error("The requested role does not exist.");
      err.status = 400;
      throw err;
    }
    nextRoleId = roleRecord.id;
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: {
        fullName: fullName.trim(),
        roleId: nextRoleId,
        isActive: typeof isActive === "boolean" ? isActive : existing.isActive,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        role: { select: { name: true } },
      },
    });

    await recordAuditLog(tx, {
      actorId,
      action: "USER_UPDATED",
      entityType: "User",
      entityId: id,
      beforeData: {
        fullName: existing.fullName,
        role: existing.role.name,
        isActive: existing.isActive,
      },
      afterData: {
        fullName: updated.fullName,
        role: updated.role.name,
        isActive: updated.isActive,
      },
    });

    return {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      isActive: updated.isActive,
      role: updated.role.name,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  });
}

export async function updateEmployeeStatus(id, isActive, actorId = null) {
  const existing = await prisma.user.findUnique({
    where: { id },
    select: { id: true, isActive: true, fullName: true },
  });
  if (!existing) {
    const err = new Error("Employee not found.");
    err.status = 404;
    throw err;
  }
  if (actorId && id === actorId && !isActive) {
    const err = new Error("You cannot deactivate your own account.");
    err.status = 400;
    throw err;
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: { isActive: Boolean(isActive) },
      select: {
        id: true,
        fullName: true,
        email: true,
        isActive: true,
        role: { select: { name: true } },
      },
    });

    await recordAuditLog(tx, {
      actorId,
      action: "USER_STATUS_UPDATED",
      entityType: "User",
      entityId: id,
      beforeData: { isActive: existing.isActive },
      afterData: { isActive: updated.isActive },
    });

    return {
      id: updated.id,
      fullName: updated.fullName,
      email: updated.email,
      isActive: updated.isActive,
      role: updated.role.name,
    };
  });
}
