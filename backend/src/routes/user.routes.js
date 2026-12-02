
import { Router } from "express";

import { authenticate } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

import {
  createEmployeeController,
  listEmployeesController,
  updateEmployeeController,
  updateEmployeeStatusController,
} from "../controllers/user.controller.js";

const router = Router();

router.get("/", authenticate, authorizeRoles("Admin"), listEmployeesController);

// Create an employee.
// Authentication must run before role authorization.
router.post(
  "/",
  authenticate,
  authorizeRoles("Admin"),
  createEmployeeController
);

router.put("/:id", authenticate, authorizeRoles("Admin"), updateEmployeeController);
router.patch("/:id/status", authenticate, authorizeRoles("Admin"), updateEmployeeStatusController);

export default router;
