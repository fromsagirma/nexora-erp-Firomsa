import { z } from "zod";
import { createPartnerService } from "../services/partner.service.js";

const uuidSchema = z.string().uuid("Invalid ID format.");

const partnerBodySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(150, "Name cannot exceed 150 characters."),
  email: z
    .string()
    .trim()
    .max(255, "Email cannot exceed 255 characters.")
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), {
      message: "Enter a valid email address.",
    })
    .optional()
    .transform((v) => (v === "" ? null : v)),
  phone: z
    .string()
    .trim()
    .max(30, "Phone cannot exceed 30 characters.")
    .optional()
    .transform((v) => (v === "" ? null : v)),
  address: z
    .string()
    .trim()
    .max(500, "Address cannot exceed 500 characters.")
    .optional()
    .transform((v) => (v === "" ? null : v)),
  isActive: z.boolean().optional(),
});

const listQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(10),
  search: z.string().trim().optional(),
  sort: z.string().trim().optional().default("name ASC"),
  isActive: z
    .union([z.literal("true"), z.literal("false"), z.boolean()])
    .optional()
    .transform((val) => {
      if (val === "true" || val === true) return true;
      if (val === "false" || val === false) return false;
      return undefined;
    }),
});

export function createPartnerController(modelName, entityLabel) {
  const service = createPartnerService(modelName, entityLabel);

  return {
    list: async (req, res, next) => {
      try {
        const parsed = listQuerySchema.safeParse(req.query);
        if (!parsed.success) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${entityLabel.toLowerCase()} query parameters.`,
            errors: parsed.error.issues.map((i) => ({
              field: i.path.join("."),
              message: i.message,
            })),
          });
        }
        const data = await service.list(parsed.data);
        return res.status(200).json({ success: true, data });
      } catch (error) {
        return next(error);
      }
    },

    getById: async (req, res, next) => {
      try {
        const idCheck = uuidSchema.safeParse(req.params.id);
        if (!idCheck.success) {
          return res.status(400).json({ success: false, message: `Invalid ${entityLabel.toLowerCase()} ID.` });
        }
        const record = await service.getById(idCheck.data);
        return res.status(200).json({ success: true, data: record });
      } catch (error) {
        return next(error);
      }
    },

    create: async (req, res, next) => {
      try {
        const parsed = partnerBodySchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${entityLabel.toLowerCase()} payload.`,
            errors: parsed.error.issues.map((i) => ({
              field: i.path.join("."),
              message: i.message,
            })),
          });
        }
        const created = await service.create(parsed.data, req.user?.id ?? null);
        return res.status(201).json({
          success: true,
          message: `${entityLabel} created successfully.`,
          data: created,
        });
      } catch (error) {
        return next(error);
      }
    },

    update: async (req, res, next) => {
      try {
        const idCheck = uuidSchema.safeParse(req.params.id);
        if (!idCheck.success) {
          return res.status(400).json({ success: false, message: `Invalid ${entityLabel.toLowerCase()} ID.` });
        }
        const parsed = partnerBodySchema.safeParse(req.body);
        if (!parsed.success) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${entityLabel.toLowerCase()} payload.`,
            errors: parsed.error.issues.map((i) => ({
              field: i.path.join("."),
              message: i.message,
            })),
          });
        }
        const updated = await service.update(idCheck.data, parsed.data, req.user?.id ?? null);
        return res.status(200).json({
          success: true,
          message: `${entityLabel} updated successfully.`,
          data: updated,
        });
      } catch (error) {
        return next(error);
      }
    },
  };
}
