import { Router } from "express";

import {
  getCategoriesController,
  createCategoryController,
  updateCategoryController,
} from "../controllers/category.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

// GET /api/categories - List categories (all authenticated roles)
router.get(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager", "Sales", "Warehouse"),
  getCategoriesController
);

// POST /api/categories - Create category (Admin and Manager only)
router.post(
  "/",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  createCategoryController
);

// PUT /api/categories/:id - Update category (Admin and Manager only)
router.put(
  "/:id",
  authenticate,
  authorizeRoles("Admin", "Manager"),
  updateCategoryController
);

export default router;