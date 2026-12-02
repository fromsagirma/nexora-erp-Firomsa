import { getPrisma } from "./inventory.service.js";

/**
 * Records an append-only audit event inside an active transaction or via the shared client.
 * Never stores secrets, passwords, or tokens.
 */
export async function recordAuditLog(
  db,
  {
    actorId = null,
    action,
    entityType,
    entityId = null,
    beforeData = null,
    afterData = null,
    ipAddress = null,
    requestId = null,
  }
) {
  const client = db || getPrisma();
  return client.auditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId,
      beforeData,
      afterData,
      ipAddress,
      requestId,
    },
  });
}

/**
 * Lists audit log records with pagination and optional filters.
 */
export async function listAuditLogs({
  page = 1,
  limit = 20,
  action,
  entityType,
  actorId,
} = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const where = {
    ...(action ? { action } : {}),
    ...(entityType ? { entityType } : {}),
    ...(actorId ? { actorId } : {}),
  };

  const prisma = getPrisma();
  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      skip,
      take: limitNum,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: {
        actor: {
          select: { id: true, fullName: true, email: true },
        },
      },
    }),
  ]);

  return {
    items,
    total,
    page: pageNum,
    pages: Math.max(1, Math.ceil(total / limitNum)),
    limit: limitNum,
  };
}
