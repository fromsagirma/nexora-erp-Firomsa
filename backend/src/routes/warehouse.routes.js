import { Router } from "express";

import {
  getWarehousesController,
  createWarehouseController,
  updateWarehouseController,
} from "../controllers/warehouse.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

// GET /api/warehouses - List warehouses (all authenticated roles)
router.get(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  getWarehousesController
);

// POST /api/warehouses - Create warehouse (Admin only)
router.post(
  "/",
  authenticate,
  authorizeRoles("Admin"),
  createWarehouseController
);

// PUT /api/warehouses/:id - Update warehouse (Admin only)
router.put(
  "/:id",
  authenticate,
  authorizeRoles("Admin"),
  updateWarehouseController
);

export default router;