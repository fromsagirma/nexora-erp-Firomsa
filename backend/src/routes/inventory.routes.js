import { Router } from "express";

import {
  getBalancesController,
  getMovementsController,
  createAdjustmentController,
  createTransferController,
} from "../controllers/inventory.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

// GET /api/inventory/balances - List stock balances (all authenticated roles)
router.get(
  "/balances",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  getBalancesController
);

// GET /api/inventory/movements - List stock movements (Admin, Manager, Warehouse)
router.get(
  "/movements",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  getMovementsController
);

// POST /api/inventory/adjustments - Record stock adjustment (Admin, Manager, Warehouse)
router.post(
  "/adjustments",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  createAdjustmentController
);

// POST /api/inventory/transfers - Execute inter-warehouse transfer (Admin, Manager, Warehouse)
router.post(
  "/transfers",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  createTransferController
);

export default router;