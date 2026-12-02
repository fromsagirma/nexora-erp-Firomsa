import { Router } from "express";
import {
  exportSalesCsvController,
  exportStockCsvController,
} from "../controllers/report.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

router.get(
  "/sales/csv",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales"),
  exportSalesCsvController
);

router.get(
  "/stock/csv",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  exportStockCsvController
);

export default router;
