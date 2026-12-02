import { getPrisma } from "./inventory.service.js";
import { recordAuditLog } from "./audit.service.js";

function buildOrderBy(sort = "name ASC") {
  const allowedFields = ["name", "createdAt", "updatedAt"];
  const allowedDirections = ["asc", "desc"];
  const parts = (sort || "name ASC").trim().split(/\s+/);

  if (parts.length > 2) {
    const err = new Error("Malformed sort expression. Use 'field direction'.");
    err.status = 400;
    throw err;
  }

  const field = parts[0] || "name";
  const direction = (parts[1] || "ASC").toLowerCase();

  if (!allowedFields.includes(field) || !allowedDirections.includes(direction)) {
    const err = new Error(`Unsupported sort parameter: ${sort}`);
    err.status = 400;
    throw err;
  }

  return [{ [field]: direction }, { id: "asc" }];
}

/**
 * Shared CRUD service for Supplier and Customer master data models.
 */
export function createPartnerService(modelName, entityLabel) {
  const repo = () => getPrisma()[modelName];

  return {
    async list({ page = 1, limit = 10, search, isActive, sort = "name ASC" } = {}) {
      const pageNum = Math.max(1, Number(page) || 1);
      const limitNum = Math.min(100, Math.max(1, Number(limit) || 10));
      const skip = (pageNum - 1) * limitNum;

      const where = {
        ...(typeof isActive === "boolean" ? { isActive } : {}),
        ...(search && search.trim()
          ? {
              OR: [
                { name: { contains: search.trim(), mode: "insensitive" } },
                { email: { contains: search.trim(), mode: "insensitive" } },
                { phone: { contains: search.trim(), mode: "insensitive" } },
              ],
            }
          : {}),
      };

      const orderBy = buildOrderBy(sort);
      const [total, items] = await Promise.all([
        repo().count({ where }),
        repo().findMany({ where, skip, take: limitNum, orderBy }),
      ]);

      return {
        items,
        total,
        page: pageNum,
        pages: Math.max(1, Math.ceil(total / limitNum)),
        limit: limitNum,
      };
    },

    async getById(id) {
      const record = await repo().findUnique({ where: { id } });
      if (!record) {
        const err = new Error(`${entityLabel} not found.`);
        err.status = 404;
        throw err;
      }
      return record;
    },

    async create({ name, email, phone, address, isActive = true }, actorId = null) {
      const duplicate = await repo().findFirst({
        where: { name: { equals: name.trim(), mode: "insensitive" } },
      });
      if (duplicate) {
        const err = new Error(`A ${entityLabel.toLowerCase()} with this name already exists.`);
        err.status = 409;
        throw err;
      }

      return getPrisma().$transaction(async (tx) => {
        const created = await tx[modelName].create({
          data: {
            name: name.trim(),
            email: email || null,
            phone: phone || null,
            address: address || null,
            isActive: Boolean(isActive),
          },
        });

        await recordAuditLog(tx, {
          actorId,
          action: `${entityLabel.toUpperCase()}_CREATED`,
          entityType: entityLabel,
          entityId: created.id,
          afterData: created,
        });

        return created;
      });
    },

    async update(id, { name, email, phone, address, isActive }, actorId = null) {
      const existing = await repo().findUnique({ where: { id } });
      if (!existing) {
        const err = new Error(`${entityLabel} not found.`);
        err.status = 404;
        throw err;
      }

      const duplicate = await repo().findFirst({
        where: {
          id: { not: id },
          name: { equals: name.trim(), mode: "insensitive" },
        },
      });
      if (duplicate) {
        const err = new Error(`Another ${entityLabel.toLowerCase()} already uses this name.`);
        err.status = 409;
        throw err;
      }

      return getPrisma().$transaction(async (tx) => {
        const updated = await tx[modelName].update({
          where: { id },
          data: {
            name: name.trim(),
            email: email || null,
            phone: phone || null,
            address: address || null,
            isActive: typeof isActive === "boolean" ? isActive : existing.isActive,
          },
        });

        await recordAuditLog(tx, {
          actorId,
          action: `${entityLabel.toUpperCase()}_UPDATED`,
          entityType: entityLabel,
          entityId: updated.id,
          beforeData: existing,
          afterData: updated,
        });

        return updated;
      });
    },
  };
}
