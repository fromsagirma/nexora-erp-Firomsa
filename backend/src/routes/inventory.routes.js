import { Router } from "express";

import {
  getBalancesController,
  getMovementsController,
  createAdjustmentController,
  createTransferController,
  listAdjustmentRequestsController,
  createAdjustmentRequestController,
  approveAdjustmentRequestController,
  rejectAdjustmentRequestController,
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

// POST /api/inventory/adjustments - Direct stock adjustment (Admin, Manager only)
router.post(
  "/adjustments",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  createAdjustmentController
);

// Formal StockAdjustment approval workflow endpoints
router.get(
  "/adjustments",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  listAdjustmentRequestsController
);

router.post(
  "/adjustments/requests",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  createAdjustmentRequestController
);

router.post(
  "/adjustments/:id/approve",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  approveAdjustmentRequestController
);

router.post(
  "/adjustments/:id/reject",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  rejectAdjustmentRequestController
);

// POST /api/inventory/transfers - Execute inter-warehouse transfer (Admin, Manager, Warehouse)
router.post(
  "/transfers",
  authenticate,
  authorizeRoles("Admin", "Manager", "Warehouse"),
  createTransferController
);

export default router;