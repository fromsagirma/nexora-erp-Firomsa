import { Router } from "express";

import {
  getProductsController,
  createProductController,
  updateProductController,
  updateProductStatusController,
} from "../controllers/product.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

// GET /api/products - List products (all authenticated roles)
router.get(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  getProductsController
);

// POST /api/products - Create product (Admin and Manager only)
router.post(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  createProductController
);

// PUT /api/products/:id - Update product (Admin and Manager only)
router.put(
  "/:id",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  updateProductController
);

// PATCH /api/products/:id/status - Update product status (Admin and Manager only)
router.patch(
  "/:id/status",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  updateProductStatusController
);

export default router;