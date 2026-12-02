import { z } from "zod";
import { exportSalesCsv, exportStockCsv } from "../services/report.service.js";

const salesCsvQuerySchema = z.object({
  status: z.enum(["DRAFT", "CONFIRMED", "FULFILLED", "CANCELLED"]).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
});

const stockCsvQuerySchema = z.object({
  warehouseId: z.string().uuid().optional(),
  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === "true" ? true : v === "false" ? false : undefined)),
});

export async function exportSalesCsvController(req, res, next) {
  try {
    const parsed = salesCsvQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid sales CSV export filters.",
        errors: parsed.error.issues.map((i) => ({
          field: i.path.join("."),
          message: i.message,
        })),
      });
    }

    const csv = await exportSalesCsv(parsed.data);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="sales-report.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    return next(error);
  }
}

export async function exportStockCsvController(req, res, next) {
  try {
    const parsed = stockCsvQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid stock CSV export filters.",
        errors: parsed.error.issues.map((i) => ({
          field: i.path.join("."),
          message: i.message,
        })),
      });
    }

    const csv = await exportStockCsv(parsed.data);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="stock-report.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    return next(error);
  }
}
